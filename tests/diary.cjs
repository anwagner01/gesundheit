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
    console.log(
      "Verified diary, portions, balance, watch import, profile separation and empty nutrition.",
    );
  } finally {
    proc.kill();
    await browser?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
