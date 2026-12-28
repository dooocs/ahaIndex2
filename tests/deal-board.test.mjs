import test from 'node:test';
import assert from 'node:assert/strict';
import freeSnapshot from '../src/data/free-resources.json' with { type: 'json' };
import dealsSnapshot from '../src/data/deals.json' with { type: 'json' };
import {
  candidateMarket,
  capacityLabels,
  categories,
  classifyCandidateDemand,
  dealMarket,
  dealRow,
  defaultMarket,
  domainSubDimensions,
  freeRow,
  initialGroupedPreview,
  isBuilderCandidate,
  markets,
  resourceMarket,
  sortVerifiedRows,
  subPreviewSize,
} from '../src/lib/deal-board.ts';

test('top-level demand domains and sub-dimensions match indie builder taxonomy', () => {
  assert.ok(!('saved' in categories));
  assert.deepEqual(Object.keys(categories), ['ai', 'data', 'compute', 'storage', 'reach', 'ops']);
  assert.deepEqual(domainSubDimensions.ai, ['LLM API', '语音识别与合成', '机器翻译', '其他 AI 能力']);
  assert.deepEqual(domainSubDimensions.data, ['网页抓取', 'AI 联网搜索', '垂直基础数据']);
  assert.deepEqual(domainSubDimensions.compute, ['前端与边缘托管', 'Serverless 函数', '常驻容器 PaaS', '独立云服务器 ECS']);
  assert.deepEqual(domainSubDimensions.storage, ['Supabase / BaaS', '云数据库', 'Redis / KV 缓存', '对象存储与图床']);
  assert.deepEqual(domainSubDimensions.reach, ['手机短信验证码', '邮件发送', '用户登录 Auth']);
  assert.deepEqual(domainSubDimensions.ops, ['报错与运维告警', '流量与行为分析', '代码与 CI 构建']);
  assert.deepEqual(markets, { cn: '国内', overseas: '海外' });
  assert.equal(defaultMarket, 'cn');
});

test('verified offers map to sub-dimensions, wooden-barrel capacity levels, and vendor comparison tables', () => {
  const rows = sortVerifiedRows(freeSnapshot.offers.map(freeRow));
  assert.ok(rows.length >= 15);
  for (const r of rows) {
    assert.ok(r.group in categories);
    assert.ok(domainSubDimensions[r.group].includes(r.sub), `unexpected sub ${r.sub} for ${r.group}`);
    assert.ok(['L3', 'L2', 'L1', 'L0'].includes(r.level));
    assert.equal(r.levelLabel, capacityLabels[r.level]);
    assert.ok(r.compare.columns.length >= 2 && r.compare.rows.length >= 2, `${r.name} missing compare table`);
    assert.ok(r.barrel.equivalent && r.barrel.plank && r.barrel.upgrade);
  }

  const esa = rows.find(r => r.key === 'free-ali-esa');
  assert.ok(esa);
  assert.equal(esa.group, 'compute');
  assert.equal(esa.sub, '前端与边缘托管');
  assert.equal(esa.level, 'L1');
  assert.deepEqual(esa.compare.columns, ['官方对比项', '免费版', '高级版（商业化拐点）', '企业版']);

  const brevo = rows.find(r => r.key === 'free-brevo-email');
  assert.ok(brevo, 'Brevo should be promoted to a verified overseas offer');
  assert.equal(brevo.market, 'overseas');
  assert.equal(brevo.group, 'reach');
  assert.equal(brevo.sub, '邮件发送');
  assert.equal(brevo.level, 'L2');
  assert.match(brevo.plankCell, /垃圾邮件/);
  assert.deepEqual(brevo.compare.columns, ['官方对比项', 'Free（永久免费版）', 'Starter（首个付费拐点）']);

  const aiRows = rows.filter(r => r.group === 'ai');
  assert.equal(aiRows[0].sub, 'LLM API');
  assert.equal(aiRows.at(-1)?.level, 'L0');

  const msLlm = rows.find(r => r.key === 'free-ms-llm');
  assert.ok(msLlm, 'ModelScope LLM API should be promoted to verified cn offer');
  assert.equal(msLlm.market, 'cn');
  assert.equal(msLlm.sub, 'LLM API');
  assert.equal(msLlm.level, 'L0');
  assert.equal(msLlm.amount, 'Flash 125 次/天');
  assert.match(msLlm.plankCell, /必须阿里云实名/);
  assert.match(msLlm.plankCell, /必须每天登录/);
  assert.deepEqual(msLlm.compare.columns, ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度']);
  assert.ok(msLlm.conditions && msLlm.conditions.includes('阿里云实名') && msLlm.conditions.includes('每天登录首页'));

  const bmLlm = rows.find(r => r.key === 'free-bigmodel-llm');
  assert.ok(bmLlm);
  assert.equal(bmLlm.amount, '仅旧款30B免费');
  assert.equal(bmLlm.level, 'L0');
  assert.equal(bmLlm.source, '官方条款 · 可注册申请');

  const sfLlm = rows.find(r => r.key === 'free-siliconflow-llm');
  assert.ok(sfLlm);
  assert.equal(sfLlm.amount, '仅9B小模型免费');
  assert.equal(sfLlm.level, 'L0');

  const llmRows = rows.filter(r => r.group === 'ai' && r.sub === 'LLM API');
  const cnLlm = llmRows.filter(r => r.market === 'cn');
  assert.equal(cnLlm.length, 3);
  assert.equal(cnLlm[0].key, 'free-ms-llm', 'ModelScope with real current-gen DeepSeek-V4.1-Flash 125/day must rank #1 in CN LLM API');
  assert.equal(llmRows.filter(r => r.market === 'overseas').length, 4);
  for (const r of llmRows) {
    assert.equal(r.compare.columns.length, 4, `${r.name} must use 4-column table`);
    assert.ok(r.conditions && r.conditions.length >= 2 && r.conditions.every(c => c.length <= 16), `${r.name} must have concise conditions`);
    const combined = `${r.amount} ${r.unit} ${r.plankCell} ${r.compare.rows.flat().join(' ')} ${r.conditions.join(' ')}`;
    assert.doesNotMatch(combined, /不限次|无限次|无限调用/, `${r.name} must not contain misleading unlimited claims`);
  }

  const preview = initialGroupedPreview(aiRows, 'ai');
  assert.equal(subPreviewSize, 3);
  const otherAiPreview = preview.filter(r => r.sub === '其他 AI 能力');
  assert.equal(otherAiPreview.length, 3);
  assert.equal(otherAiPreview.some(r => r.level === 'L0'), false);

  const dealRows = dealsSnapshot.offers
    .map((o, i) => dealRow(o, i, Date.now() + 86400000, dealsSnapshot.checkedAt))
    .filter(Boolean);
  const jb = dealRows.find(r => /JetBrains/i.test(r.name));
  assert.equal(jb?.group, 'ops');
  assert.equal(jb?.sub, '代码与 CI 构建');
  assert.equal(jb?.level, 'L0');
  const azure = dealRows.find(r => /Azure/i.test(r.name));
  assert.equal(azure?.group, 'compute');
  assert.equal(azure?.sub, '独立云服务器 ECS');
  assert.equal(azure?.level, 'L2');
});

test('candidates classify into builder sub-dimensions and exclude consumer shopping coupons', () => {
  for (const cand of freeSnapshot.candidates) {
    assert.equal(isBuilderCandidate(cand), true);
    const { group, sub } = classifyCandidateDemand(cand);
    assert.ok(domainSubDimensions[group].includes(sub));
  }

  assert.deepEqual(
    classifyCandidateDemand({ group: 'saas', name: 'Supabase', domain: 'supabase.com', use: '后端服务', summary: '' }),
    { group: 'storage', sub: 'Supabase / BaaS' }
  );
  assert.deepEqual(
    classifyCandidateDemand({ group: 'saas', name: 'zapier.com', domain: 'zapier.com', use: '后端服务', summary: '' }),
    { group: 'ops', sub: '代码与 CI 构建' }
  );
  assert.deepEqual(
    classifyCandidateDemand({ group: 'api', name: 'Firecrawl', domain: 'firecrawl.dev', use: '网页检索', summary: '' }),
    { group: 'data', sub: '网页抓取' }
  );
  assert.deepEqual(
    classifyCandidateDemand({ group: 'api', name: 'Tavily', domain: 'tavily.com', use: '联网搜索', summary: '' }),
    { group: 'data', sub: 'AI 联网搜索' }
  );
  assert.deepEqual(
    classifyCandidateDemand({ group: 'api', name: 'Resend', domain: 'resend.com', use: '邮件发送', summary: '' }),
    { group: 'reach', sub: '邮件发送' }
  );
  assert.deepEqual(
    classifyCandidateDemand({ group: 'host', name: 'Oracle Cloud', domain: 'oracle.com', use: '云主机', summary: '' }),
    { group: 'compute', sub: '独立云服务器 ECS' }
  );

  for (const cand of dealsSnapshot.candidates) {
    if (cand.source === 'pack') {
      assert.equal(isBuilderCandidate(cand), true);
    } else if (['支付优惠', '消费优惠', '商品比价', '出行优惠'].includes(cand.use)) {
      assert.equal(isBuilderCandidate(cand), false);
    }
  }
});

test('every resource, deal, and candidate classifies cleanly into cn or overseas', () => {
  for (const offer of freeSnapshot.offers) {
    const m = resourceMarket(offer);
    assert.ok(m === 'cn' || m === 'overseas');
    if (offer.url.includes('aliyun.com') || offer.url.includes('tencent.com') ||
        offer.url.includes('huaweicloud.com') || offer.url.includes('qweather.com')) {
      assert.equal(m, 'cn', `${offer.name} should be cn`);
    }
  }

  for (const offer of dealsSnapshot.offers) {
    const m = dealMarket(offer);
    assert.ok(m === 'cn' || m === 'overseas');
    if (/jetbrains\.com|microsoft\.com/i.test(offer.url)) {
      assert.equal(m, 'overseas', `${offer.title} should be overseas`);
    }
  }

  const freeByMarket = { cn: 0, overseas: 0 };
  for (const cand of freeSnapshot.candidates) {
    const m = candidateMarket(cand);
    freeByMarket[m] += 1;
    if (['modelscope.cn', 'docs.bigmodel.cn', 'www.siliconflow.cn', 'fanyi-api.baidu.com',
         'lbs.amap.com', 'lbsyun.baidu.com', 'www.feishu.cn', 'gitee.com', 'help.aliyun.com'].includes(cand.domain)) {
      assert.equal(m, 'cn', `${cand.name} (${cand.domain}) should be cn`);
    }
    if (['developers.cloudflare.com', 'openrouter.ai', 'supabase.com', 'vercel.com', 'aws.amazon.com'].includes(cand.domain)) {
      assert.equal(m, 'overseas', `${cand.name} (${cand.domain}) should be overseas`);
    }
  }
  assert.ok(freeByMarket.cn > 0 && freeByMarket.overseas > 0);
});

test('app curation aggregators separate localized Chinese apps from foreign-only apps', () => {
  const base = {
    group: 'deal',
    domain: 'zw.applecompare.com',
    url: 'https://zw.applecompare.com/free/app/100000',
    source: 'news',
    summary: '',
  };
  assert.equal(candidateMarket({ ...base, name: '色彩专家' }), 'cn');
  assert.equal(candidateMarket({ ...base, name: 'BlockBud: Custom App Blocker' }), 'overseas');
  assert.equal(candidateMarket({ ...base, name: 'YESTER - 레트로 필름 카메라' }), 'overseas');
  assert.equal(candidateMarket({ ...base, name: 'CASify Pro TI-Nspire Anleitung' }), 'overseas');
});

test('expanded domestic free-tier profiles map cleanly to cn market, sub-dimensions, and exclude consumer credit card coupons', () => {
  const sampleBase = {
    group: 'saas',
    amount: '1C2G',
    unit: '· 1 GB 存储',
    cycle: '长期免费',
    limit: '测试',
    need: '实名',
    main: '停用',
    risk: 'wait',
    region: '国内',
    steps: ['开通'],
    warning: '注意条款',
    evidence: 'https://help.aliyun.com/zh/account/aliyun-vs-alibaba-cloud',
    identity: 'https://help.aliyun.com/zh/account/aliyun-vs-alibaba-cloud',
    scope: 'CN-mainland',
    verification: 'official-terms',
    reviewedAt: '2026-12-28T23:00:00+08:00',
    validUntil: '2026-12-30T05:00:00+08:00',
  };
  const checks = [
    ['ali-supabase', '阿里云 Supabase', 'https://help.aliyun.com/zh/analyticdb/notice-analyticdb-postgresql-supabase-is-commercialized', 'storage', 'Supabase / BaaS', 'L1'],
    ['tc-cloudbase', '腾讯云云开发 CloudBase', 'https://cloud.tencent.com/document/product/876/75213', 'storage', 'Supabase / BaaS', 'L1'],
    ['sqlpub-mysql', 'SQLPub MySQL', 'https://www.sqlpub.com/docs/pricing', 'storage', '云数据库', 'L1'],
    ['tc-edgeone-kv', '腾讯云 EdgeOne KV', 'https://edgeone.ai/zh/document/87228', 'storage', 'Redis / KV 缓存', 'L2'],
    ['bitiful-s4', '缤纷云 Bitiful S4', 'https://docs.bitiful.com/prices/basic', 'storage', '对象存储与图床', 'L2'],
    ['qiniu-kodo', '七牛云 Kodo', 'https://developer-doc.qiniu.com/account/0-freequota', 'storage', '对象存储与图床', 'L2'],
    ['authing-auth', 'Authing 身份云', 'https://www.authing.cn/pricing', 'reach', '用户登录 Auth', 'L2'],
    ['ali-idaas', '阿里云 IDaaS EIAM', 'https://help.aliyun.com/zh/idaas/eiam/product-overview/pricing', 'reach', '用户登录 Auth', 'L0'],
    ['sendcloud-email', 'SendCloud 邮件推送', 'https://www.sendcloud.net/doc/faq/', 'reach', '邮件发送', 'L1'],
    ['baidu-search', '百度千帆 Web Search', 'https://cloud.baidu.com/doc/qianfan/s/1mh4sv6c4', 'data', 'AI 联网搜索', 'L1'],
    ['baidu-mt', '百度翻译', 'https://fanyi-api.baidu.com/access/0', 'ai', '机器翻译', 'L2'],
    ['tc-cnb', '腾讯云 CNB', 'https://docs.cnb.cool/zh/pricing.html', 'ops', '代码与 CI 构建', 'L3'],
    ['hw-codearts', '华为云 CodeArts', 'https://www.huaweicloud.com/devcloud/pricing.html', 'ops', '代码与 CI 构建', 'L2'],
    ['ali-acr', '阿里云 ACR 个人版', 'https://help.aliyun.com/zh/acr/product-overview/billing-description', 'ops', '代码与 CI 构建', 'L1'],
    ['tc-tcr', '腾讯云 TCR 个人版', 'https://cloud.tencent.com/document/product/1141/57780', 'ops', '代码与 CI 构建', 'L1'],
    ['ali-arms', '阿里云 ARMS 可观测', 'https://help.aliyun.com/zh/arms/application-monitoring/product-overview/billing-description', 'ops', '报错与运维告警', 'L2'],
  ];
  for (const [id, name, url, group, sub, level] of checks) {
    const row = freeRow({ ...sampleBase, id, name, use: sub, url });
    assert.equal(row.market, 'cn', `${id} must classify as cn`);
    assert.equal(row.group, group, `${id} group mismatch`);
    assert.equal(row.sub, sub, `${id} sub mismatch`);
    assert.equal(row.level, level, `${id} level mismatch`);
    assert.ok(row.compare.columns.length >= 2 && row.compare.rows.length >= 2, `${id} missing compare table`);
  }

  // Consumer credit-card / food-delivery coupons must NOT leak into developer CI/build board
  const meituanCoupon = dealRow({
    title: '兴业信用卡首绑美团支付',
    category: '支付优惠',
    benefit: '88 元满减券包，含 6 张 5 元外卖满减券',
    eligibility: '兴业信用卡主附卡持卡人，首次绑定',
    terms: '每单限一张，券有效期 7 天',
    url: 'https://creditcard.cib.com.cn/example',
    evidenceUrl: 'https://creditcard.cib.com.cn/example',
    source: '兴业银行',
    endsAt: '2026-12-31T23:59:59+08:00',
  }, 0, Date.parse('2026-12-31T23:59:59+08:00'), '2026-12-28T19:28:00+08:00');
  assert.equal(meituanCoupon, null, 'Consumer credit card Meituan coupon must be excluded from builder deal board');
});
