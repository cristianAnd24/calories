/* Screenshot scenario for Calories, run by kit/tools/shots.cjs:

     NODE_PATH=<folder>/node_modules node kit/tools/shots.cjs Calories/tools/shots.cjs <outdir> [combo,...] [state]

   Every state is a fresh page on 2026-12-10 at 15:00 in Toronto, seeded with the same made-up diary:
   a profile and goal, six weeks of food (with gaps), sixteen weeks of weigh-ins, own and group foods,
   three recipes and two saved meals. Nothing here is real data.

   Sync stays off: no key is seeded. The app gates on a key as well as a profile
   (needsGate = !S.key || !S.meta.profile), so the init script calls the app's own hideGate() once the
   page has run, which is what joining does. Every request off this machine is refused by the harness;
   the routes below only make that explicit. The `gate` state loads the page with ?fresh, which the init
   script reads as "seed nothing". */
"use strict";
const fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, "..");
const TODAY = "2026-12-10";

/* ---------- seed data ---------- */
const DB = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, "foods.json"), "utf8")).foods.map(f => [f[0], f]));
const usda = id => {
  const f = DB.get(id);
  if (!f) throw new Error("foods.json has no food " + id);
  return { ref: "u:" + id, name: f[1], n: f[3], portions: f[4] || [] };
};
const r1 = x => Math.round(x * 10) / 10;
const shift = (k, n) => { const d = new Date(k + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const at = (k, h, m = 0) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), h + 5, m);
/* A fixed sequence, so the seed is the same on every run. */
let seed = 20261210;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = a => a[Math.floor(rnd() * a.length)];
const nulls = n => n.concat(new Array(20 - n.length).fill(null));

const U = {
  egg: usda(171287), oats: usda(2708489), banana: usda(173944), chicken: usda(171477), rice: usda(168878),
  milk: usda(2705386), toast: usda(172689), yogurt: usda(170894), apple: usda(171688), salmon: usda(175168),
  broccoli: usda(170379), olive: usda(171413), pb: usda(174266), coffee: usda(2710375), avocado: usda(171705),
  pasta: usda(2708357), beef: usda(174032), cheddar: usda(173414), almonds: usda(170567), blueberries: usda(171711),
  spinach: usda(168462), sweetpot: usda(168483), tomato: usda(170457), onion: usda(170000), kidney: usda(174285),
  lentils: usda(172421), butter: usda(173410), strawberries: usda(167762), oj: usda(169098), honey: usda(169640),
  tomsauce: usda(170054), garlic: usda(169230), carrots: usda(170393), cucumber: usda(168409),
};

/* Foods this person added or scanned (mine), and two the group added. */
const FOODS = {
  "f-skyr": { name: "Skyr, vanilla", brand: "Nordic Farms", barcode: "0062000005123", src: "off",
    n: nulls([79, 9.9, 0.2, 9.3, 0, 8.6, 0.1, 50]), portions: [["1 serving (150 g)", 150], ["1 pack", 650]] },
  "f-gran": { name: "Granola, maple almond", brand: "Maple Lane", barcode: "0628915400123", src: "off",
    n: nulls([451, 10, 18, 62, 6, 19, 2.1, 120]), portions: [["1 serving (45 g)", 45]] },
  "f-covr": { name: "Covrigi with sesame", brand: "", barcode: "", src: "user",
    n: nulls([340, 10.5, 5, 63, 3, 2, 0.8, 900]), portions: [["1 serving (60 g)", 60]] },
  "f-bar": { name: "Protein bar, peanut caramel", brand: "Northfield", barcode: "0778894300026", src: "user",
    n: nulls([359, 33, 13, 36, 9, 4, 5, 280]), portions: [["1 serving (55 g)", 55]] },
  "f-shake": { name: "Chocolate protein shake", brand: "Northfield", barcode: "", src: "user",
    n: nulls([55, 8, 1, 3, 0.5, 2, 0.4, 70]), portions: [["1 serving (330 g)", 330]] },
  "f-sour": { name: "Sourdough bread", brand: "Boulangerie du Quartier Saint-Henri", barcode: "", src: "user",
    n: nulls([260, 9, 1.5, 51, 2.5, 1.5, 0.3, 520]), portions: [["1 serving (50 g)", 50]] },
  "f-hum": { name: "Hummus, roasted red pepper", brand: "Mezze Co.", barcode: "0059749876543", src: "off", mine: false,
    n: nulls([250, 7, 20, 12, 5, 1, 2.5, 430]), portions: [["1 serving (30 g)", 30]] },
  "f-tofu": { name: "Firm tofu", brand: "Soyarie", barcode: "", src: "user", mine: false,
    n: nulls([144, 15, 8.7, 2.8, 2.3, 0.7, 1.3, 14]), portions: [["1 serving (85 g)", 85]] },
};
const foods = {};
for (const [id, f] of Object.entries(FOODS))
  foods[id] = Object.assign({ id, mine: true, t: at("2026-10-20", 12) }, f);
const own = id => {
  const f = foods[id], showBrand = f.brand && !f.name.toLowerCase().includes(f.brand.toLowerCase());
  return { ref: "f:" + id, name: f.name + (showBrand ? ` · ${f.brand}` : ""), n: f.n, portions: f.portions };
};

/* An amount of an item: grams, or a count of one of its portions. */
function amt(item, count, unit = "g") {
  if (unit === "g") return { name: item.name, ref: item.ref, n: item.n, g: count, q: count, u: "g" };
  const p = item.portions.find(x => x[0] === unit);
  if (!p) throw new Error(`${item.name} has no portion "${unit}"`);
  return { name: item.name, ref: item.ref, n: item.n, g: r1(p[1] * count), q: count, u: unit };
}

/* Recipes are per 100 g of the finished dish, as recipeInfo() works them out. */
function recipe(id, name, list, cooked, serv) {
  const items = list.map((x, i) => Object.assign({ id: `${id}-${i}` }, x));
  const raw = items.reduce((a, x) => a + x.g, 0), weight = cooked > 0 ? cooked : raw;
  const n = new Array(20).fill(null);
  for (const x of items) for (let i = 0; i < 20; i++) if (x.n[i] != null) n[i] = (n[i] || 0) + x.n[i] * x.g / 100;
  const per100 = n.map(v => v == null ? null : Math.round(v / weight * 100 * 10) / 10);
  const r = { id, name, items, cooked: cooked || null, serv: serv || null, t: at("2026-10-22", 18) };
  const portions = [];
  if (serv > 0) portions.push(["1 serving", Math.round(weight / serv)]);
  portions.push(["whole recipe", Math.round(weight)]);
  return { r, item: { ref: "r:" + id, name, n: per100, portions } };
}
const CHILLI = recipe("r-chilli", "Chilli con carne", [
  amt(U.beef, 500), amt(U.kidney, 2, "1 can drained solids"), amt(U.tomsauce, 2, "1 cup"),
  amt(U.onion, 1, "1 large"), amt(U.garlic, 1, "3 cloves"), amt(U.olive, 1, "1 tablespoon")], 1500, 5);
const OATS = recipe("r-oats", "Overnight oats", [
  amt(U.oats, 80), amt(U.milk, 1, "1 cup"), amt(U.yogurt, 1, "1 container"),
  amt(U.blueberries, 1, "1 cup"), amt(U.honey, 1, "1 tbsp")], null, 2);
const SOUP = recipe("r-soup", "Red lentil soup", [
  amt(U.lentils, 2, "1 cup"), amt(U.carrots, 2, "1 medium"), amt(U.onion, 1, "1 large"),
  amt(U.tomato, 2, "1 Italian tomato"), amt(U.olive, 1, "1 tablespoon"), amt(U.garlic, 1, "3 cloves")], 1200, 4);

const listItems = (id, list) => list.map((x, i) => Object.assign({ id: `${id}-${i}` }, x));
const MEALS = {
  "m-usual": { id: "m-usual", name: "Usual breakfast", t: at("2026-10-25", 9),
    items: listItems("m-usual", [amt(U.oats, 60), amt(U.milk, 1, "1 cup"), amt(U.banana, 1, "1 medium (7\" to 7-7/8\" long)"), amt(U.coffee, 1, "1 medium")]) },
  "m-gym": { id: "m-gym", name: "Post-gym snack", t: at("2026-10-25", 9),
    items: listItems("m-gym", [amt(own("f-skyr"), 1, "1 serving (150 g)"), amt(U.banana, 1, "1 small (6\" to 6-7/8\" long)")]) },
};

const quick = (name, kcal, p, c, f) => ({ name, ref: "q", n: nulls([kcal, p, f, c]), g: 100, q: 1, u: "quick" });
const estimate = (name, g, n) => ({ name, ref: "ai", n: nulls(n), g, q: g, u: "g" });

/* Meal plans for the generated days. */
const BREAKFAST = [
  () => MEALS["m-usual"].items.map(x => Object.assign({}, x, { id: undefined })),
  () => [amt(U.egg, 2, "1 large"), amt(U.toast, 2, "1 slice"), amt(U.butter, 1, "1 tbsp"), amt(U.coffee, 1, "1 medium")],
  () => [amt(U.yogurt, 1, "1 container"), amt(own("f-gran"), 1, "1 serving (45 g)"), amt(U.blueberries, 1, "1 cup")],
  () => [amt(OATS.item, 1, "1 serving"), amt(U.coffee, 1, "1 medium")],
];
const LUNCH = [
  () => [amt(CHILLI.item, 1, "1 serving"), amt(own("f-sour"), 1, "1 serving (50 g)")],
  () => [amt(U.chicken, 150), amt(U.rice, 1, "1 cup"), amt(U.broccoli, 1, "1 stalk")],
  () => [amt(U.salmon, 1, "1/2 fillet"), amt(U.sweetpot, 1, "1 medium (2\" dia, 5\" long, raw)"), amt(U.spinach, 1, "1 cup")],
  () => [amt(SOUP.item, 1, "1 serving"), amt(own("f-covr"), 1, "1 serving (60 g)")],
];
const DINNER = [
  () => [amt(U.pasta, 2, "1 cup, cooked"), amt(U.tomsauce, 1, "1 cup"), amt(U.cheddar, 1, "1 slice (1 oz)")],
  () => [amt(U.beef, 1.5, "1 patty (yield from 1/4 lb raw meat)"), amt(U.sweetpot, 1, "1 large"), amt(U.broccoli, 2, "1 spear (about 5\" long)")],
  () => [amt(U.chicken, 180), amt(U.rice, 1.5, "1 cup"), amt(U.avocado, 1, "1 NLEA Serving")],
  () => [amt(CHILLI.item, 1, "1 serving"), amt(U.rice, 1, "1 cup")],
  () => [amt(own("f-tofu"), 2, "1 serving (85 g)"), amt(U.rice, 1, "1 cup"), amt(U.broccoli, 1, "1 stalk"), amt(U.olive, 1, "1 tablespoon")],
];
const SNACKS = [
  () => [amt(U.apple, 1, "1 medium (3\" dia)"), amt(U.pb, 1, "2 tbsp")],
  () => [amt(own("f-bar"), 1, "1 serving (55 g)")],
  () => [amt(U.almonds, 30)],
  () => MEALS["m-gym"].items.map(x => Object.assign({}, x, { id: undefined })),
  () => [amt(own("f-shake"), 1, "1 serving (330 g)")],
  () => [amt(own("f-hum"), 2, "1 serving (30 g)"), amt(U.carrots, 2, "1 medium")],
];
const SIDES = [
  () => [amt(own("f-sour"), 2, "1 serving (50 g)")],
  () => [amt(U.cheddar, 1, "1 slice (1 oz)"), amt(U.olive, 1, "1 tablespoon")],
  () => [amt(U.avocado, 2, "1 NLEA Serving")],
  () => [amt(U.strawberries, 8, "1 large (1-3/8\" dia)"), amt(U.yogurt, 1, "1 container")],
  () => [],
];
const FRUIT = [() => [amt(U.apple, 1, "1 medium (3\" dia)")], () => [amt(U.banana, 1, "1 large (8\" to 8-7/8\" long)")], () => []];
function snacks() {
  const i = Math.floor(rnd() * SNACKS.length), j = (i + 1 + Math.floor(rnd() * (SNACKS.length - 1))) % SNACKS.length;
  return rnd() < .45 ? SNACKS[i]().concat(SNACKS[j]()) : SNACKS[i]();
}

/* Yesterday is over the target, today is part-way through (no dinner yet). */
const FIXED = {
  "2026-12-09": {
    b: [amt(U.egg, 2, "1 large"), amt(U.toast, 2, "1 slice"), amt(U.butter, 1, "1 tbsp"), amt(U.oj, 1, "1 cup")],
    l: [amt(U.chicken, 150), amt(U.rice, 1, "1 cup"), amt(U.broccoli, 1, "1 stalk"), amt(U.olive, 1, "1 tablespoon")],
    d: [estimate("Pad thai with shrimp", 400, [165, 7.5, 6.2, 20, 1.5, 4, 1, 380]), amt(own("f-covr"), 1, "1 serving (60 g)")],
    s: [amt(own("f-bar"), 1, "1 serving (55 g)"), amt(U.almonds, 30), amt(U.cheddar, 1, "1 slice (1 oz)")],
  },
  "2026-12-10": {
    b: MEALS["m-usual"].items.map(x => Object.assign({}, x, { id: undefined })),
    l: [amt(CHILLI.item, 1, "1 serving"), amt(own("f-sour"), 1, "1 serving (50 g)"), amt(U.cucumber, 1, "1/2 cup slices")],
    d: [],
    s: [amt(own("f-skyr"), 1, "1 serving (150 g)"), quick("Office birthday cake", 380, 4.5, 48, 18)],
  },
};
/* Two big nights out, so the calorie chart has bars over the target. */
const EXTRA = {
  "2026-11-20": { d: [estimate("Poutine, regular", 450, [230, 6, 12, 25, 2, 1, 4, 520])] },
  "2026-11-27": { s: [quick("Wine and cheese night", 650, 18, 12, 40)] },
};
/* Weekends off and a few other gaps: few enough logged days that "Measured burn" is not available yet,
   so its menu item shows disabled. 2026-12-07 is the empty day the `diary-empty` state shows. */
const SKIP = new Set(["2026-10-31", "2026-11-01", "2026-11-08", "2026-11-14", "2026-11-15", "2026-11-18", "2026-11-21",
  "2026-11-22", "2026-11-28", "2026-11-29", "2026-12-05", "2026-12-06", "2026-12-07"]);
const HOUR = { b: [8, 5], l: [12, 30], d: [19, 0], s: [10, 30] };

const days = {};
for (let k = "2026-10-27"; k <= TODAY; k = shift(k, 1)) {
  if (SKIP.has(k)) continue;
  const plan = FIXED[k] || { b: pick(BREAKFAST)(), l: pick(LUNCH)().concat(pick(FRUIT)()),
    d: pick(DINNER)().concat(pick(SIDES)()), s: snacks() };
  for (const m in EXTRA[k] || {}) plan[m] = plan[m].concat(EXTRA[k][m]);
  const e = {};
  for (const m of ["b", "l", "d", "s"]) plan[m].forEach((x, i) => {
    const id = `e${k.replace(/-/g, "")}${m}${i}`, c = at(k, HOUR[m][0], HOUR[m][1] + i);
    e[id] = Object.assign({}, x, { id, m, c, t: c });
  });
  days[k] = { e, w: null };
}
/* Weigh-ins every three or four days from late August, drifting down to 82.4 kg today. */
for (let k = "2026-08-20"; k <= TODAY; k = shift(k, rnd() < .5 ? 3 : 4)) {
  if (k === "2026-12-07") continue;
  const kg = r1(86.9 - 0.038 * (Date.parse(k) - Date.parse("2026-08-20")) / 864e5 + (rnd() - .5) * .7);
  (days[k] = days[k] || { e: {}, w: null }).w = { kg, t: at(k, 7, 30) };
}
days[TODAY].w = { kg: 82.4, t: at(TODAY, 7, 30) };

const STATE = {
  v: 1, key: null,
  meta: {
    profile: { sex: "m", by: 1994, bd: "1994-03-18", cm: 180, kg: 84.5, act: 1.55, t: at("2026-08-20", 9) },
    goal: { type: "lose", pace: "slow", t: at("2026-08-20", 9) },
    custom: { kcal: null, protein: 170, t: at("2026-09-02", 9) },
    burn: { mode: "formula", t: 0 },
    recipes: { [CHILLI.r.id]: CHILLI.r, [OATS.r.id]: OATS.r, [SOUP.r.id]: SOUP.r },
    meals: MEALS,
    theme: "auto",
    /* 51 days ago: the Me tab wears its "backup due" dot. */
    backedUp: "2026-10-20",
  },
  days, foods,
  sync: { at: null, dd: {}, dm: 0, df: {} },
};

/* ---------- helpers for the states ---------- */
const sheets = (page, n) => page.waitForFunction(n => document.querySelectorAll("#ui .sheet-ov.in").length === n, n);
const overlay = (page, cls) => page.waitForSelector(`#ui .${cls}.in`);
const topSheet = page => page.locator("#ui .sheet-ov.in").last();
const tab = (page, t) => page.click(`.tabbar [data-tab="${t}"]`);
/* The food database, loaded before anything whose content depends on it (search, the amount sheet). */
const usdaReady = page => page.evaluate(() => loadUSDA().then(() => true));
/* Click a control on the page, centring it first if the bars would cover it, so the scroll is the same
   every run rather than whatever Playwright's own scrolling settles on. */
async function press(page, loc) {
  await loc.evaluate(n => {
    const r = n.getBoundingClientRect();
    if (r.top < 64 || r.bottom > innerHeight - 74) n.scrollIntoView({ block: "center" });
  });
  await loc.click();
}
/* syncNav() is the scroll handler; called here so the bar's state does not wait on the scroll event. */
const scrollBottom = page => page.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); syncNav(); });
/* Leave no hover behind: the pointer stays wherever the last click put it. */
const park = page => page.mouse.move(1, 1);
/* A field the app focuses on a timer (and selects on another): wait for it rather than for a time. */
const focused = (page, sel) => page.waitForFunction(sel => {
  const i = document.activeElement;
  return !!i && i.matches(sel) && (i.tagName !== "INPUT" || !i.value || (i.selectionStart === 0 && i.selectionEnd === i.value.length));
}, sel);
const mealChip = (page, i) => page.locator("#meals .shdr button.x").nth(i);
const mealCard = (page, i) => page.locator("#meals > .card").nth(i);

/* Add food from the dock's search (the meal the time of day suggests, Dinner at 15:00). The picker
   focuses its search a moment after opening; waiting for that keeps the focus from landing later, on top
   of whatever opens next. */
async function openPicker(page) {
  await page.click("#dkSearch");
  await sheets(page, 1);
  await focused(page, "#ui .sheet-ov.in .search input");
}
/* Add food → search "egg" → the first hit's amount sheet, its field focused and selected. */
async function openAmountFromSearch(page) {
  await openPicker(page);
  await usdaReady(page);
  await topSheet(page).locator(".search input").fill("egg");
  await page.waitForFunction(() => /Egg/.test((document.querySelector("#ui .sheet-ov.in .sheet-body .card .fn") || {}).textContent || ""));
  await topSheet(page).locator(".sheet-body .card .fr").first().click();
  await sheets(page, 2);
  await focused(page, "#ui .sheet-ov.in .amt input");
}
async function swipeLeft(page, loc) {
  const b = await loc.boundingBox();
  const y = b.y + b.height / 2, x = b.x + b.width * .7;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x - i * 20, y);
  await page.mouse.up();
}

/* ---- Voice and cooking ----
   The AI function, answered here as it would shape its replies: status says Gemini is on and can hear,
   and each task gets a fixed reply. A sync key is set in memory (the AI needs one) with sync itself
   switched off, so nothing else goes out. */
const per100 = (kcal, protein, carbs, fat) => ({ kcal, protein, carbs, fat, fiber: 0, sugar: 0, satfat: 0, sodium: 0 });
const LOG_REPLY = { heard: "a banana and 250 ml of milk", meal: "s", note: "", items: [
  { name: "Banana", search: "bananas raw", amount: "1", qty: 1, unit: "piece", density: 0, liquid: false, grams: 118, count: 1,
    per100: per100(89, 1.1, 22.8, 0.3), confidence: "high" },
  { name: "Milk", search: "milk whole", amount: "250 ml", qty: 250, unit: "ml", density: 1.03, liquid: true, grams: 257.5, count: 0,
    per100: per100(61, 3.2, 4.8, 3.3), confidence: "high" }] };
const COOK_REPLY = { heard: "2 tablespoons of olive oil and a teaspoon of garam masala", dish: "", note: "", items: [
  { name: "Olive oil", search: "oil olive", amount: "2 tbsp", qty: 2, unit: "tbsp", density: 0.92, liquid: true, grams: 27.6, count: 0,
    per100: per100(884, 0, 0, 100), confidence: "high" },
  { name: "Garam masala", search: "garam masala spice", amount: "1 tsp", qty: 1, unit: "tsp", density: 0.4, liquid: false, grams: 2, count: 0,
    per100: per100(379, 15, 45, 15), confidence: "medium" }] };
async function aiOn(page, replies) {
  await page.route(/\/functions\/v1\/cal-ai/, route => {
    let b = {};
    try { b = JSON.parse(route.request().postData() || "{}"); } catch (e) { /* not JSON */ }
    const r = b.task === "status" ? { configured: true, provider: "gemini", hears: true, used: 3, limit: 60 }
      : Object.assign({}, replies[b.task] || {}, { provider: "gemini", used: 4, limit: 60 });
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(r) });
  });
  await page.evaluate(() => { S.key = "a".repeat(40); syncNow = async () => {}; schedule = () => {}; });
}
/* No microphone in a headless browser. Listening is a mic that never answers; a finished take is the
   app's own take function standing in, ending at once with a recording. */
const silentMic = page => page.evaluate(() => {
  /* Playwright's WebKit on Windows has no Web Audio at all (iPhone Safari has): a stand-in is enough
     for a take that is waiting on its mic. */
  if (!window.AudioContext) window.AudioContext = class { constructor() { this.sampleRate = 48000; } resume() { return Promise.resolve(); } close() {} };
  const md = navigator.mediaDevices || {};
  md.getUserMedia = () => new Promise(() => {});
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: md });
});
const fakeTake = page => page.evaluate(() => {
  startTake = ({ onEnd }) => { setTimeout(() => onEnd({ wav: "UklGRiQAAABXQVZF", ms: 1800 }), 30); return { stop() {}, cancel() {} }; };
});
/* A dish on the go: butter chicken, six ingredients in, the cream weighed. */
async function seedDish(page) {
  await usdaReady(page);
  await page.evaluate(() => {
    const row = (id, name, q, unit, extra = {}) => {
      const it = usdaItem(USDA_BY_ID.get(id)), g = unit === "g" ? q : q * it.portions.find(p => p[0] === unit)[1];
      return Object.assign({ id: uid(), name, ref: it.ref, n: it.n, g: Math.round(g * 10) / 10, q, u: unit }, extra);
    };
    S.cook = { id: "dish", name: "Butter chicken", started: Date.now() - 25 * 60000, t: Date.now(), items: [
      row(173627, "Chicken thighs", 700, "g"), row(173410, "Butter", 30, "g"), row(170000, "Onion", 1, "1 large"),
      row(169230, "Garlic", 1, "3 cloves"), row(170501, "Crushed tomatoes", 400, "g"), row(170859, "Heavy cream", 200, "g", { d: 1, lq: 1 }) ] };
    saveLocal(); cookChanged();
  });
}

/* Every state ends with its web fonts in, whatever the machine's load. */
const settled = states => states.map(s => Object.assign({}, s, { run: async (page, ctx) => {
  if (s.run) await s.run(page, ctx);
  await page.evaluate(() => document.fonts.ready.then(() => true));
} }));

/* ---------- the scenario ---------- */
module.exports = {
  root: ROOT,
  time: "2026-12-10T15:00:00-05:00",
  init: arg => {
    try {
      if (/[?&]fresh\b/.test(location.search)) { localStorage.clear(); return; }
      localStorage.setItem(arg.key, arg.json);
    } catch (e) { return; }
    /* By DOMContentLoaded the page's own script has run and put up the gate (no key). hideGate() is
       what joining calls once there is a profile. */
    document.addEventListener("DOMContentLoaded", () => {
      if (document.body.classList.contains("gated") && typeof window.hideGate === "function") window.hideGate();
    });
  },
  initArg: { key: "calories-v1", json: JSON.stringify(STATE) },
  routes: [
    /* Open Food Facts: no state scans, so this is only a backstop. An unknown barcode is a 404. */
    { match: /openfoodfacts\.org/, reply: () => ({ status: 404, contentType: "application/json", body: "{}" }) },
    /* Supabase (sync and the AI function): with no key nothing calls it; anything that does is refused. */
    { match: /supabase\.co/, reply: () => ({ status: 503, contentType: "application/json", body: '{"message":"not in screenshots"}' }) },
  ],
  states: settled([
    /* First run, nothing stored: the invite-code screen. */
    { name: "gate", run: async page => {
      const u = new URL(page.url()); u.search = "?fresh"; u.hash = "";
      await page.goto(u.href, { waitUntil: "load" });
      await page.waitForSelector("body.gated #inviteIn");
      await park(page);
    } },

    /* ---- Diary ---- */
    { name: "diary", run: park },
    { name: "diary-bottom", run: async page => { await scrollBottom(page); await park(page); } },
    { name: "diary-over", run: async page => { await page.click("#prevDay"); await park(page); } },
    { name: "diary-empty", run: async page => {
      for (let i = 0; i < 3; i++) await page.click("#prevDay");
      await park(page);
    } },
    { name: "swipe-delete", run: async page => {
      await swipeLeft(page, mealCard(page, 0).locator(".sw").first());
      await page.waitForSelector("#meals .sw.reveal");
      await park(page);
    } },
    { name: "meal-menu", run: async page => {
      await mealChip(page, 0).click();
      await overlay(page, "menu-ov");
      await park(page);
    } },
    /* The toast hides itself after 1150 ms. The menu item is clicked and the app's hide timer cleared
       in the same task, so the toast is still up however slowly the screenshot comes. */
    { name: "toast", run: async page => {
      await mealChip(page, 0).click();
      await overlay(page, "menu-ov");
      await page.evaluate(() => {
        [...document.querySelectorAll("#ui .mi")].find(b => /Copy yesterday/.test(b.textContent)).click();
        clearTimeout(hudTimer);
      });
      await page.waitForSelector(".hud.in");
      await park(page);
    } },
    { name: "picker", run: async page => {
      await openPicker(page);
      await park(page);
    } },
    { name: "picker-search", run: async page => {
      await openPicker(page);
      await usdaReady(page);
      await topSheet(page).locator(".search input").fill("egg");
      await page.waitForFunction(() => /Egg/.test((document.querySelector("#ui .sheet-ov.in .sheet-body .card .fn") || {}).textContent || ""));
      await park(page);
    } },
    /* A new amount focuses and selects its field on timers of its own. */
    { name: "amount", run: async page => {
      await openAmountFromSearch(page);
      await park(page);
    } },
    { name: "unit-menu", run: async page => {
      await openAmountFromSearch(page);
      await topSheet(page).locator(".unitbtn").click();
      await overlay(page, "menu-ov");
      await park(page);
    } },
    { name: "edit-entry", run: async page => {
      await usdaReady(page);
      await mealCard(page, 0).locator(".fr").first().click();
      await sheets(page, 1);
      await park(page);
    } },
    { name: "delete-alert", run: async page => {
      await usdaReady(page);
      await mealCard(page, 0).locator(".fr").first().click();
      await sheets(page, 1);
      await topSheet(page).locator(".sheet-foot .btn-text.danger").click();
      await overlay(page, "alert-ov");
      await park(page);
    } },
    { name: "quick-add", run: async page => {
      await press(page, page.locator("#meals .fr", { hasText: "Office birthday cake" }));
      await sheets(page, 1);
      await park(page);
    } },
    { name: "weight", run: async page => {
      await press(page, page.locator("#weightRow"));
      await sheets(page, 1);
      await park(page);
    } },
    { name: "nutrition", run: async page => {
      await press(page, page.locator("#summary .sum2"));
      await sheets(page, 1);
      await park(page);
    } },
    { name: "date-picker", run: async page => {
      await page.click("#dateBtn");
      await sheets(page, 1);
      await park(page);
    } },
    { name: "date-wheels", run: async page => {
      await page.click("#dateBtn");
      await sheets(page, 1);
      await topSheet(page).locator(".cal-title").click();
      await page.waitForSelector("#ui .cal.picking .wheel i.on");
      await page.waitForTimeout(300);
      await park(page);
    } },
    /* ---- Voice ---- */
    { name: "voice-listening", run: async page => {
      await aiOn(page, {});
      await silentMic(page);
      await page.click("#dkMic");
      await sheets(page, 1);
      await page.evaluate(() => document.querySelector("#ui .vwrap").style.setProperty("--lvl", ".55"));
      await park(page);
    } },
    { name: "voice-result", run: async page => {
      await aiOn(page, { log: LOG_REPLY });
      await usdaReady(page);
      await fakeTake(page);
      await page.click("#dkMic");
      await sheets(page, 1);
      await page.waitForSelector("#ui .vres:not(.hidden) .vlist .fr");
      await park(page);
    } },
    /* What the mic says while the server has no AI key. */
    { name: "voice-off", run: async page => {
      await page.route(/\/functions\/v1\/cal-ai/, route => route.fulfill({ status: 503, contentType: "application/json",
        body: JSON.stringify({ error: "not_configured", message: "This server doesn't have an AI key yet, so AI is off." }) }));
      await page.evaluate(() => { S.key = "a".repeat(40); syncNow = async () => {}; schedule = () => {}; });
      await silentMic(page);
      await page.click("#dkMic");
      await sheets(page, 1);
      await page.waitForFunction(() => /switched on/.test(document.querySelector("#ui .vst").textContent));
      await park(page);
    } },
    { name: "voice-type", run: async page => {
      await aiOn(page, {});
      await silentMic(page);
      await page.click("#dkMic");
      await sheets(page, 1);
      await topSheet(page).locator('[data-a="type"]').click();
      await topSheet(page).locator("textarea").fill("a bowl of chilli and a slice of sourdough");
      await park(page);
    } },

    /* ---- Cooking ---- */
    { name: "cook-dock", run: async page => { await seedDish(page); await park(page); } },
    { name: "dish-new", run: async page => {
      await page.click("#dkCook");
      await sheets(page, 1);
      await park(page);
    } },
    { name: "dish", run: async page => {
      await seedDish(page);
      await page.click("#dcOpen");
      await sheets(page, 1);
      await park(page);
    } },
    { name: "cook-voice", run: async page => {
      await seedDish(page);
      await aiOn(page, { cook: COOK_REPLY });
      await fakeTake(page);
      await page.click("#dcMic");
      await sheets(page, 1);
      await page.waitForSelector("#ui .vres:not(.hidden) .vlist .fr");
      await park(page);
    } },
    { name: "finish", run: async page => {
      await seedDish(page);
      await page.click("#dcOpen");
      await sheets(page, 1);
      await topSheet(page).locator(".sheet-foot .btn.r").click();
      await sheets(page, 2);
      await topSheet(page).locator('.seg [data-v="serv"]').click();
      await park(page);
    } },
    { name: "scan", run: async page => {
      await page.click("#dkScan");
      await sheets(page, 1);
      await page.waitForFunction(() => !/Starting/.test((document.querySelector("#ui .cam .msg") || {}).textContent || "Starting"));
      await park(page);
    } },
    /* Its Check sheet would need the AI's reply, so the rows are made here with the app's own
       functions and handed to openReview(): one of each source tag, the estimate in AI indigo. */
    { name: "ai-check", run: async page => {
      await page.evaluate(async () => {
        await loadUSDA();
        const u = id => usdaItem(USDA_BY_ID.get(id));
        const rows = [
          rowFromAI(u(171287), { grams: 100, count: 2, said: "2 large", search: "egg" }),
          rowFromAI(foodItem(S.foods["f-sour"]), { grams: 50, count: 1, said: "a slice", search: "Sourdough bread" }),
          rowFromAI(u(173410), { grams: 7, count: 0, said: "a little butter", search: "butter" }),
          rowFromAI(recipeItem(S.meta.recipes["r-oats"]), { grams: 330, count: 1, said: "a bowl", search: "Overnight oats" }),
          estimateRow({ name: "Flat white", search: "flat white", said: "a flat white", grams: 240, kcal: 46 },
            { protein: 3, fat: 2.4, carbs: 4.6 }),
        ];
        openReview({ rows, meal: "b", note: "The butter is taken as a thin spread." });
      });
      await sheets(page, 1);
      await park(page);
    } },

    /* ---- Foods ---- */
    { name: "foods", run: async page => { await tab(page, "foods"); await park(page); } },
    { name: "foods-recipes", run: async page => {
      await tab(page, "foods");
      await page.click('#libSeg [data-v="recipes"]');
      await park(page);
    } },
    { name: "foods-search", run: async page => {
      await tab(page, "foods");
      await page.fill("#libSearch", "pro");
      await page.waitForSelector("#libClear:not(.hidden)");
      await park(page);
    } },
    { name: "foods-search-empty", run: async page => {
      await tab(page, "foods");
      await page.fill("#libSearch", "xyz");
      await page.waitForSelector("#libList .empty");
      await park(page);
    } },
    /* Press and hold (here the right-click it shares a handler with): the context menu, page dimmed. */
    { name: "foods-row-menu", run: async page => {
      await tab(page, "foods");
      await page.locator("#libList .fr").first().click({ button: "right" });
      await overlay(page, "menu-ov");
      await park(page);
    } },
    { name: "food-editor", run: async page => {
      await tab(page, "foods");
      await page.locator("#libList .fr").first().click();
      await sheets(page, 1);
      await park(page);
    } },
    { name: "recipe-editor", run: async page => {
      await tab(page, "foods");
      await page.click('#libSeg [data-v="recipes"]');
      await page.locator("#libList .fr", { hasText: "Chilli con carne" }).click();
      await sheets(page, 1);
      await park(page);
    } },

    /* ---- Progress ---- */
    { name: "progress", run: async page => { await tab(page, "progress"); await park(page); } },
    { name: "progress-bottom", run: async page => { await tab(page, "progress"); await scrollBottom(page); await park(page); } },
    { name: "progress-1y", run: async page => {
      await tab(page, "progress");
      await page.click('#rangeSeg [data-r="365"]');
      await park(page);
    } },

    /* ---- Me ---- */
    { name: "me", run: async page => { await tab(page, "me"); await park(page); } },
    { name: "me-bottom", run: async page => { await tab(page, "me"); await scrollBottom(page); await park(page); } },
    { name: "profile", run: async page => {
      await tab(page, "me");
      await page.click("#editProfile");
      await sheets(page, 1);
      await park(page);
    } },
    { name: "profile-birthday", run: async page => {
      await tab(page, "me");
      await page.click("#editProfile");
      await sheets(page, 1);
      await topSheet(page).locator("[data-bd]").click();
      await page.waitForSelector('#ui [data-bd][aria-expanded="true"]');
      await page.waitForTimeout(300);
      await park(page);
    } },
    { name: "targets", run: async page => {
      await tab(page, "me");
      await page.click("#editTargets");
      await sheets(page, 1);
      await park(page);
    } },
    /* Measured burn is not available yet with this diary: a disabled item with its reason. */
    { name: "burn-menu", run: async page => {
      await tab(page, "me");
      await press(page, page.locator("#burnRow"));
      await overlay(page, "menu-ov");
      await park(page);
    } },
    { name: "data-sheet", run: async page => {
      await tab(page, "me");
      await press(page, page.locator("#dataRow"));
      await sheets(page, 1);
      await park(page);
    } },

    /* ---- Desktop only: pointer and keyboard ---- */
    { name: "hover-row", only: ["desktop"], run: async page => {
      await page.hover("#meals .fr >> nth=1");
    } },
    { name: "hover-button", only: ["desktop"], run: async page => {
      await tab(page, "foods");
      await page.hover("#libNew");
    } },
    { name: "focus-ring", only: ["desktop"], run: async page => {
      await park(page);
      for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
    } },
  ]),
};
