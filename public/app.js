const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog");
const paths = {
  Heute: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Verlauf: "M3 3v18h18M6 15l5-6 4 3 6-7",
  Wochenplan:
    "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4",
  Familie:
    "M15 21v-2a6 5 0 0 0-12 0v2M9 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8M16 4q6 3 0 7m1 4q5 1 4 6",
  Gewicht:
    "M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M7 8q5-4 10 0l-2 4H9zM12 12l1-3",
  Schritte:
    "M4 13Q1 3 7 2q4 0 2 11zM4 16h5q1 7-5 3zM15 16Q12 5 17 5q6 2 3 11zM15 19h5q-1 6-5 2z",
  Sport:
    "M2 14l8 8m4-20 8 8M5 11l8 8m-2-14 8 8M9 15l6-6M3 15l3-3m3 9 3-3M12 6l3-3m3 9 3-3",
  plus: "M12 5v14M5 12h14",
  down: "M7 10l5 5 5-5",
  next: "M9 6l6 6-6 6",
  close: "M6 6l12 12M6 18 18 6",
  flag: "M5 22V4q4-3 8 0t7 0v10q-4 3-8 0t-7 0",
  food: "M4 3v6q4 6 8 0V3M8 3v18M20 21V3q-6 4-5 11h5",
  edit: "M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4",
};
const icon = (k) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const date = (n = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + n);
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
};
const fmt = (d, options = { day: "numeric", month: "short" }) =>
  new Date(d + "T12:00").toLocaleDateString("de-DE", options);
const num = (x) => (x == null ? "–" : x.toLocaleString("de-DE"));
const week = () => -(new Date().getDay() + 6) % 7;
const types = ["Gewicht", "Schritte", "Sport"],
  units = ["kg", "Schritte", "Min."],
  pages = ["Heute", "Verlauf", "Wochenplan", "Familie"];
let state = {},
  p,
  f,
  user,
  page,
  metric = 0,
  range = 28,
  offset = 0;
const book = "http://rezeptbuch.wagner.home/";
function sample(name) {
  const a = name === "Andy",
    logs = [];
  for (let i = 0; i < 90; i++) {
    const kg =
      (a ? 92.4 : 74.2) +
      i * 0.063 +
      0.36 * Math.sin(i * 0.72) +
      0.16 * Math.sin(i * 2);
    logs.push({
      day: date(-i),
      kg: +kg.toFixed(1),
      steps: i ? Math.round(6700 + 2900 * Math.sin(i * 5.2)) : a ? 6240 : 7830,
      min: i ? [0, 42, 18, 0, 23, 10, 40][i % 7] : a ? 35 : 25,
    });
  }
  return { logs, goals: [a ? 85 : 70, 8000, 45] };
}
async function api(body) {
  const r = await fetch(
    "api.php?profile=" +
      (user || (localStorage.fitProfile === "Josi" ? "Josi" : "Andy")),
    body
      ? {
          method: "POST",
          headers: { "X-Fit": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Speichern fehlgeschlagen.");
  return data;
}
async function init() {
  try {
    state = await api();
    if (state.locked) return login();
    user = state.user || localStorage.demoUser || "Andy";
    p = state.demo
      ? JSON.parse(localStorage["demo" + user] || "null") || sample(user)
      : state.personal || { logs: [], goals: [null, null, null] };
    f = state.demo
      ? JSON.parse(localStorage.demoFamily || "null") ||
        [0, 1, 2]
          .map((n) => ({
            day: date(week() + Math.min(n, -week())),
            name: ["Radtour", "Waldspaziergang", "Runde zum Spielplatz"][n],
          }))
          .slice(0, Math.min(2, 1 - week()))
      : state.family || [];
    render();
  } catch (e) {
    main.textContent =
      "Daten konnten nicht geladen werden. Bitte Verbindung prüfen.";
  }
}
async function save(key, value) {
  if (state.demo)
    localStorage[key === "family" ? "demoFamily" : "demo" + user] =
      JSON.stringify(value);
  else {
    const result = await api({
      [key]: value,
      [key + "Version"]: state[key + "Version"],
    });
    state = result;
    p = state.personal || { logs: [], goals: [null, null, null] };
    f = state.family || [];
  }
  if (key === "family") f = value;
  else p = value;
}
function modal(title, html, submit, label = "Speichern") {
  dialog.innerHTML = `<form><div class="row"><h2>${title}</h2><button type="button" aria-label="Schließen" onclick="dialog.close()">${icon("close")}</button></div>${html}<small role="alert"></small>${submit ? `<button class="primary">${label}</button>` : ""}</form>`;
  dialog.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    if (!submit) return;
    const btn = e.target.querySelector(".primary");
    btn.disabled = true;
    try {
      await submit(Object.fromEntries(new FormData(e.target)));
      dialog.close();
      render();
    } catch (err) {
      dialog.querySelector("small").textContent = err.message;
      btn.disabled = false;
    }
  };
  dialog.showModal();
}
function login() {
  $("nav").innerHTML = $("aside").innerHTML = "";
  main.innerHTML =
    '<section class="login"><h1>Willkommen</h1><p>Öffne deinen persönlichen Bereich.</p><button class="primary" onclick="signIn()">Anmelden</button></section>';
}
function signIn() {
  modal(
    "Anmelden",
    '<label>Profil<select name="login"><option>Andy</option><option>Josi</option></select></label><label>Passwort<input type="password" name="password" required></label>',
    async (body) => {
      await api(body);
      await init();
    },
    "Anmelden",
  );
}
function account() {
  modal(
    "Mein Profil",
    `<button type="button" onclick="goals()">${icon("flag")} Persönliche Ziele</button>${state.demo ? `<p>Demo mit Beispieldaten. Änderungen bleiben ungeschützt in diesem Browser. Bitte keine echten Gesundheitsdaten eintragen.</p><button type="button" onclick="switchUser()">Zu ${user === "Andy" ? "Josi" : "Andy"} wechseln →</button><button type="button" onclick="resetDemo()">Demo zurücksetzen</button>` : state.shared ? `<button type="button" onclick="switchUser()">Zu ${user === "Andy" ? "Josi" : "Andy"} wechseln →</button><button type="button" onclick="energySettings(date())">Tagesbedarf</button><button type="button" onclick="watchGuide()">Apple Watch verbinden</button><small>Beide Profile sind für alle im Heimnetz zugänglich.</small>` : '<button type="button" onclick="logout()">Abmelden</button>'}`,
  );
}
async function logout() {
  await api({ logout: true });
  location.reload();
}
function switchUser() {
  localStorage[state.shared ? "fitProfile" : "demoUser"] =
    user === "Andy" ? "Josi" : "Andy";
  location.reload();
}
function resetDemo() {
  if (confirm("Beide Demoprofile und Ausflüge zurücksetzen?")) {
    for (const k of ["demoAndy", "demoJosi", "demoFamily"])
      localStorage.removeItem(k);
    location.reload();
  }
}
const fields = (vals, goal = false) =>
  types
    .map(
      (k, i) =>
        `<label>${goal ? ["Wunschgewicht", "Schritte pro Tag", "Sport pro Tag"][i] : k} (${units[i]})<input type="number" min="${i === 0 ? 1 : 0}" max="${[600, 200000, 1440][i]}" step="${i === 0 ? "0.1" : 1}" name="v${i}" value="${vals[i] ?? ""}"></label>`,
    )
    .join("");
const vals = (b) =>
  types.map((_, i) => (b["v" + i] === "" ? null : Number(b["v" + i])));
function goals() {
  modal("Meine Ziele", fields(p.goals, true), (b) =>
    save("personal", { ...p, goals: vals(b) }),
  );
}
const values = (x) => [x?.kg, x?.steps, x?.min];
const log = (d) => p.logs.find((x) => x.day === d);
function entry(day = date()) {
  modal(
    "Tageswerte",
    `<label>Datum<input name="day" type="date" required max="${date()}" value="${day}" onchange="if(this.value)entry(this.value)"></label>${fields(values(log(day)))}<small>Tagessummen eintragen. Leere Felder entfernen den jeweiligen Wert.</small>`,
    (b) => {
      const [kg, steps, min] = vals(b),
        logs = p.logs.filter((x) => x.day !== b.day);
      const old = log(b.day);
      const healthTimes = { ...old?.healthTimes };
      if (steps !== old?.steps) delete healthTimes.steps;
      if (min !== old?.min) delete healthTimes.min;
      if (
        ["active", "km", "pulse", "rest", "sleep"].some(
          (k) => old?.[k] != null,
        ) ||
        vals(b).some((x) => x != null)
      )
        logs.push({ ...old, day: b.day, kg, steps, min, healthTimes });
      return save("personal", { ...p, logs });
    },
  );
}
function outing(index = -1) {
  const x = f[index];
  modal(
    "Familienausflug",
    `<label>Was habt ihr gemacht?<input name="name" required maxlength="70" value="${esc(x?.name || "")}" placeholder="z. B. Runde im Park"></label><label>Datum<input type="date" name="day" max="${date()}" required value="${x?.day || date()}"></label>${x ? '<label><input type="checkbox" name="del"> Ausflug löschen</label>' : ""}`,
    (b) => {
      const items = f.filter((_, i) => i !== index);
      if (!b.del) items.push({ day: b.day, name: b.name });
      return save("family", items);
    },
  );
}
const sorted = (items) => [...items].sort((a, b) => b.day.localeCompare(a.day));
function data(i, n) {
  return Array.from({ length: n }, (_, j) => values(log(date(j - n + 1)))[i]);
}
function spark(i) {
  const a = data(i, 14),
    valid = a.filter((x) => x != null);
  if (!valid.length) return "";
  const low = Math.min(...valid),
    span = Math.max(...valid) - low || 1;
  return `<svg class="spark" viewBox="0 0 104 46">${i ? a.map((v, j) => (v == null ? "" : `<rect x="${j * 7.5}" y="${44 - (40 * v) / (Math.max(...valid) || 1)}" width="5" height="${(40 * v) / (Math.max(...valid) || 1)}" rx="2.5" opacity="${j === 13 ? 1 : 0.5}"/>`)).join("") : `<polyline points="${a.map((v, j) => (v == null ? "" : j * 7.8 + "," + (41 - ((v - low) / span) * 36))).join(" ")}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="3"/>`}</svg>`;
}
function cards() {
  return (
    '<div class="cards">' +
    types
      .map((k, i) => {
        const x = i ? log(date()) : sorted(p.logs).find((x) => x.kg != null),
          v = values(x)[i],
          g = p.goals[i];
        return `<button class="card c${i}" onclick="metric=${i};location.hash='verlauf';render()"><span class="title"><b>${icon(k)}</b>${k}</span><strong>${num(v)} <small>${i === 1 ? "" : units[i]}</small></strong><small>${!i && x && x.day !== date() ? fmt(x.day) + " · " : ""}${g ? "Ziel " + num(g) + (i === 1 ? "" : " " + units[i]) : "Kein Ziel gesetzt"}</small>${spark(i)}</button>`;
      })
      .join("") +
    "</div>"
  );
}
function chart() {
  const a = data(metric, range),
    valid = a.filter((x) => x != null);
  const lo = metric ? 0 : Math.floor(Math.min(...valid) - 0.25),
    hi = Math.ceil(Math.max(...valid) + 0.25);
  const x = (j) => 46 + (j * 540) / (range - 1),
    y = (v) => 190 - ((v - lo) * 174) / (hi - lo);
  const pts = a
    .map((v, j) => (v == null ? "" : x(j) + "," + y(v)))
    .filter(Boolean);
  const ticks = Array.from({ length: 5 }, (_, i) => i);
  const last = a.lastIndexOf(valid.at(-1));
  const graph = valid.length
    ? `<svg class="graph" viewBox="0 0 612 229">
 <defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#57bf90" stop-opacity=".32"/><stop offset="1" stop-color="#57bf90" stop-opacity=".02"/></linearGradient></defs>
 ${ticks.map((i) => `<text x="0" y="${20 + i * 43.5}">${num(+(hi - ((hi - lo) * i) / 4).toFixed(1))}</text><path d="M46 ${16 + i * 43.5}h540" stroke="#dce6e1" stroke-dasharray="4 4"/>`).join("")}
 ${ticks.map((i) => `<text text-anchor="middle" x="${46 + i * 135}" y="218">${fmt(date(Math.round((range - 1) * (i / 4 - 1))))}</text>`).join("")}
 <polygon points="${x(a.findIndex((v) => v != null))},190 ${pts.join(" ")} ${x(last)},190" fill="url(#fade)"/>
 <polyline points="${pts.join(" ")}" fill="none" stroke="#188561" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>
 ${a.map((v, j) => (v == null ? "" : `<circle cx="${x(j)}" cy="${y(v)}" r="${j === last ? 6 : 3}" fill="#16835f" stroke="white" stroke-width="${j === last ? 2 : 0}" onclick="entry('${date(j - range + 1)}')"><title>${fmt(date(j - range + 1))} · ${num(v)} ${units[metric]}</title></circle>`)).join("")}</svg>`
    : '<p class="empty">Noch keine Werte in diesem Zeitraum.</p>';
  const diff = +(valid.at(-1) - valid[0]).toFixed(1);
  return `<section class="chart"><div class="row"><h2>${["Gewichtsverlauf", "Schritte", "Sportminuten"][metric]}</h2><select aria-label="Zeitraum" onchange="range=+this.value;render()">${[7, 28, 90].map((n) => `<option value="${n}" ${n === range ? "selected" : ""}>${n === 28 ? "4 Wochen" : n + " Tage"}</option>`).join("")}</select></div><p>${valid.length > 1 ? `<em>${diff > 0 ? "+" : ""}${num(diff)} ${units[metric]}</em> im Zeitraum` : "Tageswerte in " + units[metric]}</p>${graph}</section>`;
}
function challenge() {
  const n = f.filter((x) => x.day >= date(week()) && x.day <= date()).length;
  return `<section class="challenge"><div class="title">${icon("flag")} Familienziel der Woche</div><h2>${n >= 3 ? "Ziel erreicht!" : "Gemeinsam raus"}</h2><p>${n} von 3 Ausflügen geschafft</p><div class="progress">${[0, 1, 2].map((i) => `<i class="${i < n ? "done" : ""}"></i>`).join("")}</div><button onclick="outing()">${icon("plus")} Ausflug eintragen</button></section>`;
}
function meals(day) {
  const list = state.demo
    ? [
        {
          title: [
            "Vollkornwraps mit Gemüse",
            "Kartoffel-Lauch-Suppe",
            "Linsenbolognese",
            "Ofengemüse mit Kräuterquark",
            "Pizza mit Salat",
            "Gemüsepfanne mit Reis",
            "Kürbissuppe",
          ][new Date(day + "T12:00").getDay()],
          slot: "Abendessen",
          portions: 4,
        },
      ]
    : state.meals?.filter((x) => x.day === day);
  return (
    list
      ?.map(
        (x) =>
          `<a class="meal" href="${book}${x.id ? "recipe.php?id=" + Number(x.id) : "planner.php?week=" + date(week() + offset)}" target="_blank" rel="noopener"><b>${esc(x.title || x.slot)}</b><small>${esc(x.slot)} · ${num(+x.portions)} Portionen${state.demo ? " · Beispiel" : x.kcal == null ? " · Kalorien fehlen" : " · " + amountText(+x.kcal) + " kcal je Portion"}${sourceLabel(x)}</small></a>`,
      )
      .join("") ||
    `<small>${state.offline ? "Rezeptbuch nicht erreichbar" : state.meals ? "Noch nichts geplant" : "Rezeptbuch noch nicht verbunden"}</small>`
  );
}
function row(title, sub, action) {
  return `<button class="item" onclick="${action}"><span>${esc(title)}<small>${esc(sub)}</small></span>${icon("edit")}</button>`;
}
function history() {
  return `<div class="tabs">${types.map((s, i) => `<button class="${metric === i ? "active" : ""}" onclick="metric=${i};render()">${s}</button>`).join("")}</div>${chart()}<section><div class="row"><h2>Meine Einträge</h2><button onclick="goals()">${icon("flag")} Ziele</button></div>${
    sorted(p.logs)
      .map((x) =>
        row(
          fmt(x.day, { dateStyle: "long" }),
          values(x)
            .map((v, i) => num(v) + " " + units[i])
            .join(" · "),
          `entry('${x.day}')`,
        ),
      )
      .join("") || "<p>Noch keine Einträge.</p>"
  }</section>`;
}
function plan() {
  const start = week() + offset;
  return `<section><div class="row"><button aria-label="Vorige Woche" onclick="offset-=7;render()" ${offset <= -7 ? "disabled" : ""}>←</button><h2>${fmt(date(start))} – ${fmt(date(start + 6))}</h2><button aria-label="Nächste Woche" onclick="offset+=7;render()" ${offset >= 21 ? "disabled" : ""}>→</button></div>
 ${Array.from({ length: 7 }, (_, i) => {
   const d = date(start + i);
   const balance = dayBalance(d);
   return `<div class="plan ${d === date() ? "current" : ""}"><b>${fmt(d, { weekday: "short", day: "numeric", month: "numeric" })}</b><div>${meals(d)}</div><span>${!state.demo && d <= date() ? `<button class="daylink" onclick="diaryDay='${d}';render();document.querySelector('.diary').scrollIntoView()">${balance.complete ? "" : "≥ "}${num(Math.round(balance.intake))} kcal · ${balanceText(balance, balance.complete ? balance.intake : null)} →</button>` : ""}${f
     .filter((x) => x.day === d)
     .map((x) => esc(x.name))
     .join(", ")}</span></div>`;
 }).join("")}
 <div class="links"><a href="${book}planner.php?week=${date(start)}">Wochenplan bearbeiten ↗</a><a href="${book}shopping_list.php?week=${date(start)}">Einkaufsliste ↗</a></div></section>${state.demo ? "" : `<label class="picker">Ernährungstagebuch<input aria-label="Tag wählen" type="date" value="${diaryDay}" max="${date()}" onchange="if(this.value&&this.validity.valid){diaryDay=this.value;render()}"></label>${diary(diaryDay)}`}`;
}
function render() {
  if (state.locked) return login();
  page =
    pages.find((x) => x.toLowerCase() === location.hash.slice(1)) || "Heute";
  $("nav").innerHTML = pages
    .map(
      (s) =>
        `<a href="#${s.toLowerCase()}" class="${s === page ? "active" : ""}">${icon(s)}${s}</a>`,
    )
    .join("");
  $("aside").innerHTML =
    `<button onclick="account()"><b>${user[0]}</b>${user}${icon("down")}</button>`;
  const today = page === "Heute",
    family = page === "Familie";
  main.innerHTML = `<div class="row heading"><div><small>${fmt(date(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${state.demo ? " <em>Demo</em>" : ""}</small><h1>${today ? "Hallo, " + user + "!" : page === "Verlauf" ? "Mein Verlauf" : family ? "Unsere Ausflüge" : page}</h1></div>
 ${page === "Wochenplan" ? `<a class="primary" href="${book}">Rezeptbuch ↗</a>` : `<button class="primary" onclick="${family ? "outing()" : "entry()"}">${icon("plus")}${family ? "Ausflug" : "Eintrag"}</button>`}</div>
 ${
   today
     ? cards() +
       (state.shared ? healthPanel() : "") +
       (state.demo
         ? `<div class="grid">${chart()}${challenge()}</div><section class="dinner"><div class="title">${icon("food")} Heute im Speiseplan</div><div>${meals(date())}</div><a href="#wochenplan">Wochenplan ${icon("next")}</a></section>`
         : diary(date()) + `<div class="grid">${chart()}${challenge()}</div>`)
     : family
       ? `<div class="grid"><section><h2>Gemeinsam erlebt</h2>${
           sorted(f)
             .map((x) =>
               row(
                 x.name,
                 fmt(x.day, { dateStyle: "long" }),
                 `outing(${f.indexOf(x)})`,
               ),
             )
             .join("") || "<p>Tragt euren ersten Ausflug ein.</p>"
         }</section>${challenge()}</div>`
       : page === "Verlauf"
         ? history()
         : plan()
 }
 <footer>${state.demo ? "Demo · Beispieldaten im Browser · Keine echten Gesundheitsdaten eingeben" : (state.shared ? "Offenes Profil · " : "Profil · ") + user} · <button onclick="account()">Profil verwalten</button></footer>`;
}
window.onhashchange = () => {
  offset = 0;
  metric = location.hash === "#heute" ? 0 : metric;
  render();
  scrollTo(0, 0);
};
window.addEventListener("DOMContentLoaded", init);
let refreshing = false;
async function refresh() {
  if (!state.shared || dialog.open || refreshing) return;
  refreshing = true;
  const before = state;
  try {
    const next = await api();
    if (
      !dialog.open &&
      state === before &&
      next.shared &&
      JSON.stringify(state) !== JSON.stringify(next)
    ) {
      state = next;
      p = next.personal;
      f = next.family || [];
      render();
    }
  } catch {
  } finally {
    refreshing = false;
  }
}
window.addEventListener("focus", refresh);
setInterval(() => {
  if (!document.hidden) refresh();
}, 60000);
