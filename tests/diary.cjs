const { chromium } = require("playwright");
const fs = require("fs"),
  assert = require("node:assert/strict");
const dir = fs.mkdtempSync("/tmp/fit-diary-");
fs.mkdirSync(dir + "/data");
fs.cpSync("public", dir + "/public", { recursive: true });
const day = new Date().toLocaleDateString("sv-SE");
fs.writeFileSync(
  dir + "/test.json",
  JSON.stringify({
    recipes: [
      {
        id: 101,
        title: "Suppe",
        kcal: "320.00",
        fat: 10,
        protein: 20,
        carbs: 30,
      },
    ],
    meals: [{ id: 101, day, planId: 12, slot: "Mittagessen", portions: 4 }],
  }),
);
const proc = require("child_process").spawn(
  "php",
  ["-S", "127.0.0.1:8138", "-t", dir + "/public"],
  {
    env: {
      ...process.env,
      FIT_MODE: "family",
      FIT_RECIPE_URL: dir + "/test.json",
    },
  },
);
proc.stderr.on("data", (s) => {
  if (/Fatal|Error|Warning/.test(s)) console.log(String(s));
});
(async () => {
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(2800);
    p.on("pageerror", console.log);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const fill = (n, v) => p.fill('[name="' + n + '"]', v);
    const check = (t) => p.getByText(t, { exact: true }).first().waitFor();
    const base = "http://127.0.0.1:8138/";
    await p.goto(base);
    await check("Hallo, Andy!");
    await p.click(".budget button");
    await fill("base", "1600");
    await fill("active", "400");
    await click("Speichern");
    await check("2.000 kcal übrig");
    await click("Gegessen?");
    await fill("amount", "1.5");
    await click("Als gegessen speichern");
    await check("480 kcal");
    await check("1.520 kcal übrig");
    await check("30 g");
    await click("Essen");
    await fill("name", "Keks");
    await fill("kcal", "120");
    await click("Als gegessen speichern");
    await check("1.400 kcal übrig");

    for (const active of [500, 600, 600]) {
      const res = await fetch(base + "api.php?watch=1&profile=Andy", {
        method: "POST",
        headers: { "X-Fit": "1" },
        body: JSON.stringify({ day, active }),
      });
      assert.equal(res.status, 200);
    }
    await p.reload();
    await check("1.600 kcal übrig");
    await p.click('nav a:text("Wochenplan")');
    await check("600 kcal · 1.600 kcal übrig →");
    assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
    await p.click("aside button");
    await click("Zu Josi wechseln →");
    await check("Gegessen?");
    await click("Essen");
    await p.selectOption("dialog select", "101");
    assert.equal(await p.inputValue("[name=kcal]"), "320.00");
    await fill("kcal", "");
    await click("Als gegessen speichern");
    await check("Kalorien fehlen");
    const fixture = JSON.parse(fs.readFileSync(dir + "/test.json"));
    fixture.recipes.push({
      id: 102,
      title: "Pasta",
      kcal: null,
      protein: null,
      carbs: null,
      fat: null,
    });
    fs.writeFileSync(dir + "/test.json", JSON.stringify(fixture));
    await p.reload();
    await click("Essen");
    await p.selectOption("dialog select", "102");
    await fill("protein", "15");
    await click("Als gegessen speichern");
    await p
      .getByText(/Schätzung ausstehend/)
      .first()
      .waitFor();
    const getFood = async () =>
      (await (await fetch(base + "api.php?profile=Josi")).json()).personal.food;
    assert.equal((await getFood())[1].pendingRecipe, 102);
    Object.assign(fixture.recipes[1], {
      kcal: "410.00",
      protein: 12,
      carbs: 50,
      fat: 18,
      estimated: 15,
    });
    fs.writeFileSync(dir + "/test.json", JSON.stringify(fixture));
    const [first, second] = await getFood();
    assert.equal(first.kcal, null);
    assert.equal(second.kcal, 410);
    assert.equal(second.protein, 15);
    assert.equal(second.pendingRecipe, undefined);
    fixture.recipes[1].kcal = 800;
    fs.writeFileSync(dir + "/test.json", JSON.stringify(fixture));
    assert.equal((await getFood())[1].kcal, 410);
    await p.reload();
    await p
      .getByText(/KI-Schätzung/)
      .first()
      .waitFor();
    const wday = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Berlin",
    }).format(new Date());
    const profile = await (await fetch(base + "api.php?profile=Josi")).json();
    const personal = {
      ...profile.personal,
      body: { sex: "f", age: 40, height: 160, pal: 1.4 },
      logs: [{ day: wday, kg: 60 }],
    };
    const headers = { "X-Fit": "1", "Content-Type": "application/json" };
    assert.equal(
      (
        await fetch(base + "api.php?profile=Josi", {
          method: "POST",
          headers,
          body: JSON.stringify({
            personal,
            personalVersion: profile.personalVersion,
          }),
        })
      ).status,
      200,
    );
    await p.goto(base + "#heute");
    await p.reload();
    await check("1.735 kcal");
    await click("Eintrag");
    await fill("v0", "61");
    await click("Speichern");
    await check("1.749 kcal");
    await click("Apple Watch verbinden");
    const link = await p.locator("dialog a").getAttribute("href");
    assert.equal(link, "shortcut.php?profile=Josi&v=5.1");
    const sync = async (active, unit) =>
      fetch(base + "api.php?profile=Josi&watch=1", {
        method: "POST",
        headers,
        body: JSON.stringify({ active, unit, day: "today" }),
      });
    assert.equal((await sync("", "kcal")).status, 422);
    assert.equal((await sync("430,25", "kcal")).status, 200);
    await p.reload();
    await check("1.679 kcal");
    assert.equal((await sync("418,4", "kJ")).status, 200);
    await p.reload();
    await check("1.349 kcal");
    assert.equal((await sync("900", "g")).status, 422);
    assert.equal(
      (await fetch(base + "shortcut.php?profile=invalid")).status,
      404,
    );
    const v2 = (active) => fetch(base+"api.php?watch=2&profile=Josi",{
      method:"POST",headers,body:JSON.stringify({day:"today",unit:"kcal",active})
    })
    for (const [value,message] of [
      [undefined,/fehlt das Feld active/],["",/Keine Summe/],[0,/Summe ist 0/],
      [["21","23"],/einzelne Zahl/],["1\n2",/einzelne Zahl/],["55 kJ",/Einheiten/],
      ["-2",/Empfangen: -2/],["120000",/Empfangen: 120000/],["123.456,7",/123\.456,7/]
    ]) {
      const rejected=await v2(value)
      assert.equal(rejected.status,422)
      assert.match(await rejected.text(),message)
    }
    await p.reload()
    await check("1.349 kcal")
    for (const sample of ["1.234,25 kcal","1,234.25 kcal",["1 234,25 kcal"]]) {
      assert.equal((await v2(sample)).status,200)
      await p.reload()
      await check("2.483 kcal")
    }
    const result=await v2("451,25 kcal")
    assert.equal(await result.text(),"Aktive Energie gespeichert.")
    await p.reload()
    await check("1.700 kcal")
    const v3 = (active) => fetch(base+"api.php?watch=3&profile=Josi",{
      method:"POST",headers,body:JSON.stringify({day:"today",unit:"kcal",active})
    })
    const rejectedSum=await v3("180119000000057000")
    assert.equal(rejectedSum.status,422)
    assert.match(await rejectedSum.text(),/180119000000057000.*zu groß/)
    for (const bad of ["180,12", "", 0, "3\n4", -1, "180 kJ", "1.23.456", [180,20], "1.80119e+17"]) {
      assert.equal((await v3(bad)).status,422)
    }
    await p.reload()
    await check("1.700 kcal")
    for (const active of ["1.234", "1,234", "1 234", 1234]) {
      assert.equal((await v3(active)).status,200)
      await p.reload()
      await check("2.483 kcal")
    }
    for (const valid of ["180 kcal", "180,0", "180.00 kcal", "180 kcal", "180"]) {
      assert.equal(await (await v3(valid)).text(),"Aktive Energie gespeichert.")
    }
    await p.reload()
    await check("1.429 kcal")
    // V4 asks Health to group by day. Only one daily value may be imported.
    const daily = (active, groups = "1", unit = "kcal") =>
      fetch(base + "api.php?watch=4&profile=Josi", {
        method: "POST", headers,
        body: JSON.stringify({day: "today", unit, active, groups}),
      });
    const readProfile = async name => (await (await fetch(base+"api.php?profile="+name)).json()).personal;
    const andyBefore = await readProfile("Andy");
    const josiBefore = await readProfile("Josi");
    for (const bad of [
      ["kcal=180119000000057000"],["kcal=1.80119e17"],["kcal=180", "2"],
      ["kcal=180", "0"],["kcal=0"],["kcal="],["kcal=-5"],["180"],
      ["kcal=180 kJ"],["kcal=1,234"],["kcal=180\n119"],["kcal=20",1,"kJ"],
      ["kcal=180", "unknown"],[["kcal=180"]],["kcal=5.000.000"],
    ]) assert.equal((await daily(...bad)).status,422);
    assert.deepEqual(await readProfile("Josi"),josiBefore);
    for (const [amount, expected] of [
      ["180.119000000057000",180],["180,119",180],["180,119 kcal",180],
      ["180,119 kcal",180],["1.234,75",1235],["1,234.75",1235],
      ["1 234,49",1234],["173",173],
    ]) {
      const response=await daily("kcal="+amount);
      assert.equal(response.status,200);
      assert.equal(await response.text(),"Aktive Energie gespeichert.");
      const josi=await readProfile("Josi");
      const entries=josi.logs.filter(x=>x.day===wday);
      assert.equal(entries.length,1);
      assert.equal(entries[0].active,expected);
      assert.equal(entries[0].kg,61);
      assert.deepEqual(josi.food,josiBefore.food);
    }
    assert.deepEqual(await readProfile("Andy"),andyBefore);
    await p.reload();
    await check("1.422 kcal");
    console.log("V4 rejected invalid data, preserved profiles and updated the daily balance.");
    const v5 = data => fetch(base+"api.php?watch=5&profile=Josi",{
      method:"POST", headers, body:JSON.stringify({day:"today",...data})});
    const yesterday = new Date(Date.parse(wday+"T12:00Z")-86400000).toISOString().slice(0,10);
    const stage = (label,a,b) => "stage="+label+"|"+yesterday+"T"+a+":00:00+02:00|"+yesterday+"T"+b+":00:00+02:00";
    const payload={active:"active=kcal=173,12 kcal",steps:"steps=count=8.103",min:"min=min=25 min|"+wday,km:"km=km=5,723 km",rest:"rest=kcal=1.201,45",pulse:"pulse=count/min=57 bpm|"+wday,kg:99,
        sleep:"sleep="+[stage("Kernschlaf",19,21),stage("Deep",20,22),stage("Wach",22,23),stage("In Bed",19,23)].join("\n")};
    for(let i=0;i<2;i++)assert.equal(await (await v5(payload)).text(),"7/7 gespeichert.");
    const after=await readProfile("Josi");
    const rows=after.logs.filter(x=>x.day===wday);
    assert.equal(rows.length,1);
    assert.deepEqual(["active","steps","min","km","rest","pulse","sleep","kg"].map(k=>rows[0][k]),[173,8103,25,5.72,1201,57,180,61]);
    assert.ok(!JSON.stringify(after).includes("Kernschlaf"));
    assert.equal((await v5({min:"min=min=36|"+yesterday,pulse:"pulse=count/min=71|"+yesterday})).status,422);
    const invalid={active:"active=kcal=180119000000057000",steps:"steps=count=0",min:"min=min=1\nmin=2",rest:"rest=kcal=1,234",km:"km=km=5000 m",pulse:"pulse=count/min=500",sleep:"sleep="+stage("Wach",19,21)};
    assert.equal((await v5(invalid)).status,422);
    assert.deepEqual(await readProfile("Josi"),after);
    assert.match(await (await v5({...invalid,steps:"steps=count=8104"})).text(),/^1\/7/);
    assert.deepEqual(await readProfile("Andy"),andyBefore);
    await p.reload();
    await check("1.374 kcal bisher verbraucht");
    await check("1.422 kcal");
    await check("3 h 0 min");
    await check("5,72 km");
    assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
    console.log("V5 verified all metrics, overlap, missing and invalid values, repeat sync, profiles and mobile layout.");
    console.log(
      "Verified diary, portions, balance, watch import, profile separation and empty nutrition.",
    );
  } finally {
    proc.kill();
    await browser?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
