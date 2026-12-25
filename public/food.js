const nutrients = {
  kcal: "Kalorien",
  protein: "Eiweiß",
  carbs: "Kohlenhydrate",
  fat: "Fett",
};
let diaryDay = date();
const amountText = (x) => num(Math.round(x * 100) / 100);
const optional = (v) => (v === "" ? null : Number(v));
function energyFor(day) {
  const body = p.body;
  const kg = sorted(p.logs).find((x) => x.day <= day && x.kg > 0)?.kg;
  const rest =
    body && kg
      ? 10 * kg +
        6.25 * body.height -
        5 * body.age +
        (body.sex === "m" ? 5 : -161)
      : p.base;
  const active = log(day)?.active;
  const estimated = active == null && !!body && !!rest;
  const budget =
    rest && (estimated || active != null)
      ? Math.round(estimated ? rest * body.pal : rest + active)
      : null;
  return { kg, rest, active, budget, estimated };
}
function energySettings(day) {
  const body = p.body;
  const { kg, rest, active } = energyFor(day);
  const current = log(day);
  modal(
    "Mein Tagesbedarf",
    `
 ${
   body
     ? `<p>${kg ? num(kg) + " kg · " + num(Math.round(rest)) + " kcal Ruheenergie" : "Noch kein Gewicht für diesen Tag"}</p>
 <div class="nutrients">
 <label>Alter in Jahren<input name="age" type="number" min="18" max="120" required value="${body.age}"></label>
 <label>Größe in cm<input name="height" type="number" min="80" max="250" step="0.1" required value="${body.height}"></label>
 <label>Formel für<select name="sex"><option value="f" ${body.sex === "f" ? "selected" : ""}>Frauen</option><option value="m" ${body.sex === "m" ? "selected" : ""}>Männer</option></select></label>
 <label>Aktivitätsfaktor<input name="pal" type="number" min="1" max="2.5" step="0.05" required value="${body.pal}"></label>
 </div>
 <small>Die Mifflin-St.-Jeor-Formel nutzt das zuletzt eingetragene Gewicht bis zu diesem Tag. Ohne Aktivitätsdaten schätzen wir den Tagesbedarf mit deinem Faktor (1,4 für überwiegend sitzende Tätigkeit). Änderungen an den Profileinstellungen gelten für alle Tage.</small>
 <button type="button" onclick="entry(date())">Gewicht aktualisieren →</button>`
     : `<label>Ruheenergie für 24 Stunden (kcal)<input type="number" min="1" max="50000" name="base" value="${p.base ?? ""}"></label>`
 }
 <label>Aktive Energie · ${fmt(day)} (kcal)<input type="number" name="active" min="0" max="50000" value="${active ?? ""}"></label>
 <small>Mit Tageswert gilt Ruheenergie plus bisherige aktive Energie. Schritte, Trainings und Aktivitätsfaktor kommen dann nicht zusätzlich dazu.</small>`,
    (b) => {
      const next = optional(b.active);
      const logs = p.logs.filter((x) => x.day !== day);
      if (current || next != null)
        logs.push({
          ...current,
          day,
          active: next,
          watch: current?.active === next && !!current?.watch,
        });
      return save("personal", {
        ...p,
        logs,
        ...(body
          ? {
              body: { sex: b.sex, height: +b.height, age: +b.age, pal: +b.pal },
            }
          : { base: optional(b.base) }),
      });
    },
  );
}
function healthPanel() {
  const x = log(date()) || {};
  const time = (stamp) =>
    new Date(stamp).toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
    });
  const metrics = [
    ["active", "Aktiv", "kcal"],
    ["rest", "Ruheenergie", "kcal"],
    ["km", "Gehen & Laufen", "km"],
    ["pulse", "Ruhepuls", "bpm"],
    ["sleep", "Schlaf", ""],
  ];
  const sum =
    x.watch && x.active != null && x.rest != null
      ? num(x.active + x.rest) + " kcal bisher verbraucht"
      : "Verbrauch bisher";
  return `<section class="health"><div class="row"><h2>${sum}</h2>${watchStatus()}</div>
    <dl>${metrics
      .map(([key, label, unit]) => {
        const v = x[key],
          stamp = x.healthTimes?.[key];
        const display =
          v == null
            ? "–"
            : key === "sleep"
              ? Math.floor(v / 60) + " h " + (v % 60) + " min"
              : num(v) + " " + unit;
        const source =
          v == null
            ? "Offen"
            : key === "active" && !x.watch
              ? "Manuell"
              : stamp
                ? time(stamp)
                : "";
        return `<div><dt>${label}</dt><dd>${esc(display)}</dd><small>${source}</small></div>`;
      })
      .join(
        "",
      )}</dl><small>Aktiv- und Ruheenergie bis zum jeweiligen Import. Das Essensbudget verwendet die geschätzte Ruheenergie für den ganzen Tag.</small></section>`;
}
function watchGuide() {
  modal(
    "Apple Watch",
    `<p>V5.1 liest aktive Energie, Ruheenergie, Schritte, Trainingsminuten, Geh- und Laufstrecke, Ruhepuls und Schlaf. Für Ruhepuls und Training wird der jüngste Tageswert aus bis zu sieben Tagen mit Datum übertragen. Nur heutige Werte zählen. Gewicht bleibt manuell. Zielprofil <b>${user}</b>.</p>
 <a class="primary" href="shortcut.php?profile=${user}&amp;v=5.1">Kurzbefehl für ${user} laden · V5.1</a>
 <ol><li>Auf dem iPhone die geladene Datei öffnen und „Kurzbefehl hinzufügen“ wählen. Bei einem Update „Ersetzen“ wählen. Die neue Version trägt „V5.1“ im Kommentar.</li>
 <li>Im Heim-WLAN einmal starten und die Zugriffe auf Health und den Familienhub erlauben. Die Mitteilung nennt die Anzahl gespeicherter Werte. Fehlende Werte bleiben unverändert.</li>
 <li>Für automatische Übertragungen in Kurzbefehle unter „Automation“ auf + tippen. „App“ wählen, „Fitness“ auswählen, „Wird geöffnet“ und „Sofort ausführen“ aktivieren. Den Kurzbefehl mit V5.1 im Kommentar auswählen. Auch bei einer bestehenden Automation die Auswahl prüfen.</li></ol>
 <small>Zur Berechnung der Schlafdauer werden Schlafphasen mit Uhrzeiten der letzten zwei Tage übertragen. Gespeichert wird nur die Dauer von gestern 18 Uhr bis heute 18 Uhr, soweit bereits gemessen. Öffne Fitness zu Hause und vergleiche den ersten Wert mit dem roten Ring. Mehrere Datenquellen in Health können zu Abweichungen führen. Der Import ersetzt den Tageswert. Nur im vertrauten Heim-WLAN verwenden (HTTP).</small>`,
  );
}
function watchStatus() {
  const last = sorted(p.logs).find((x) => x.synced);
  return `<button class="watchLink" onclick="watchGuide()">${last ? "Apple Health · " + fmt(last.day) + " · " + new Date(last.synced).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "Apple Watch verbinden"} ${icon("next")}</button>`;
}
function dayBalance(day) {
  const eaten = (p.food || []).filter((x) => x.day === day);
  const pending = (state.meals || []).filter(
    (x) => x.day === day && !eaten.some((v) => v.planId === Number(x.planId)),
  );
  const energy = energyFor(day);
  function total(items, key) {
    return items.reduce((sum, x) => sum + (x[key] ?? 0) * (x.amount ?? 1), 0);
  }
  const known = (items) => items.every((x) => x.kcal != null);
  const intake = total(eaten, "kcal");
  return {
    eaten,
    pending,
    ...energy,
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
 <button onclick="energySettings('${day}')"><small>${b.estimated ? "Tagesbedarf (ca.)" : "Tagesbedarf bisher"} ${icon("edit")}</small><strong>${b.budget == null ? "Einrichten" : num(b.budget) + " kcal"}</strong></button>
 <div><small>Aktuelle Bilanz</small><strong>${balanceText(b, b.complete ? b.intake : null)}</strong></div>
 </div>
 ${b.budget != null && b.complete ? `<progress value="${Math.min(b.intake, b.budget)}" max="${b.budget}"></progress>` : ""}
 <div class="row energyRow"><button class="energy" onclick="energySettings('${day}')">${b.rest ? num(Math.round(b.rest)) + " kcal Ruheenergie" : "Ruheenergie festlegen"} ${b.estimated ? "× " + num(p.body.pal) + " (geschätzt)" : b.active == null ? "+ aktive kcal ergänzen" : "+ " + num(b.active) + " kcal aktiv"}${log(day)?.watch ? " · Apple Health" : ""} ${icon("edit")}</button>
 ${state.shared && page !== "Heute" && day === date() ? watchStatus() : ""}</div>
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
