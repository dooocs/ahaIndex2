import { verifyDealBoard } from "./verify-deal-board.mjs";
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const origin = process.env.COMMUNITY_TEST_URL || 'http://127.0.0.1:4328';
const checkHomepage = process.env.COMMUNITY_TEST_HOMEPAGE === 'true';
const supabaseOrigin = process.env.PUBLIC_COMMUNITY_SUPABASE_URL || 'https://community-preview.supabase.co';
const screenshot = name => join(tmpdir(), `community-${name}.png`);
for (let attempt = 0; ; attempt++) {
  try { if ((await fetch(`${origin}/login`)).ok) break; } catch {}
  if (attempt >= 30) throw new Error('Start the community test dev server first (docs/community-mvp.md).');
  await new Promise(resolve => setTimeout(resolve, 1000));
}
const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'mvp@example.test', email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], created_at: new Date().toISOString() };
const token = `${Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')}.${Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.test-signature`;
let ownPost = null;
let contact = null;
let rateLimitNextPost = false;
let failAccountPosts = false;
let published = [{ id: 18, nickname: '周末散步的人', age: 29, gender: '女', city: '杭州', occupation: '产品设计', title: '想找一个一起逛书店的人', about: '工作日认真工作，周末喜欢散步、看展和逛书店。比起热闹的聚会，更喜欢两个人慢慢聊天。', looking_for: '真诚、独立，有自己的兴趣，也愿意分享日常。', created_at: new Date().toISOString(), expires_at: new Date(Date.now()+86400000).toISOString() }];
const browser = await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL || undefined});
let testPage;
const errors = [], apiCalls = [], requestFailures = [];
let loginNavigations = 0;
try {
 const context = await browser.newContext({viewport:{width:1365,height:900}});
 if (!checkHomepage) await context.route(`${origin}/`, route => route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><title>首页模拟</title><h1>首页模拟</h1></html>'}));
 const page = await context.newPage();
 await page.clock.install({time:new Date()});
 testPage = page;
 page.on('pageerror', e => errors.push(e.message));
 page.on('request', request => { if(request.isNavigationRequest() && new URL(request.url()).pathname==='/login') loginNavigations++; });
 page.on('requestfailed', request => requestFailures.push({path:new URL(request.url()).pathname,error:request.failure()?.errorText}));
 await context.route(`${supabaseOrigin}/**`, async route => {
   const url = new URL(route.request().url());
   const body = route.request().headers()['content-type']?.includes('application/json') ? route.request().postDataJSON() : undefined;
   apiCalls.push(url.pathname);
   const ok = data => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   if (url.pathname.endsWith('/otp')) {
     assert.equal(body.create_user,true);
     const redirect = new URL(url.searchParams.get('redirect_to'));
     assert.equal(redirect.origin, origin);
     assert.equal(redirect.pathname, '/auth/callback');
     assert.equal(redirect.searchParams.get('next'), '/meet/new');
     return ok({});
   }
   if (url.pathname.endsWith('/verify')) {
     assert.equal(body.type, 'email');
     assert.equal(body.email, user.email);
     if (body.token !== '123456') return route.fulfill({status:403,contentType:'application/json',headers:{'x-supabase-api-version':'2024-01-01','access-control-expose-headers':'x-supabase-api-version'},body:JSON.stringify({code:'otp_expired',msg:'Token has expired or is invalid'})});
     return ok({access_token:token,refresh_token:'test-refresh-token',expires_in:3600,token_type:'bearer',user});
   }
   if (url.pathname.endsWith('/user')) return ok(user);
   if (url.pathname.endsWith('/functions/v1/meet-api/membership')) {
     if (body?.action === 'catalog') return ok({offers:[]});
     if (body?.action === 'status') return ok({active:false, expiresAt:null});
   }
   if (url.pathname.endsWith('/functions/v1/meet-api/people-photos') && body?.action === 'list') return ok({photos:[]});
   if (url.pathname.endsWith('/logout')) return route.fulfill({status:204});
   if (url.pathname.endsWith('/functions/v1/meet-photos')) return ok({photos:[]});
   if (url.pathname.endsWith('/rpc/meet_post_count')) return ok(published.length);
   if (url.pathname.endsWith('/rpc/list_meet_posts')) {
     assert.ok(!Object.hasOwn(body,'p_city'));
     return ok(published.filter(p => !body.p_before || p.id<body.p_before).map(p=>({...p,photo_count:1})));
   }
   if (url.pathname.endsWith('/rpc/get_meet_post')) return ok([...published,...(ownPost ? [ownPost] : [])].filter(p=>p.id===body.p_id).map(p=>p.id===18 ? {...p,contact:'wechat-test-only'} : p));
   if (url.pathname.endsWith('/rpc/submit_meet_post')) {
     assert.equal(body.p_public_photos,true);
     assert.ok(!Object.hasOwn(body,'p_public_contact'));
     if (rateLimitNextPost) {
       rateLimitNextPost=false;
       return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({code:'P0001',message:'Please wait 60 seconds'})});
     }
     ownPost={id:19,owner_id:user.id,status:'pending',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString()};
     for (const [key,value] of Object.entries(body)) ownPost[key.replace(/^p_/,'')]=value;
     contact={contact:body.p_contact,share_contact:body.p_share_contact};
     return ok(19);
   }
   if (url.pathname.endsWith('/rpc/withdraw_meet_post')) {ownPost.status='withdrawn';return ok(null);}
   if (url.pathname.endsWith('/functions/v1/meet-public-photos')) {
     assert.equal(body.action, 'list');
     assert.ok(!Object.hasOwn(body, 'own'));
     assert.notEqual(route.request().headers().authorization, 'Bearer ' + token);
     return ok({photos:body.posts.includes(18)?[{id:'public-photo',post_id:18,sort_order:0,width:16,height:16,url:`${supabaseOrigin}/storage/v1/object/sign/meet-photos/fixture/${body.full?'photo':'thumb'}.jpg?token=fixture`}]:[]});
   }
   if (url.pathname.includes('/storage/v1/object/sign/meet-photos/')) return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=','base64')});
   if (url.pathname.includes('/storage/v1/object/meet-photos/')) return ok({Key:url.pathname});
   if (url.pathname.endsWith('/meet_photos')) {
     if (route.request().method()==='PATCH') return ok({id:url.searchParams.get('id')?.replace('eq.',''),post_id:null,sort_order:0,width:1600,height:1600});
     return ok([]);
   }
   if (url.pathname.endsWith('/meet_posts')) {
     if (failAccountPosts) { return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Account post fixture unavailable'})}); }
     return ok(ownPost ? [ownPost] : []);
   }
   if (url.pathname.endsWith('/meet_contacts')) return ok(contact ? [contact] : []);
   throw new Error(`Unexpected API ${url.pathname}`);
 });
 // A legacy post can have a positive photo_count without any consented pictures.
 const withoutPublicPhoto = { ...published[0], id: 17, title: '没有公开照片的帖子' };
 published.push(withoutPublicPhoto);
 await page.goto(origin+'/meet');
 await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
 await page.locator('[data-post-photo="18"] img').waitFor();
 assert.equal(await page.locator('[data-post-photo="17"]').innerText(), '杭');
 assert.equal(await page.locator('[data-locked]').count(), 0);
 assert.equal(await page.locator('.community-page').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
 await page.getByRole('link',{name:'想找一个一起逛书店的人'}).click();
 await page.getByRole('button',{name:'查看第 1 张照片',exact:true}).click();
 await page.getByRole('dialog',{name:'查看照片'}).waitFor({state:'visible'});
 assert.match(await page.locator('.lightbox-img').getAttribute('src'), /\/photo\.jpg\?/);
 await page.locator('.lightbox').getByRole('button',{name:'关闭',exact:true}).click();
 assert.equal(await page.locator('.lightbox[open]').count(),0);
 await page.goto(origin+'/meet/post?id=17');
 await page.getByText('暂无公开照片',{exact:true}).waitFor();
 assert.equal(await page.locator('#post-photos a').count(), 0);
 assert.equal(apiCalls.filter(path=>path.endsWith('/functions/v1/meet-photos')).length, 0);
 published.pop();
 await page.getByRole('link',{name:'返回社区',exact:true}).click();
 await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
 assert.equal(await page.locator('.site-nav [aria-current="page"]').getAttribute('href'),'/lab');
 assert.equal(await page.locator('script[src*="googletagmanager"]').count(),1);
 await page.goto(origin+'/lab');
 assert.equal(await page.locator('#submit-demo').count(),0);
 assert.equal(await page.locator('#submit-demo-dialog[open]').count(),0);
 await page.getByRole('button',{name:'提交你的 Demo',exact:true}).click();
 const submitDialog = page.getByRole('dialog',{name:'欢迎提交你的 Demo'});
 await submitDialog.waitFor({state:'visible'});
 assert.match(await submitDialog.locator('.lab-submit-primary').getAttribute('href'), /^mailto:hi@amazingindex\.com\?subject=/);
 await submitDialog.getByRole('button',{name:'关闭',exact:true}).click();
 assert.equal(await page.locator('#submit-demo-dialog[open]').count(),0);
 assert.deepEqual(await page.locator('.lab-group a').evaluateAll(links => links.map(a=>a.getAttribute('href'))),
   ['/dream','/race','/dark-room','/white-noise','/meet']);
 await page.getByRole('link',{name:/社区广场/}).click();
 await page.waitForURL(url=>url.pathname.replace(/\/$/,'')==='/meet');
 await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
 assert.equal(await page.locator('.site-nav [aria-current="page"]').getAttribute('href'),'/lab');
 const meetBreadcrumb = page.getByRole('navigation',{name:'面包屑'});
 assert.equal(await meetBreadcrumb.getByRole('link',{name:'首页',exact:true}).getAttribute('href'),'/');
 assert.equal(await meetBreadcrumb.getByRole('link',{name:'实验室',exact:true}).getAttribute('href'),'/lab');
 assert.equal(await meetBreadcrumb.locator('[aria-current="page"]').innerText(),'社区广场');
 if (checkHomepage) {
   for (const link of [page.getByRole('link',{name:'每周情报',exact:true}),page.locator('.masthead .logo')]) {
     const response = page.waitForResponse(r => r.request().isNavigationRequest() && r.url() === `${origin}/`,{timeout:180000});
     await link.click({noWaitAfter:true});
     assert.equal((await response).status(),200,'Homepage must load with the news Supabase configuration');
     await page.getByRole('heading',{name:'向上研究所',level:1,exact:true}).waitFor();
     assert.ok(await page.locator('article.article').count(),'Homepage must contain weekly intelligence items');
     await page.goto(origin+'/meet');
     await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
     assert.equal(await page.locator('script[src*="googletagmanager"]').count(),1);
   }

   await page.goto(origin+'/');
   const masthead = page.locator('.masthead');
   const nav = masthead.getByRole('navigation',{name:'站点导航',exact:true});
   const paths = ['/','/startups','/deals','/people','/blog','/lab'];
   const tabBounds = async () => {
     await page.evaluate(async () => { await document.fonts.ready; });
     return nav.getByRole('link').evaluateAll(links=>links.map(link=>{
       const {x,y,width} = link.getBoundingClientRect();
       return {href:link.getAttribute('href'),x,y,width};
     }));
   };
   for (const width of [1365,375,320]) {
     await page.setViewportSize({width,height:812});
     const visible = await nav.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
     assert.deepEqual(visible,paths);
     assert.equal(await nav.locator('[aria-current="page"]').getAttribute('href'),'/');
     assert.deepEqual(await nav.locator('.site-nav-label--visible').allTextContents(),
       ['每周情报','项目','福利','人物','博客','实验室']);
     assert.equal(await nav.locator('details').count(), 0);
     assert.equal(await masthead.locator('a[href="/membership"]').count(), 0);
     assert.match(await masthead.locator('.masthead-vol').textContent(),/^\d{4}\.\d{2}\.\d{2}$/);
     const fits = await nav.getByRole('link').evaluateAll(links => {
       return links.every(link=>{
         const {left,right} = link.getBoundingClientRect();
         return left >= 0 && right <= document.documentElement.clientWidth && link.scrollWidth <= link.clientWidth;
       });
     });
     assert.ok(fits,`Site navigation overflow at ${width}px`);

     const dailyBounds = await tabBounds();
     for (const path of ['/deals','/']) {
       await nav.locator(`a[href="${path}"]`).click();
       await page.waitForURL(url=>(url.pathname.replace(/\/$/,'') || '/')===path);
       const selected = nav.locator(`a[href="${path}"][aria-current="page"]`);
       assert.equal(await selected.evaluate(link=>getComputedStyle(link).fontWeight),'700');
       assert.deepEqual(await tabBounds(),dailyBounds,`Switching to ${path} moved a navigation tab at ${width}px`);
     }
   }
   for (const path of ['/startups','/deals','/people','/blog','/lab']) {
     await nav.locator(`a[href="${path}"]`).click();
     await page.waitForURL(url=>url.pathname.replace(/\/$/,'')===path);
     assert.equal(await nav.locator('[aria-current="page"]').getAttribute('href'),path);
   }
   await page.goto(origin+'/lab');
   assert.deepEqual(await page.locator('.lab-group a').evaluateAll(links => links.map(a=>a.getAttribute('href'))),
     ['/dream','/race','/dark-room','/white-noise','/meet']);
   await page.getByRole('button',{name:'提交你的 Demo',exact:true}).click();
   await page.getByRole('dialog',{name:'欢迎提交你的 Demo'}).waitFor({state:'visible'});
   assert.match(await page.locator('.lab-submit-primary').getAttribute('href'), /^mailto:hi@amazingindex\.com\?subject=/);
   await page.locator('#submit-demo-dialog').getByRole('button',{name:'关闭',exact:true}).click();
   assert.equal(await page.locator('#submit-demo-dialog[open]').count(),0);
   await page.locator('.lab-group a[href="/meet"]').click();
   await page.waitForURL(url=>url.pathname.replace(/\/$/,'')==='/meet');
   assert.equal(await nav.locator('[aria-current="page"]').getAttribute('href'),'/lab');
   await page.setViewportSize({width:1365,height:900});
   await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
 }
 await page.screenshot({path:screenshot('feed-desktop'),fullPage:true});
 assert.equal(await page.getByRole('button',{name:'筛选',exact:true}).count(),0);
 assert.equal(await page.getByLabel('城市',{exact:true}).count(),0);
 await page.locator('.post-meta').filter({hasText:'杭州 · 29 岁 · 女'}).waitFor();
 const savedPosts = published;
 published = [];
 await page.reload();
 await page.getByText('还没有社区帖，来写下第一份自我介绍吧。').waitFor();
 published = savedPosts;
 await page.reload();
 await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
 await page.getByRole('link',{name:'发布帖子',exact:true}).filter({visible:true}).click();
 await page.waitForURL('**/login**');
 assert.equal(loginNavigations,1,'Clearing a missing session must redirect to login only once');
 await page.getByText('邮箱登录',{exact:true}).click();
 await page.getByLabel('邮箱',{exact:true}).fill(user.email);
 await page.locator('[name=terms]').check();
 await page.getByRole('button',{name:'发送验证码',exact:true}).click();
 await page.getByText(`请查收 ${user.email} 的验证码邮件`).waitFor();
 assert.equal(await page.locator('#resend-code').isDisabled(),true);
 await page.getByLabel('邮箱验证码',{exact:true}).fill('000000');
 await page.getByRole('button',{name:'登录',exact:true}).click();
 await page.getByText('验证码错误或已过期，请检查后重试，或重新发送。').waitFor();
 await page.getByLabel('邮箱验证码',{exact:true}).fill('123456');
 await page.getByRole('button',{name:'登录',exact:true}).click();
 await page.waitForURL('**/meet/new**');
 await page.goto(origin+'/auth/callback#error=access_denied&error_code=otp_expired&error_description=expired');
 await page.getByText('登录链接无效或已过期，请重新发送。').waitFor();
 assert.equal(new URL(page.url()).hash,'');
 await page.goto(origin+'/auth/callback?next=%2Fmeet%2Fnew%2F#'+new URLSearchParams({access_token:token,refresh_token:'test-refresh-token',expires_in:'3600',token_type:'bearer',type:'magiclink'}));
 await page.waitForURL('**/meet/new**');
 await page.locator('#post-form').waitFor({state:'visible'});
 const photoListCallsBeforeUpload = apiCalls.filter(path=>path.endsWith('/functions/v1/meet-photos')).length;
 const fixture = await page.evaluate(() => {
   const canvas=document.createElement('canvas'); canvas.width=16; canvas.height=16;
   canvas.getContext('2d').fillRect(0,0,16,16);
   return canvas.toDataURL('image/png').split(',')[1];
 });
 const fixtureFile={name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(fixture,'base64')};
 assert.equal(await page.locator('#photo-counter').textContent(),'0 / 6');
 await page.locator('#photo-files').setInputFiles(fixtureFile);
 await page.getByText('照片已上传，提交后与资料一起审核。',{exact:true}).waitFor();
 assert.equal(await page.locator('#photo-counter').textContent(),'1 / 6');
 assert.equal(apiCalls.filter(path=>path.includes('/storage/v1/object/meet-photos/')).length,2);
 assert.equal(apiCalls.filter(path=>path.endsWith('/functions/v1/meet-photos')).length,photoListCallsBeforeUpload,'Uploading photos must not add FC requests');
 await page.locator('#photo-files').setInputFiles(Array.from({length:6},()=>fixtureFile));
 await page.getByText('每条帖子最多 6 张照片。',{exact:true}).waitFor();
 await page.getByRole('button',{name:'移除照片'}).click();
 await page.waitForFunction(()=>document.querySelector('#photo-counter')?.textContent==='0 / 6');
 await page.getByLabel('昵称',{exact:true}).fill('测试发布者');
 await page.getByLabel('年龄',{exact:true}).fill('28');
 await page.getByLabel('城市',{exact:true}).fill('杭州');
 await page.getByLabel('性别',{exact:true}).selectOption('女');
 assert.ok(!(await page.locator('[name=gender] option').allTextContents()).includes('不公开'));
 await page.getByLabel('标题',{exact:true}).fill('<img src=x onerror=alert(1)> 普通文字');
 await page.getByLabel('关于我',{exact:true}).fill('我喜欢阅读、散步和认真生活，希望在这里认识志趣相投、真诚友善的人。');
 await page.getByLabel('联系方式（选填）',{exact:true}).fill('test-contact');
 await page.locator('[name=consent]').check();
 await page.getByRole('button',{name:'提交审核'}).click();
 await page.getByText('填写联系方式时，需要同意公开展示。').waitFor();
 await page.locator('[name=share_contact]').check();
 for (const name of ['city','age','gender']) {
   const input = page.locator(`[name=${name}]`);
   const saved = await input.inputValue();
   if (name === 'gender') await input.selectOption(''); else await input.fill('');
   assert.equal(await input.evaluate(element=>element.validity.valueMissing),true);
   await page.getByRole('button',{name:'提交审核'}).click();
   assert.equal(apiCalls.filter(path=>path.endsWith('/rpc/submit_meet_post')).length,0);
   if (name === 'gender') await input.selectOption(saved); else await input.fill(saved);
 }
 await page.screenshot({path:screenshot('editor-desktop'),fullPage:true});
 await page.getByRole('button',{name:'提交审核'}).click();
 await page.waitForURL('**/account**');
 await page.getByText('待审核',{exact:true}).waitFor();
 assert.equal(await page.locator('#my-post img').count(),0);
 await page.reload();
 await page.getByText('待审核',{exact:true}).waitFor();
 await page.getByRole('link',{name:'编辑资料'}).click();
 await page.locator('#post-form').waitFor({state:'visible'});
 assert.equal(await page.getByLabel('昵称',{exact:true}).inputValue(),'测试发布者');
 assert.equal(await page.getByLabel('联系方式（选填）',{exact:true}).inputValue(),'test-contact');
 const submitPost = page.locator('#post-form button[type=submit]');
 assert.equal(await submitPost.isDisabled(),true,'Editing immediately after saving must show the post cooldown');
 await page.reload();
 await page.locator('#post-form').waitFor({state:'visible'});
 assert.equal(await submitPost.isDisabled(),true,'Reload must restore cooldown from the saved post timestamp');
 await page.getByLabel('昵称',{exact:true}).fill('等待期间修改的昵称');
 await page.locator('[name=consent]').check();
 await page.locator('#post-form').evaluate(form=>form.requestSubmit());
 assert.equal(apiCalls.filter(path=>path.endsWith('/rpc/submit_meet_post')).length,1);
 await page.clock.fastForward(61000);
 await page.waitForFunction(()=>!document.querySelector('#post-form button[type=submit]').disabled);
 rateLimitNextPost=true;
 await submitPost.click();
 await page.getByText('帖子提交间隔需满一分钟，请稍后再试。',{exact:true}).waitFor();
 assert.equal(await submitPost.isDisabled(),true);
 assert.equal(await page.getByLabel('昵称',{exact:true}).inputValue(),'等待期间修改的昵称');
 await page.screenshot({path:screenshot('editor-cooldown'),fullPage:true});
 await page.clock.fastForward(61000);
 await page.waitForFunction(()=>!document.querySelector('#post-form button[type=submit]').disabled);
 await submitPost.click();
 await page.waitForURL('**/account**');
 assert.equal(ownPost.nickname,'等待期间修改的昵称');
 await page.getByText('待审核',{exact:true}).waitFor();
 await page.goto(origin+'/meet/post?id=18');
 await page.getByRole('heading',{name:'想找一个一起逛书店的人'}).waitFor();
 const privatePhotoCalls = apiCalls.filter(path=>path.endsWith('/functions/v1/meet-photos')).length;
 await page.getByRole('button',{name:'查看第 1 张照片',exact:true}).click();
 await page.getByRole('dialog',{name:'查看照片'}).waitFor({state:'visible'});
 await page.locator('.lightbox').getByRole('button',{name:'关闭',exact:true}).click();
 assert.equal(apiCalls.filter(path=>path.endsWith('/functions/v1/meet-photos')).length, privatePhotoCalls,
   'Signed-in visitors must use the same public photo endpoint for thumbnails and full images');
 await page.getByText('wechat-test-only').waitFor();
 assert.equal(await page.getByRole('button',{name:'查看联系方式'}).count(),0);
 const postReadsBeforeCenter = apiCalls.filter(path=>path.endsWith('/meet_posts')).length;
 await page.goto(origin+'/account');
 await page.locator('#account-content').waitFor({state:'visible'});
 await page.getByRole('heading',{name:'个人中心',exact:true}).waitFor();
 assert.equal(await page.locator('#account-meet').getAttribute('open'),null);
 assert.equal(await page.getByText('待审核',{exact:true}).isVisible(),false);
 assert.equal(await page.getByRole('link',{name:'进入西湖飞车',exact:true}).getAttribute('href'),'/race');
 assert.equal(await page.getByRole('link',{name:'进入小黑屋',exact:true}).getAttribute('href'),'/dark-room');
 assert.equal(await page.locator('#account-email').textContent(),user.email);
 assert.equal(await page.locator('#account-verification').textContent(),'已验证');
 assert.equal(await page.locator('#account-providers').textContent(),'邮箱验证码');
 assert.equal(apiCalls.filter(path=>path.endsWith('/meet_posts')).length,postReadsBeforeCenter,'Default account center must not fetch dating data');
 for (const width of [320,375,1365]) {
   await page.setViewportSize({width,height:900});
   const sizes=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
   assert.ok(sizes.scroll<=sizes.width,`Personal center overflow at ${width}px`);
 }
 await page.screenshot({path:screenshot('account-center'),fullPage:true});
 failAccountPosts=true;
 await page.locator('#account-meet summary').click();
 await page.locator('#retry-my-post').waitFor({state:'visible'});
 assert.equal(await page.getByRole('link',{name:'进入西湖飞车',exact:true}).isVisible(),true,'Post failure must not hide the general account center');
 assert.equal(await page.locator('#community-message').textContent(),'');
 failAccountPosts=false;
 await page.locator('#retry-my-post').click();
 await page.getByText('待审核',{exact:true}).waitFor();
 const postReadsAfterExpand=apiCalls.filter(path=>path.endsWith('/meet_posts')).length;
 await page.locator('#account-meet summary').click();
 await page.locator('#account-meet summary').click();
 assert.equal(apiCalls.filter(path=>path.endsWith('/meet_posts')).length,postReadsAfterExpand,'Reopening a loaded section must not duplicate requests');
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'撤回帖子'}).click();
 await page.getByText('已撤回',{exact:true}).waitFor();
 await page.getByRole('button',{name:'退出登录'}).click();
 await page.waitForURL(origin+'/');
 await page.goto(origin+'/account');
 await page.waitForURL('**/login**');
 // Signed-out visitors see a consented contact directly, without a login step.
 await page.goto(origin+'/meet/post?id=18');
 await page.getByText('wechat-test-only').waitFor();
 for(const width of [375,320]) {
   await page.setViewportSize({width,height:812});
   for(const path of ['/login','/meet','/meet/post?id=18']) {
     await page.goto(origin+path);
     if(path==='/meet') await page.getByRole('link',{name:'想找一个一起逛书店的人'}).waitFor();
     const sizes=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
     assert.ok(sizes.scroll<=sizes.width,`${path} overflow at ${width}: ${sizes.scroll}`);
     if(width===375) await page.screenshot({path:screenshot(`${path.startsWith('/login')?'login':path.includes('post')?'detail':'feed'}-mobile`),fullPage:true});
   }
 }
 // Drive each provider through consent, the real SDK and an isolated callback.
 const next = '/meet/post?id=18#comments';
 const linked = [];
 for (const [provider, label] of [['google', 'Google'], ['azure', 'Microsoft'], ['github', 'GitHub']]) {
   await page.goto(origin + next);
   await page.getByRole('link', { name: '个人中心', exact: true }).click();
   await page.waitForURL(url => url.pathname === '/login' && url.searchParams.get('next') === next);
   const button = page.getByRole('button', { name: label + ' 登录', exact: true });
   assert.equal(await page.getByLabel('邮箱', { exact: true }).isVisible(), false);
   await button.click();
   assert.equal(await page.locator('#login-terms').evaluate(input => input.validity.valueMissing), true);
   assert.equal(new URL(page.url()).pathname, '/login');
   await page.locator('#login-terms').check();
   await page.route(`${supabaseOrigin}/auth/v1/authorize?**`, route => {
     const request = new URL(route.request().url());
     assert.equal(request.searchParams.get('provider'), provider);
     assert.equal(request.searchParams.get('scopes'), provider === 'azure' ? 'email' : null);
     const callback = new URL(request.searchParams.get('redirect_to'));
     assert.equal(callback.origin, origin);
     assert.equal(callback.pathname, '/auth/callback');
     assert.equal(callback.searchParams.get('next'), next);
     callback.hash = new URLSearchParams({access_token: token, refresh_token: 'test-refresh-token', expires_in: '3600', token_type: 'bearer'}).toString();
     return route.fulfill({ status: 302, headers: { location: callback.href } });
   }, { times: 1 });
   user.app_metadata.providers.push(provider);
   linked.push(label);
   await button.click();
   await page.waitForURL(origin + next);
   await page.goto(origin + '/account');
   await page.getByText([...linked, '邮箱验证码'].join('、'), { exact: true }).waitFor();
   assert.equal(await page.locator('#account-email').textContent(), user.email);
   await page.getByRole('button', { name: '退出登录' }).click();
   await page.waitForURL(origin + '/');
 }
 await page.goto(origin + '/auth/callback?next=%2Fmembership#error=access_denied&error_description=cancelled');
 await page.getByText('授权未完成，请返回登录后重试。').waitFor();
 assert.equal(new URL(page.url()).hash, '');
 assert.equal(await page.locator('#retry-login').getAttribute('href'), '/login?next=%2Fmembership');
 await verifyDealBoard(page,origin);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({result:'PASS',checks:[...(checkHomepage ? ['homepage navigation via daily tab and logo'] : []),'Google, Microsoft and GitHub consent, OAuth callback, cancellation and linked account', 'email link error/success','callback fragment cleanup','return path','no city filter/empty state','required city/age/gender','submit consent','post persistence','edit prefill','post cooldown on load and reload','server cooldown and form preservation','XSS rendering','public contact without login','general personal center','lazy post management with isolated error and retry','contextual post management after submit','withdraw','sign out to homepage and protected center','no analytics','320px/375px/1365px layout'],apiCalls:apiCalls.length}));
} catch(error) {
 if(testPage) {
   await testPage.screenshot({path:screenshot('mock-failure'),fullPage:true});
   console.error('Page message:',await testPage.locator('#community-message').textContent().catch(()=>null));
   console.error('Browser diagnostics:',JSON.stringify({errors,apiCalls,requestFailures}));
 }
 throw error;
} finally { await browser.close(); }
