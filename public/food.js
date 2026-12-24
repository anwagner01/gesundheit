const nutrients = {
  kcal: "Kalorien",
  protein: "Eiweiß",
  carbs: "Kohlenhydrate",
  fat: "Fett",
};
let diaryDay = date();
const amountText = (x) => num(Math.round(x * 100) / 100);
const optional = (v) => (v === "" ? null : Number(v));
function energySettings(day) {
  const x = log(day);
  modal(
    "Tagesbedarf",
    `<label>Ruheenergie für 24 Stunden (kcal)<input type="number" min="1" max="50000" name="base" value="${p.base ?? ""}"></label>
 <small>Gilt als Basis für dein Profil. Nutze z. B. die Ruheenergie eines typischen vollständigen Tages aus Apple Health. Keine Aktivität einrechnen.</small>
 <label>Aktive Energie · ${fmt(day)} (kcal)<input type="number" name="active" min="0" max="50000" value="${x?.active ?? ""}"></label>
 <small>Trage den bisherigen Tageswert vom roten Bewegungsring ein. Schritte und Trainings werden nicht noch einmal addiert.</small>
 ${state.shared ? '<button type="button" onclick="watchGuide()">Apple Watch verbinden →</button>' : ""}`,
    (b) => {
      const active = optional(b.active);
      const logs = p.logs.filter((v) => v.day !== day);
      if (x || active !== null)
        logs.push({
          ...x,
          day,
          active,
          watch: x?.active === active && !!x?.watch,
        });
      return save("personal", { ...p, base: optional(b.base), logs });
    },
  );
}
function watchGuide() {
  modal(
    "Apple Watch",
    `<p>Optionaler Import für ${user} im Heim-WLAN. Auf deinem iPhone einen Kurzbefehl anlegen.</p>
 <ol><li>In Health die heutigen Messwerte der aktiven Energie suchen. Nur die eigene Watch als Quelle wählen und die Werte in kcal summieren.</li><li>Aktuelles Datum als yyyy-MM-dd formatieren.</li>
 <li>„Inhalte von URL abrufen“ mit POST und folgendem Ziel anlegen.</li></ol>
 <input aria-label="Importadresse" readonly onclick="this.select()" value="http://gesundheit.wagner.home/api.php?watch=1&amp;profile=${user}">
 <p>Header <b>X-Fit</b> mit Wert <b>1</b>. JSON-Felder <b>day</b> (Datum als Text) und <b>active</b> (Summe als Zahl). Zugriff auf Health am iPhone erlauben.</p>
 <small>Nur im vertrauten Heimnetz verwenden. Übertragung per HTTP ohne Passwort. Jeder Import ersetzt den Tageswert. Prüfe ihn mit dem Bewegungsring. Bei einer Abweichung manuell korrigieren.</small>`,
  );
}
function dayBalance(day) {
  const eaten = (p.food || []).filter((x) => x.day === day);
  const pending = (state.meals || []).filter(
    (x) => x.day === day && !eaten.some((v) => v.planId === Number(x.planId)),
  );
  const active = log(day)?.active;
  const budget = p.base && active != null ? p.base + active : null;
  function total(items, key) {
    return items.reduce((sum, x) => sum + (x[key] ?? 0) * (x.amount ?? 1), 0);
  }
  const known = (items) => items.every((x) => x.kcal != null);
  const intake = total(eaten, "kcal");
  return {
    eaten,
    pending,
    active,
    budget,
    intake,
    total,
    complete: known(eaten),
    forecast: known([...eaten, ...pending])
      ? intake + total(pending, "kcal")
      : null,
  };
}
function balanceText(b, value) {
  if (value == null) return "Kalorien fehlen";
  if (b.budget == null) return "Bedarf offen";
  const diff = Math.round(b.budget - value);
  return diff === 0
    ? "Ausgeglichen"
    : num(Math.abs(diff)) + (diff > 0 ? " kcal übrig" : " kcal Überschuss");
}
function sourceLabel(dish) {
  if (!dish) return "";
  if (dish.pendingRecipe || (dish.id && dish.kcal == null))
    return " · Schätzung ausstehend";
  return Number(dish.estimated) ? " · KI-Schätzung" : "";
}
function chooseRecipe(id) {
  const dish = state.recipes?.find((x) => Number(x.id) === Number(id));
  $("#source").textContent = sourceLabel(dish);
  for (const key of ["name", ...Object.keys(nutrients)])
    dialog.querySelector('[name="' + key + '"]').value =
      key === "name" ? (dish?.title ?? "") : (dish?.[key] ?? "");
}
function foodEntry(day, index = -1, planId = null) {
  const old = p.food?.[index];
  const meal = old || state.meals?.find((x) => Number(x.planId) === planId);
  const fromPlan = old?.planId ?? planId;
  modal(
    old ? "Eintrag bearbeiten" : "Essen eintragen",
    `
 ${!meal && state.recipes?.length ? `<label>Aus dem Rezeptbuch<select name="recipe" onchange="chooseRecipe(this.value)"><option value="">Eigene Eingabe</option>${state.recipes.map((x) => `<option value="${Number(x.id)}">${esc(x.title)}</option>`).join("")}</select></label>` : ""}
 <label>Gericht, Snack oder Getränk<input name="name" maxlength="255" required value="${esc(meal?.name || meal?.title || meal?.slot || "")}" placeholder="z. B. Apfel und Joghurt"></label>
 <label>Meine Portionen · ${fmt(day)}<input name="amount" type="number" step="0.01" min="0.01" max="100" required value="${esc(old?.amount ?? 1)}"></label>
 <small>Werte pro Portion<span id="source">${sourceLabel(meal)}</span>. Unbekannte Angaben leer lassen.</small>
 <div class="nutrients">${Object.entries(nutrients)
   .map(
     ([k, label]) =>
       `<label>${label} (${k === "kcal" ? "kcal" : "g"})<input name="${k}" type="number" step="0.01" min="0" max="50000" value="${esc(meal?.[k] ?? "")}"></label>`,
   )
   .join("")}</div>
 <strong id="subtotal"></strong>
 ${old ? '<label class="remove"><input type="checkbox" name="del"> Eintrag löschen</label>' : ""}`,
    (b) => {
      const food = [...(p.food || [])];
      if (old) food.splice(index, 1);
      if (!b.del) {
        if (!b.name.trim()) throw Error("Bitte gib einen Namen ein.");
        const x = {
          name: b.name.trim(),
          day,
          amount: Number(b.amount),
          planId:
            fromPlan ??
            (b.recipe
              ? Number(
                  dayBalance(day).pending.find(
                    (m) => Number(m.id) === Number(b.recipe),
                  )?.planId,
                ) || null
              : null),
        };
        for (const k in nutrients) x[k] = optional(b[k]);
        const source =
          meal || state.recipes?.find((v) => Number(v.id) === Number(b.recipe));
        if (source) {
          x.estimated = Number(source.estimated) || 0;
          const pending = Number(source.pendingRecipe || source.id);
          if (
            pending &&
            Object.keys(nutrients).some(
              (k) => source[k] == null && x[k] == null,
            )
          )
            x.pendingRecipe = pending;
        }
        food.push(x);
      }
      return save("personal", { ...p, food });
    },
    old ? "Speichern" : "Als gegessen speichern",
  );
  const form = dialog.querySelector("form");
  form.oninput = () =>
    ($("#subtotal").textContent =
      form.elements.kcal.value === ""
        ? "Kalorien unbekannt"
        : amountText(form.elements.amount.value * form.elements.kcal.value) +
          " kcal insgesamt");
  form.onchange = form.oninput;
  form.oninput();
}
function diary(day) {
  const b = dayBalance(day);
  const extra = b.pending.length;
  const food = b.eaten
    .map((x) =>
      row(
        x.name,
        amountText(x.amount) +
          " × Portion · " +
          (x.kcal == null
            ? "Kalorien fehlen"
            : amountText(x.amount * x.kcal) + " kcal") +
          sourceLabel(x),
        `foodEntry('${day}',${p.food.indexOf(x)})`,
      ),
    )
    .join("");
  return `<section class="diary">
 <div class="row"><h2>${day === date() ? "Heute" : fmt(day)} · Ernährung</h2><button class="primary" onclick="foodEntry('${day}')">${icon("plus")} Essen</button></div>
 <div class="budget">
 <div><small>Gegessen</small><strong>${b.complete ? "" : "≥ "}${num(Math.round(b.intake))} kcal</strong></div>
 <button onclick="energySettings('${day}')"><small>Tagesbedarf (ca.) ${icon("edit")}</small><strong>${b.budget == null ? "Einrichten" : num(b.budget) + " kcal"}</strong></button>
 <div><small>Aktuelle Bilanz</small><strong>${balanceText(b, b.complete ? b.intake : null)}</strong></div>
 </div>
 ${b.budget != null && b.complete ? `<progress value="${Math.min(b.intake, b.budget)}" max="${b.budget}"></progress>` : ""}
 <button class="energy" onclick="energySettings('${day}')">${p.base ? num(p.base) + " kcal Ruheenergie" : "Ruheenergie festlegen"} + ${b.active == null ? "aktive kcal ergänzen" : num(b.active) + " kcal aktiv"}${log(day)?.watch ? " · Apple Watch" : ""} ${icon("edit")}</button>
 <div class="macros">${Object.keys(nutrients)
   .slice(1)
   .map(
     (k) =>
       `<span>${nutrients[k]} <b>${b.eaten.some((x) => x[k] == null) ? "≥ " : ""}${amountText(b.total(b.eaten, k))} g</b></span>`,
   )
   .join("")}</div>
 ${b.eaten.some((x) => Object.keys(nutrients).some((k) => x[k] == null)) ? "<p>≥ zeigt nur bekannte Werte. Ergänze fehlende Angaben direkt im Eintrag.</p>" : ""}
 <h3>Gegessen</h3>${food || "<p>Noch kein Essen eingetragen.</p>"}
 <div class="row"><h3>Noch geplant</h3><a href="${book}planner.php?week=${monday(day)}" target="_blank" rel="noopener">Rezeptbuch ↗</a></div>
 ${state.offline ? "<p>Rezeptbuch gerade nicht erreichbar.</p>" : extra ? b.pending.map((x) => `<div class="item"><span>${esc(x.title || x.slot)}<small>${esc(x.slot)} · ${x.kcal == null ? "Kalorien fehlen" : amountText(+x.kcal) + " kcal pro Portion"}${sourceLabel(x)}</small>${x.id ? `<a target="_blank" rel="noopener" href="${book}recipe.php?id=${Number(x.id)}">Zum Rezept ↗</a>` : ""}</span><button onclick="foodEntry('${day}',-1,${Number(x.planId)})">Gegessen?</button></div>`).join("") : "<p>Keine weiteren Mahlzeiten geplant.</p>"}
 ${extra ? `<div class="forecast">Mit je einer weiteren Portion pro geplantem Gericht · ${b.forecast == null ? "Kalorien fehlen" : num(Math.round(b.forecast)) + " kcal insgesamt · " + balanceText(b, b.forecast)}</div>` : ""}
 </section>`;
}
function monday(day) {
  const d = new Date(day + "T12:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
