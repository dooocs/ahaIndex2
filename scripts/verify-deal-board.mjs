import assert from 'node:assert/strict';

export async function verifyDealBoard(page, origin) {
  await page.goto(origin + '/deals');
  await page.waitForSelector('deal-board:defined');
  const panel = page.locator('deal-board');
  assert.equal(await panel.locator('.tab').count(), 6);
  assert.deepEqual(
    await panel.locator('.tab').evaluateAll(nodes => nodes.map(n => n.dataset.tab)),
    ['ai', 'data', 'compute', 'storage', 'reach', 'ops']
  );
  assert.equal(await panel.locator('#tab-saved').count(), 0);
  assert.equal(await panel.locator('button.save').count(), 0);
  assert.equal(await panel.locator('button[data-market]').count(), 2);
  assert.equal(await panel.locator('button[data-market="cn"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.locator('button[data-market="overseas"]').getAttribute('aria-pressed'), 'false');
  assert.equal((await panel.locator('.board-table > thead th').nth(0).textContent()).trim(), '细分需求');
  assert.equal((await panel.locator('.board-table > thead th').nth(3).textContent()).trim(), '承载水平');
  assert.equal((await panel.locator('.board-table > thead th').nth(4).textContent()).trim(), '短板与门槛');
  assert.ok(await page.locator('footer.footer a[href="/about"]').isVisible());
  assert.equal(await page.evaluate(() => new Set(['.masthead','.deals-page','.layout','.footer']
    .map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)).size), 1);

  await panel.locator('.under [data-guide]').click();
  assert.match(await panel.locator('dialog').innerText(), /木桶四因子[\s\S]*原厂对比表[\s\S]*Brevo[\s\S]*垃圾邮件/);
  await page.keyboard.press('Escape');

  await panel.locator('input[type=search]').fill('Brevo');
  assert.match(await panel.innerText(), /垃圾邮件/);
  await panel.locator('input[type=search]').fill('');
  assert.equal(await panel.locator('button[data-market="cn"]').getAttribute('aria-pressed'), 'true');

  // Verify domestic SMS free-desert empty guidance + one-click overseas switch
  await panel.locator('#tab-reach').click();
  await panel.locator('select[data-sub]').selectOption('手机短信验证码');
  assert.match(await panel.locator('.empty').innerText(), /验证码短信/);
  assert.ok(await panel.locator('[data-switch-market]').isVisible());
  await panel.locator('select[data-sub]').selectOption('');
  await panel.locator('#tab-ai').click();

  const dealRows = panel.locator('.board-table > tbody:not([hidden]):not(.sub-fold)');
  if (await dealRows.count()) {
    // Verify L2 sub-dimensions render in strict fixed canonical order without scattering, max 3 per L2 initially
    const subSequence = await dealRows.evaluateAll(nodes => nodes.map(n => n.dataset.sub));
    const dedupSubs = subSequence.filter((s, i) => i === 0 || s !== subSequence[i - 1]);
    assert.equal(new Set(dedupSubs).size, dedupSubs.length, 'L2 sub-dimensions must never repeat out of order: ' + subSequence.join(','));
    const canonicalAi = ['LLM API', '语音识别与合成', '机器翻译', '其他 AI 能力'];
    let lastRank = -1;
    for (const s of dedupSubs) {
      const rank = canonicalAi.indexOf(s);
      assert.ok(rank > lastRank, `Expected monotonic fixed L2 order, got ${dedupSubs.join(' -> ')}`);
      lastRank = rank;
      const countInSub = subSequence.filter(x => x === s).length;
      assert.ok(countInSub <= 3, `Expected <= 3 preview rows for ${s}, got ${countInSub}`);
    }

    // Verify per-sub-dimension expand/collapse by deal granularity
    const expandOtherBtn = panel.locator('button[data-expand-sub="其他 AI 能力"]');
    if (await expandOtherBtn.count()) {
      await expandOtherBtn.click();
      const expandedOtherCount = await panel.locator('.board-table > tbody[data-sub="其他 AI 能力"]:not([hidden])').count();
      assert.ok(expandedOtherCount > 3, 'Clicking expand should reveal hidden deals in 其他 AI 能力');
      await panel.locator('button[data-collapse-sub="其他 AI 能力"]').click();
      const collapsedOtherCount = await panel.locator('.board-table > tbody[data-sub="其他 AI 能力"]:not([hidden])').count();
      assert.equal(collapsedOtherCount, 3);
    }

    // Verify verified row expands vendor comparison table
    const firstVerified = panel.locator('.board-table > tbody:not([hidden]):not(.sub-fold):not([data-pending])').first();
    await firstVerified.locator('.more').click();
    assert.ok(await firstVerified.locator('.compare-table').isVisible());
    assert.ok(await firstVerified.locator('.detail a').first().isVisible());
    await firstVerified.locator('.more').click();

    await panel.locator('button[data-market="overseas"]').click();
    assert.equal(await panel.locator('button[data-market="overseas"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await panel.locator('button[data-market="cn"]').getAttribute('aria-pressed'), 'false');
    await panel.locator('button[data-market="cn"]').click();
    assert.equal(await panel.locator('button[data-market="cn"]').getAttribute('aria-pressed'), 'true');

    // Exercise the private marks without submitting anything to the site.
    await panel.evaluate(board=>{
      board.remove();
      board.dataset.initial='ai';
      board.dataset.market='cn';
      board.querySelector('[data-candidates]').textContent=JSON.stringify([{
        id:'111111111111111111111111',group:'api',name:'魔搭测试线索',domain:'modelscope.cn',
        quota:'额度待查',use:'模型推理',cycle:'周期待查',check:'待查',summary:'仅供核对',
        source:'provider',url:'https://modelscope.cn/posts/1409',
        seen:new Date().toISOString(),until:Date.now()+3600000,
      }]);
      document.querySelector('.deals-page main').prepend(board);
    });
    await panel.locator('[data-status]').selectOption('pending');
    assert.equal(await dealRows.count(),1);
    assert.equal((await dealRows.first().locator('.sub').textContent()).trim(), 'LLM API');
    await dealRows.first().locator('.more').click();
    await dealRows.first().locator('[data-mark=yes]').click();
    await panel.locator('[data-status]').selectOption('yes');
    assert.equal(await dealRows.count(),1);
    assert.ok(await panel.locator('[data-export]').isVisible());
    await panel.locator('[data-status]').selectOption('verified');
    assert.equal(await panel.locator('tbody[data-pending]:visible').count(),0);
    await panel.locator('[data-status]').selectOption('');

    // Replicate one verified row 21 times and select its sub-dimension to test 20-row pagination & viewport fit.
    await panel.evaluate(board => {
      const source = board.querySelector('.board-table > tbody:not([hidden]):not(.sub-fold):not([data-pending])');
      board.querySelector('[data-candidates]').textContent='[]';
      const table = board.querySelector('table.board-table');
      board.remove();
      table.querySelectorAll(':scope > tbody').forEach(b=>b.remove());
      board.dataset.initial = 'ai';
      board.dataset.market = 'cn';
      for (let i=0; i<21; i++) {
        const clone = source.cloneNode(true);
        clone.dataset.group = 'ai';
        clone.dataset.scope = 'cn';
        clone.dataset.key = 'test-' + i;
        clone.dataset.until = String(Date.now()+3600000);
        clone.rows[0].id = 'test-' + i;
        clone.rows[1].id = 'test-detail-' + i;
        table.append(clone);
      }
      document.querySelector('.deals-page main').prepend(board);
    });
    const clonedSub = await panel.locator('.board-table > tbody:not([hidden]):not(.sub-fold)').first().getAttribute('data-sub');
    await panel.locator('select[data-sub]').selectOption(clonedSub);

    // Removed listings stay in the browser's personal export.
    assert.equal(await panel.locator('[data-export]').textContent(),'导出我的核验记录 (1)');
    const exporting = page.waitForEvent('download');
    await panel.locator('[data-export]').click();
    const download=await exporting;
    assert.match(download.suggestedFilename(),/^福利核验-.*\.csv$/);
    const chunks=[];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    assert.match(Buffer.concat(chunks).toString('utf8'),/魔搭测试线索.*可用/);
    await download.delete();
    for (const [width,height] of [[1280,720],[1024,768],[1440,900]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>window.scrollTo(0,0));
      assert.equal(await dealRows.count(),20);
      const bottom = await dealRows.last().evaluate(el=>el.getBoundingClientRect().bottom);
      assert.ok(bottom<=height, 'row 20 ends at '+bottom+' on '+width+'x'+height);
    }
    await panel.locator('[data-turn="1"]').click();
    assert.equal(await dealRows.count(),1);
    await panel.locator('[data-turn="-1"]').click();
    await dealRows.first().locator('.more').click();
  }
  for (const width of [320,390,768]) {
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'horizontal overflow at '+width);
  }
  console.log('Deal board passed: fixed-order L2 grouped preview with per-deal expand, wooden-barrel levels, vendor comparison tables, and responsive layout');
}
