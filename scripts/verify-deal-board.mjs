import assert from 'node:assert/strict';

export async function verifyDealBoard(page, origin) {
  await page.goto(origin + '/deals');
  await page.waitForSelector('deal-board:defined');
  const panel = page.locator('deal-board');
  assert.equal(await panel.locator('.tab').count(), 6);
  assert.equal(await panel.locator('thead th').nth(3).textContent(), '限制');
  assert.ok(await page.locator('footer.footer a[href="/about"]').isVisible());
  assert.equal(await page.evaluate(() => new Set(['.masthead','.deals-page','.layout','.footer']
    .map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)).size), 1);
  await panel.locator('.under [data-guide]').click();
  assert.match(await panel.locator('dialog').innerText(), /每天核验一次[\s\S]*Brevo[\s\S]*垃圾邮件/);
  await page.keyboard.press('Escape');
  await panel.locator('input[type=search]').fill('Brevo');
  assert.match(await panel.innerText(), /垃圾邮件/);
  await panel.locator('input[type=search]').fill('');
  const rows = panel.locator('tbody:not([hidden])');
  if (await rows.count()) {
    await rows.first().locator('.more').click();
    assert.ok(await rows.first().locator('.detail a').first().isVisible());
    await rows.first().locator('.save').click();
    await panel.locator('#tab-saved').click();
    assert.equal(await rows.count(), 1);
    await rows.first().locator('.save').click();
    assert.equal(await rows.count(), 0);
    await panel.locator('.empty button').click();
    // Exercise the private marks without submitting anything to the site.
    await panel.evaluate(board=>{
      board.remove();
      board.dataset.initial='api';
      board.querySelector('[data-candidates]').textContent=JSON.stringify([{
        id:'111111111111111111111111',group:'api',name:'Pending sample',domain:'example.org',
        quota:'额度待查',use:'开发测试',cycle:'周期待查',check:'待查',summary:'仅供核对',
        source:'index',url:'https://github.com/ripienaar/free-for-dev/blob/master/README.md',
        seen:new Date().toISOString(),until:Date.now()+3600000,
      }]);
      document.querySelector('.deals-page main').prepend(board);
    });
    await panel.locator('[data-status]').selectOption('pending');
    assert.equal(await rows.count(),1);
    await rows.first().locator('.more').click();
    await rows.first().locator('[data-mark=yes]').click();
    await panel.locator('[data-status]').selectOption('yes');
    assert.equal(await rows.count(),1);
    assert.ok(await panel.locator('[data-export]').isVisible());
    await panel.locator('[data-status]').selectOption('verified');
    assert.equal(await panel.locator('tbody[data-pending]:visible').count(),0);
    await panel.locator('[data-status]').selectOption('');
    // Replicate one row in this isolated DOM only. Never ship fixture data to a public snapshot.
    await panel.evaluate(board => {
      const source = board.querySelector('tbody:not([hidden])');
      board.querySelector('[data-candidates]').textContent='[]';
      const table = board.querySelector('table');
      board.remove();
      table.querySelectorAll('tbody').forEach(b=>b.remove());
      board.dataset.initial = 'api';
      for (let i=0; i<21; i++) {
        const clone = source.cloneNode(true);
        clone.dataset.group = 'api';
        clone.dataset.key = 'test-' + i;
        clone.dataset.until = String(Date.now()+3600000);
        clone.rows[0].id = 'test-' + i;
        clone.rows[1].id = 'test-detail-' + i;
        table.append(clone);
      }
      document.querySelector('.deals-page main').prepend(board);
    });
    // Removed listings stay in the browser's personal export.
    assert.equal(await panel.locator('[data-export]').textContent(),'导出我的核验记录 (1)');
    const exporting = page.waitForEvent('download');
    await panel.locator('[data-export]').click();
    const download=await exporting;
    assert.match(download.suggestedFilename(),/^福利核验-.*\.csv$/);
    const chunks=[];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    assert.match(Buffer.concat(chunks).toString('utf8'),/Pending sample.*可用/);
    await download.delete();
    for (const [width,height] of [[1280,720],[1024,768],[1440,900]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>window.scrollTo(0,0));
      assert.equal(await rows.count(),20);
      const bottom = await rows.last().evaluate(el=>el.getBoundingClientRect().bottom);
      assert.ok(bottom<=height, 'row 20 ends at '+bottom+' on '+width+'x'+height);
    }
    await panel.locator('[data-turn="1"]').click();
    assert.equal(await rows.count(),1);
    await panel.locator('[data-turn="-1"]').click();
    await rows.first().locator('.more').click();
  }
  for (const width of [320,390,768]) {
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'horizontal overflow at '+width);
  }
  console.log('Deal board passed: tabs, footer, paper, limitations, verification guide and responsive layout');
}
