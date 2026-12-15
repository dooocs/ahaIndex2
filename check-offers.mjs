import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:'chrome',headless:true});
for(const width of [390,1280]){
 const page=await browser.newPage({viewport:{width,height:920}});
 await page.goto('http://127.0.0.1:4328/deals',{waitUntil:'domcontentloaded'});
 const visible=page.locator('article[data-offer]:visible');
 await page.screenshot({path:'deal-'+width+'.png',fullPage:true});
 console.log(width, await visible.locator('h2').allTextContents());
 assert.equal(await visible.count(),5);
 assert.equal(await visible.locator('tbody tr').count(),9);
 assert.equal(await visible.locator('details').count(),5);
 await visible.first().locator('summary').click({timeout:5000});
 assert(await visible.first().locator('ol').isVisible());
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await page.locator('[data-offer]').first().evaluate(el=>{el.dataset.until='0';document.dispatchEvent(new Event('visibilitychange'))});
 assert.equal(await visible.count(),4);
 assert((await page.locator('[data-count]').textContent()).includes("4 项"));
}
await browser.close();
