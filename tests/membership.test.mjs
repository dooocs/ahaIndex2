import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { afdianConfig, signAfdian, verifyOrder } from '../sql/membership/afdian.ts';
import { handleMembership, handleAfdianWebhook } from '../sql/membership/edge.ts';
import { formatDay } from '../src/lib/membership.ts';

const base = 'https://isolated.example.test';
const env = name => ({ SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: 'fixture-server-only' })[name];
const user = '00000000-0000-4000-8000-000000000008';
const deny = async () => ({ error: 'owner_required', status: 403 });
function post(input, auth = true, origin = 'https://www.amazingindex.com') {
  return new Request(base + '/functions/v1/meet-api/membership', {
    method:'POST', headers: { origin, 'Content-Type':'application/json',
      ...(auth ? {'x-community-authorization':'Bearer verified-session'} : {}) },
    body:JSON.stringify(input),
  });
}
test('membership ignores supplied identities and only sends a digest to the RPC', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    if (url === base + '/auth/v1/user') {
      assert.equal(options.headers.Authorization, 'Bearer verified-session');
      return Response.json({id:user, email_confirmed_at:'2026-12-15'});
    }
    assert.equal(url, base + '/rest/v1/rpc/membership_api');
    calls.push(JSON.parse(options.body));
    return Response.json({ active: true, expiresAt:'2027-12-15T10:00Z' });
  };
  for (const code of ['abcd-1234','ABCD 1234']) {
    const response = await handleMembership(post({action:'activate', p_actor:'spoofed',code}),env,deny,fetcher);
    assert.equal(response.status,200);
    assert.match(response.headers.get('Cache-Control'),/no-store/);
  }
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].p_actor,user);
  assert.deepEqual(Object.keys(calls[0].p_input),['digest']);
  assert.match(calls[0].p_input.digest,/^[0-9a-f]{64}$/);
});
test('privileged actions use the owner guard, not a role from the request', async () => {
  let called = 0;
  const res = await handleMembership(post({action:'issue', owner:true}),env,deny,async () => { called++; });
  assert.equal(res.status,403);
  assert.equal(called,0);
});
test('catalog is public but its caller cannot supply a user id or parameters', async () => {
  let args;
  const response = await handleMembership(post({action:'catalog',userId:user,code:'secret'},false),env,deny,
    async (_,options) => {args = JSON.parse(options.body);return Response.json({offers:[]});});
  assert.deepEqual(args,{p_action:'catalog',p_actor:null,p_input:{}});
  assert.deepEqual(await response.json(),{offers:[],paymentEnabled:false});
});
test('wallet and member operations reject missing, anonymous, unverified and suspended users', async () => {
  for (const action of ['reveal','save','wallet','status','activate','order','checkout','reconcile']) {
    assert.equal((await handleMembership(post({action,id:user},false),env,deny)).status,401);
    for (const candidate of [{id:user}, {id:user,email_confirmed_at:'1',is_anonymous:true},
      {id:user,email_confirmed_at:'1',banned_until:'2999-12-15'}]) {
      const r = await handleMembership(post({action,id:user}),env,deny,async () => Response.json(candidate));
      assert.equal(r.status,401);
    }
  }
});
test('untrusted origins, oversized input and unexpected actions fail closed', async () => {
  assert.equal((await handleMembership(post({action:'catalog'},false,'https://other.example'),env,deny)).status,403);
  assert.equal((await handleMembership(post({action:'catalog',body:'x'.repeat(65000)}),env,deny)).status,400);
  assert.equal((await handleMembership(post({action:'unsupported'}),env,deny)).status,400);
});
test('member dates use China time even on overseas devices', () => {
  assert.equal(formatDay('2026-12-14T16:00:00Z'),'2026.12.15');
});

const paid = {
  AFDIAN_ENABLED:'true', AFDIAN_USER_ID:'example', AFDIAN_PLAN_ID:'annual',
  AFDIAN_CHECKOUT_URL:'https://afdian.com/a/example', AFDIAN_WEBHOOK_SECRET:'x'.repeat(36),
  AFDIAN_API_TOKEN:'dummy-token',
};
const configured = name => paid[name] ?? env(name);
const order = {out_trade_no:'202612150900000001', total_amount:'199.00', month:12, plan_id:'annual',
  product_type:0, status:2, remark:'UP' + '1'.repeat(24)};
const signedIn = () => Response.json({id:user,email_confirmed_at:'2026-12-15'});
const orders = (...list) => Response.json({ec:200,data:{list}});
const notify = (secret = paid.AFDIAN_WEBHOOK_SECRET) => new Request(base+'/functions/v1/meet-api/afdian/'+secret,{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({ec:200,data:{type:'order',order:{...order,remark:'spoof'}}}),
});

test('disabled, partial or untrusted checkout configuration will not start payments', async () => {
  for (const changes of [{AFDIAN_ENABLED:'false'},{AFDIAN_PLAN_ID:''},{AFDIAN_CHECKOUT_URL:'https://afdian.com.example.test/a'},
    {AFDIAN_WEBHOOK_SECRET:'short'},{AFDIAN_PLAN_MONTHS:'0'},{AFDIAN_API_TOKEN:''}]) {
    const values = {...paid,...changes};
    const settings = k => values[k] ?? env(k);
    assert.equal(afdianConfig(settings),null);
    assert.equal((await handleMembership(post({action:'checkout'}),settings,deny,signedIn)).status,503);
    assert.equal((await handleMembership(post({action:'reconcile'}),settings,deny,signedIn)).status,503);
    assert.equal((await handleAfdianWebhook(notify(),settings)).status,404);
  }
  const res = await handleMembership(post({action:'catalog'},false),configured,deny,async()=>Response.json({offers:[]}));
  assert.deepEqual(await res.json(),{offers:[],paymentEnabled:true});
});
test('Afdian signature matches the published vector and only one matching paid annual order is accepted', async () => {
  assert.equal(signAfdian('123','abc','{"a":333}',1624339905),'a4acc28b81598b7e5d84ebdc3e91710c');
  const verify = (...list) => verifyOrder(afdianConfig(configured),order.out_trade_no, async () => orders(...list));
  for (const patch of [{status:1},{month:1},{total_amount:'19.90'},{plan_id:'other'},{remark:''},
    {product_type:1},{out_trade_no:'202612150900000002'},{redeem_id:'other'}]) {
    assert.equal(await verify({...order,...patch}),null);
  }
  assert.equal(await verify(order,order),null);
  assert.deepEqual(await verify(order),{order:order.out_trade_no,reference:order.remark});
});
test('webhook queries the merchant before applying an order and returns no private fields', async () => {
  const calls=[];
  const fetcher = async (url,options) => {
    const body=JSON.parse(options.body);
    calls.push({url,body});
    if (url.startsWith('https://afdian.com/')) return orders(order);
    return Response.json({active:true});
  };
  assert.equal((await handleAfdianWebhook(notify('invalid'),configured,fetcher)).status,404);
  assert.equal((await handleMembership(post({action:'verified_order'}),configured,deny,fetcher)).status,400);
  assert.equal(calls.length,0);
  assert.deepEqual(await (await handleAfdianWebhook(notify(),configured,fetcher)).json(),{ec:200,em:''});
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,'https://afdian.com/api/open/query-order');
  assert.deepEqual(JSON.parse(calls[0].body.params),{out_trade_no:order.out_trade_no});
  assert.equal(JSON.stringify(calls[0]).includes(paid.AFDIAN_API_TOKEN),false);
  assert.deepEqual(calls[1].body,{p_action:'verified_order',p_actor:null,p_input:{order:order.out_trade_no,reference:order.remark}});
  const unavailable = await handleAfdianWebhook(notify(),configured,async()=>Response.json({ec:400005,data:{debug:'private'}}));
  assert.equal(unavailable.status,503);
  assert.equal((await unavailable.text()).includes('private'),false);
});
test('manual order checks pass the authenticated actor and respect throttling', async () => {
  for (const blocked of [true,false]) {
    const calls=[];
    const res = await handleMembership(post({action:'order',order:order.out_trade_no,p_actor:null,reference:'spoof'}),configured,deny,
      async (url,options) => {
        if (url.endsWith('/auth/v1/user')) return signedIn();
        if (url.startsWith('https://afdian.com/')) return orders(order);
        const body=JSON.parse(options.body);
        calls.push(body);
        if (body.p_action === 'check_order') return Response.json(blocked ? {error:'too_many_attempts'} : {ok:true});
        return Response.json({active:true});
      });
    assert.equal(res.status,blocked?429:200);
    assert.deepEqual(calls[0],{p_action:'check_order',p_actor:user,p_input:{}});
    if (blocked) assert.equal(calls.length,1);
    else assert.deepEqual(calls[1],{p_action:'verified_order',p_actor:user,p_input:{order:order.out_trade_no,reference:order.remark}});
  }
});
test('only the owner can publish or retire a shared coupon, and it must stay out of public copy', async () => {
  const authorize = async () => ({id:user,url:base,key:'fixture-server-only'});
  const payload={action:'publish',title:'通用优惠',details:'仅限新用户',coupon:'FAKE-COUPON',url:'https://example.test/',endsAt:'2999-01-01'};
  for (const action of ['publish','retire']) {
    assert.equal((await handleMembership(post({...payload,action,id:user}),env,deny)).status,403);
  }
  for (const patch of [{title:'fake-coupon'},{details:payload.coupon},{url:'http://example.test'},{endsAt:'2000-01-01'}]) {
    assert.equal((await handleMembership(post({...payload,...patch}),env,authorize)).status,400);
  }
  let args;
  const res = await handleMembership(post({...payload,owner:'other'}),env,authorize,async (_,opts)=>{
    args=JSON.parse(opts.body);return Response.json({id:user});
  });
  assert.deepEqual(await res.json(),{id:user});
  assert.equal(args.p_actor,user);
  assert.equal(args.p_input.coupon,payload.coupon);
});


test('return from Afdian uses the server binding and isolates other orders on the signed first page', async () => {
  const other = {...order, out_trade_no:'202612150900000003', remark:'UP'+'A'.repeat(24)};
  for (const [list, shouldGrant] of [
    [[other, order],true], [[other],false], [[],false], [[order,order],false],
    [[{...order,month:24,total_amount:'398.00'}],false], [[{...order,remark:''}],false],
    [[{...order,status:1}],false], [[{...order,out_trade_no:'invalid'}],false],
    [[{...order,plan_id:'wrong'}],false], [[{...order,redeem_id:'coupon'}],false],
  ]) {
    const calls = [];
    const response = await handleMembership(post({action:'reconcile',reference:other.remark,order:other.out_trade_no,page:9}),
      configured,deny,async (url,opts) => {
        if (url.endsWith('/auth/v1/user')) return signedIn();
        const body = JSON.parse(opts.body);
        if (url === 'https://afdian.com/api/open/query-order') {
          calls.push('merchant');
          assert.deepEqual(JSON.parse(body.params),{page:1});
          assert.equal(body.sign,signAfdian(paid.AFDIAN_API_TOKEN,paid.AFDIAN_USER_ID,body.params,body.ts));
          return orders(...list);
        }
        assert.equal(body.p_actor,user);
        calls.push(body.p_action);
        if (body.p_action==='check_order') return Response.json({ok:true});
        if (body.p_action==='checkout') return Response.json({reference:order.remark});
        if (body.p_action==='verified_order') {
          assert.deepEqual(body.p_input,{order:order.out_trade_no,reference:order.remark});
          return Response.json({active:true,expiresAt:'2027-12-15'});
        }
        assert.equal(body.p_action,'status');
        return Response.json({active:false,expiresAt:null});
      });
    assert.equal(response.status,200);
    assert.deepEqual(calls,['check_order','checkout','merchant',shouldGrant?'verified_order':'status']);
    assert.deepEqual(await response.json(),{active:shouldGrant,expiresAt:shouldGrant?'2027-12-15':null});
  }
});

test('return lookup skips the merchant on rate limit or active membership, and fails closed on API errors', async () => {
  for (const [scenario,status] of [['limit',429],['active',200],['offline',503]]) {
    let merchantCalls = 0;
    const result = await handleMembership(post({action:'reconcile'}),configured,deny,async(url,opts)=>{
      if (url.endsWith('/auth/v1/user')) return signedIn();
      if (url.startsWith('https://afdian.com/')) {
        merchantCalls++;
        return Response.json({ec:400005,data:{debug:'private'}});
      }
      const {p_action} = JSON.parse(opts.body);
      if (p_action==='check_order') return Response.json({ok:scenario!=='limit'});
      if (p_action==='checkout') return Response.json(scenario==='active'?{error:'already_active'}:{reference:order.remark});
      if (p_action==='status') return Response.json({active:true,expiresAt:'2027-12-15'});
      throw new Error('unexpected rpc');
    });
    assert.equal(result.status,status);
    assert.equal(merchantCalls,scenario==='offline'?1:0);
    assert.doesNotMatch(await result.text(),/private/);
  }
});


const multi = {
  AFDIAN_PRODUCT_ID:'a'.repeat(32), AFDIAN_SKU_1Y:'1'.repeat(32),
  AFDIAN_SKU_2Y:'2'.repeat(32), AFDIAN_SKU_3Y:'3'.repeat(32),
};
const multiEnv = k => multi[k] ?? configured(k);
const productOrder = years => ({
  ...order, product_type:1, plan_id:multi.AFDIAN_PRODUCT_ID, month:0,
  total_amount:['199.00','298.00','398.00'][years-1],
  sku_detail:[{sku_id:String(years).repeat(32),count:1}],
});

test('product checkout links specify one unit of the exact SKU for each term', async () => {
  for (const change of [{AFDIAN_PRODUCT_ID:''},{AFDIAN_SKU_2Y:''},{AFDIAN_SKU_3Y:multi.AFDIAN_SKU_1Y}]) {
    assert.equal(afdianConfig(k=>change[k] ?? multiEnv(k)),null);
  }
  const response = await handleMembership(post({action:'checkout',years:99}),multiEnv,deny,async (url,opts)=>{
    if (url.endsWith('/user')) return signedIn();
    assert.deepEqual(JSON.parse(opts.body),{p_action:'purchase_checkout',p_actor:user,p_input:{}});
    return Response.json({reference:order.remark});
  });
  const result = await response.json();
  assert.equal(result.options.length,3);
  assert.equal(result.checkout,result.options[0].checkout);
  for (const [i,option] of result.options.entries()) {
    assert.equal(option.years,i+1);
    const link = new URL(option.checkout);
    assert.equal(link.origin+link.pathname,'https://afdian.com/order/create');
    assert.equal(link.searchParams.get('product_type'),'1');
    assert.equal(link.searchParams.get('plan_id'),multi.AFDIAN_PRODUCT_ID);
    assert.deepEqual(JSON.parse(link.searchParams.get('sku')),productOrder(i+1).sku_detail);
    assert.equal(link.searchParams.has('remark'),false);
  }
});

test('duration is derived only from a single verified SKU at the correct total', async()=>{
  const verify = candidate => verifyOrder(afdianConfig(multiEnv),order.out_trade_no,async()=>orders(candidate));
  for (const years of [1,2,3]) {
    const sample = productOrder(years);
    assert.deepEqual(await verify(sample),{order:order.out_trade_no,reference:order.remark,years});
    const sku = sample.sku_detail[0];
    for (const patch of [{sku_detail:[]},{sku_detail:[sku,sku]},{sku_detail:[{...sku,count:2}]},
      {sku_detail:[{sku_id:'unknown',count:1}]},{total_amount:'0.00'},{plan_id:'another'},{status:1},
      {redeem_id:'gift'},{remark:''},{product_type:0},{total_amount:years===1?'298.00':'199.00'}]) {
      assert.equal(await verify({...sample,...patch}),null);
    }
  }
  assert.equal(await verify({...order,month:24,total_amount:'398.00'}),null);
  assert.deepEqual(await verify(order),{order:order.out_trade_no,reference:order.remark});
});

test('manual check, return and webhook credit the term from the merchant, never the request', async()=>{
  for (const action of ['order','reconcile','webhook']) {
    let granted;
    const fetcher = async (url,opts)=>{
      if (url.endsWith('/user')) return signedIn();
      if (url.startsWith('https://afdian.com/')) return orders(productOrder(2));
      const args=JSON.parse(opts.body);
      if(args.p_action==='check_order')return Response.json({ok:true});
      if(args.p_action==='purchase_checkout')return Response.json({reference:order.remark});
      granted=args;
      return Response.json({active:true,expiresAt:'2028-12-15'});
    };
    const res = action==='webhook' ? await handleAfdianWebhook(notify(),multiEnv,fetcher)
      : await handleMembership(post({action,order:order.out_trade_no,years:3}),multiEnv,deny,fetcher);
    assert.equal(res.status,200);
    assert.deepEqual(granted,{p_action:'verified_purchase',p_actor:action==='webhook'?null:user,
      p_input:{order:order.out_trade_no,reference:order.remark,years:2}});
  }
});

const testDigest = createHash('sha256').update(order.remark).digest('hex');
const testEnv = k => k === 'AFDIAN_1Y_TEST_SHA256' ? testDigest : multiEnv(k);
const testOrder = {...productOrder(1), total_amount:'1.99'};
const otherReference = 'UP' + '2'.repeat(24);

test('test checkout quotes only the server-bound buyer, keeping other terms at full price', async()=>{
  for (const [settings,reference,prices] of [
    [multiEnv,order.remark,[199,298,398]], [testEnv,order.remark,[1.99,298,398]],
    [testEnv,otherReference,[298,398]],
  ]) {
    const response = await handleMembership(post({action:'checkout',reference:order.remark,price:1.99}),settings,deny,
      async url => url.endsWith('/user') ? signedIn() : Response.json({reference}));
    const result = await response.json();
    assert.deepEqual(result.options.map(t=>t.price),prices);
    assert.equal(result.checkout,result.options.find(t=>t.years===1)?.checkout ?? null);
    assert.ok(!JSON.stringify(result).includes(testDigest));
  }
  assert.equal(afdianConfig(k=>k==='AFDIAN_1Y_TEST_SHA256'?'invalid':multiEnv(k)),null);
});

test('1.99 is strictly limited to one paid annual SKU with the matching merchant remark', async()=>{
  const verify = (candidate,settings=testEnv) => verifyOrder(afdianConfig(settings),order.out_trade_no,async()=>orders(candidate));
  const credit = {order:order.out_trade_no,reference:order.remark,years:1};
  assert.equal(await verify(testOrder,multiEnv),null);
  assert.deepEqual(await verify(testOrder),credit);
  assert.deepEqual(await verify({...testOrder,total_amount:1.99}),credit);
  assert.deepEqual(await verify(productOrder(1)),credit);
  assert.deepEqual(await verify({...productOrder(1),remark:otherReference}),{...credit,reference:otherReference});
  for (const patch of [
    {remark:otherReference}, {remark:''}, {status:1}, {redeem_id:'gift'},
    {product_type:0,plan_id:'annual',month:12}, {plan_id:'other'},
    {sku_detail:productOrder(2).sku_detail}, {sku_detail:productOrder(3).sku_detail},
    {sku_detail:[{sku_id:multi.AFDIAN_SKU_1Y,count:2}]},
    ...['1.98','2.00','1.990','1.99 ',['1.99'],'1.99e0',199.01].map(total_amount=>({total_amount})),
  ]) assert.equal(await verify({...testOrder,...patch}),null);
});

test('test payment uses the normal idempotent purchase RPC for return, manual and notification', async()=>{
  for (const action of ['reconcile','order','webhook']) {
    const calls = [];
    const fetcher = async (url,opts)=>{
      if (url.endsWith('/user')) return signedIn();
      if (url.startsWith('https://afdian.com/')) return orders(testOrder);
      const args=JSON.parse(opts.body);
      if (args.p_action==='check_order') return Response.json({ok:true});
      if (args.p_action==='purchase_checkout') return Response.json({reference:order.remark});
      calls.push(args);
      return Response.json({active:true,expiresAt:'2027-12-16'});
    };
    const response = action==='webhook' ? await handleAfdianWebhook(notify(),testEnv,fetcher)
      : await handleMembership(post({action,order:order.out_trade_no,years:3}),testEnv,deny,fetcher);
    assert.equal(response.status,200);
    assert.deepEqual(calls,[{p_action:'verified_purchase',p_actor:action==='webhook'?null:user,
      p_input:{order:order.out_trade_no,reference:order.remark,years:1}}]);
  }
});
