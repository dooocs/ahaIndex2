import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const root="https://www.amazingindex.com";
const expected=JSON.parse(fs.readFileSync("check-offers.json","utf8")).offers;
const titles=expected.map(x=>x.title);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for (const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:920}});
  page.setDefaultTimeout(6000);
  const visible=page.locator("article[data-offer]:visible");
  for (let i=0;i<14;i++){
   let response;
   try{response=await page.goto(root+"/deals",{waitUntil:"domcontentloaded",timeout:18000})}catch{}
   console.log("public",width,response?.status(),await visible.count());
   if(response?.ok()&&await visible.count()===titles.length)break;
   await page.waitForTimeout(15000);
  }
  assert.deepEqual(await visible.locator("h2").allTextContents(),titles);
  assert.deepEqual((await visible.locator(".rating").allTextContents()).map(t=>Number(t.match(/\d+/)[0])),expected.map(o=>o.research.score));
  assert.equal(await visible.locator("tbody tr").count(),9);
  assert.equal(await visible.locator("details").count(),5);
  assert.equal(await visible.locator(".links a").count(),10);
  for(let i=0;i<titles.length;i++){
   const item=visible.nth(i);
   await item.locator("summary").click();
   assert(await item.locator("ol").isVisible());
   assert.equal(await item.locator("ol li").count(),expected[i].research.steps.length);
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log("Verified published titles, scores, links and guides",width,titles);
  await visible.first().evaluate(el=>{el.dataset.until="0";document.dispatchEvent(new Event("visibilitychange"))});
  assert.equal(await visible.count(),4);
  assert((await page.locator("[data-count]").textContent()).includes("4 项"));
  await page.goto(root+"/",{waitUntil:"domcontentloaded",timeout:20000});
  let names=await page.locator("[data-public-perk]:visible span").allTextContents();
  console.log("Homepage",width,names);
  assert.deepEqual(names,titles.slice(0,3));
  assert.equal(await page.locator("[data-public-perk]:visible").first().getAttribute("href"),"/deals#offer-1");
  await page.close();
 }
}finally{await browser.close()}
