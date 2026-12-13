import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("../screenshots", { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    [
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    ].find(existsSync),
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  const at = (s) => p.locator(s).first(),
    click = (s) => at(s).click(),
    wait = (s) => at(s).waitFor(),
    shot = async (name) => {
      await p.waitForTimeout(350);
      await p.screenshot({
        path: "../screenshots/" + name + ".png",
        fullPage: true,
      });
      console.log(name);
    };
  p.setDefaultTimeout(90000);
  await p.goto(process.env.SITE_URL || "http://127.0.0.1:8766");
  await wait(".event");
  await shot("overview");
  assert.match(await at(".strip").innerText(), /15,235,488/);
  await click(".event");
  await wait("tbody");
  await wait(".region canvas");
  await shot("region");
  const chart=at(".region canvas");
  const pos=await chart.evaluate(el=>{
    const ctx=el.getContext('2d');
    const row=ctx.getImageData(0,el.height-50,el.width,1).data;
    for(let x=0;x<el.width;x++){
      if(row[x*4]===198 && row[x*4+1]===218) return {x:x+2,y:el.height-50};
    }
  });
  assert(pos);
  await chart.click({position:pos});
  await p.waitForFunction(()=>document.querySelector('[aria-label="From"]')?.value==="1");
  await click(".intro button");
  await wait(".summary .primary");
  await click(".summary .primary");
  await wait("textarea");
  await at("textarea").fill("check");
  await p.reload();
  await wait("textarea");
  assert.equal(await at("textarea").inputValue(), "check");
  await click(".list button");
  await wait(".record");
  await shot("case");
  await click("nav button");
  await click(".switch button:nth-child(2)");
  await wait(".event");
  assert.match(await at(".event").innerText(), /37.17/);
  assert.match(await at(".strip").innerText(), /13,035/);
  assert.match(await at(".rank").innerText(), /91.17/);
  await click(".map g");
  await wait(".region");
  await click(".intro button");
  await wait(".event");
  await click("nav button:nth-child(4)");
  await wait("tbody");
  await shot("audit");
  await click("button.rule:nth-of-type(5)");
  await wait("tbody");
  assert.match(await at(".trips h2").innerText(), /19/);
  await click("th button");
  await wait("tbody");
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    click(".tools .primary"),
  ]);
  assert.equal(
    readFileSync(await file.path(), "utf8")
      .trim()
      .split("\n").length,
    20,
  );
  await p.setViewportSize({ width: 1920, height: 1080 });
  await click("nav button");
  await click(".switch button");
  await wait(".event");
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await click(".heat button:not([disabled])");
  await wait(".region");
  await click(".intro button");
  await wait(".event");
  await at('[aria-label="Pickup zone"]').selectOption("103");
  await wait(".empty button");
  await click(".empty button");
  await wait(".event");
  await click(".strip button");
  await wait("tbody");
  await click(".pager button:last-child");
  await wait("tbody");
  assert.match(await at(".pager").innerText(), /2 \/ /);
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  await browser.close();
}
