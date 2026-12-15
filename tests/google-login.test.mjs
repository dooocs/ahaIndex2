import assert from 'node:assert/strict';
import test from 'node:test';
import { googleClientId, verifyGoogle, handleGoogle } from '../sql/google-login/edge.ts';
import { refresh } from '../scripts/refresh-google-keys.mjs';
const {publicKey,privateKey}=await crypto.subtle.generateKey({
  name:'RSASSA-PKCS1-v1_5',hash:'SHA-256',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),
},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',publicKey),kid:'example',use:'sig'};
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const verifier='4'.repeat(64);
const nonce=Buffer.from(await crypto.subtle.digest('SHA-256',Buffer.from(verifier))).toString('hex');
const now=Math.floor(Date.now()/1000);
const standard={iss:'https://accounts.google.com',aud:googleClientId,iat:now,exp:now+3600,sub:'12345',
  email:'EXAMPLE@gmail.com',email_verified:true,nonce};
async function signed(fields={},header={}) {
  const prefix=encode({alg:'RS256',kid:'example',...header})+'.'+encode({...standard,...fields});
  return prefix+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,Buffer.from(prefix))).toString('base64url');
}
test('Google verification requires signature, audience, issuer, fresh nonce and verified email',async()=>{
  const good=await signed();
  assert.equal((await verifyGoogle(good,verifier,[jwk])).email,'example@gmail.com');
  for (const claims of [{aud:'wrong'},{azp:'other'},{iss:'untrusted'},{exp:now-1},{iat:now-301},
    {nonce:'other'},{nbf:now+120},{email_verified:false},{email_verified:'true'},{sub:''}]) {
    await assert.rejects(verifyGoogle(await signed(claims),verifier,[jwk]));
  }
  for (const jwt of [await signed({},{alg:'none'}),await signed({},{kid:'other'}),good.slice(0,-7)+'changed']) {
    await assert.rejects(verifyGoogle(jwt,verifier,[jwk]));
  }
  assert.equal(await verifyGoogle(await signed({email:'example@other.test'}),verifier,[jwk]),null);
  assert.equal((await verifyGoogle(await signed({email:'example@corp.test',hd:'corp.test'}),verifier,[jwk])).sub,'12345');
});
test('only verified Google claims reach GoTrue, no replay and no magic link sent to browser',async()=>{
  const env=name=>({SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'private-key'})[name];
  const calls=[], used=new Set();
  const user={id:'example',email:'example@gmail.com',email_confirmed_at:new Date().toISOString()};
  const fetcher=async(url,opts)=>{
    assert.equal(opts.headers.apikey,'private-key');
    const input=JSON.parse(opts.body);
    calls.push(url);
    if (url.endsWith('_keys')) return Response.json([jwk]);
    if (url.endsWith('_consume')) {
      assert.deepEqual(input,{p_email:user.email,p_sub:'12345',p_nonce:nonce});
      if (used.has(input.p_nonce)) return Response.json(false);
      used.add(input.p_nonce);return Response.json(true);
    }
    if (url.endsWith('/generate_link')) {
      assert.deepEqual(input,{type:'magiclink',email:user.email});
      return Response.json({...user,verification_type:'signup',hashed_token:'one-use',action_link:'private'});
    }
    if (url.endsWith('/verify')) {
      assert.deepEqual(input,{type:'email',token_hash:'one-use'});
      return Response.json({access_token:'session',refresh_token:'refresh',user});
    }
    assert.ok(url.endsWith('_bind'));
    assert.deepEqual(input,{p_sub:'12345',p_user:user.id,p_email:user.email});
    return Response.json(true);
  };
  const credential=await signed();
  const login=(origin='https://www.amazingindex.com',jwt=credential)=>handleGoogle(new Request('https://example.test/login',{
    method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({credential:jwt,verifier,email:'wrong@example.test',user_id:'other'}),
  }),env,fetcher);
  assert.equal((await login('https://other.test')).status,403);
  assert.equal(calls.length,0);
  assert.equal((await login(undefined,await signed({aud:'untrusted'}))).status,401);
  assert.equal((await login(undefined,await signed({email:'someone@other.test'}))).status,403);
  const response=await login();
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{access_token:'session',refresh_token:'refresh'});
  assert.equal((await login()).status,401);
  assert.equal(calls.filter(c=>c.endsWith('/generate_link')).length,1);
});
test('key refresh sends credentials only to the pinned project and respects Google cache lifetime',async()=>{
  const fetcher=async(url,opts)=>{
    if (url.includes('googleapis.com')) {
      assert.equal(opts.headers,undefined);
      return Response.json({keys:[jwk]},{headers:{'Cache-Control':'public, max-age=3600',age:'600'}});
    }
    assert.equal(url,'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net/rest/v1/rpc/google_login_refresh');
    assert.equal(opts.redirect,'error');
    const {p_keys,p_expires}=JSON.parse(opts.body);
    assert.deepEqual(p_keys,[jwk]);assert.ok(Math.abs(Date.parse(p_expires)-Date.now()-3000000)<1000);
    return new Response(null,{status:204});
  };
  await refresh('test',fetcher);
  await assert.rejects(refresh('test',async()=>Response.json({keys:[jwk]},{headers:{'cache-control':'max-age=1',age:'10'}})));
});

test('Aliyun uses the pinned Google identity function only when its keys and client are ready',async()=>{
  const {enabledOAuthProviders,GOOGLE_WEB_ID}=await import('../src/lib/community-oauth.ts');
  assert.equal(GOOGLE_WEB_ID,googleClientId);
  const url='https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net';
  for (const [clientId,expected] of [[googleClientId,['google','github']],['other',['github']],[null,['github']]]) {
    const requests=[];
    const enabled=await enabledOAuthProviders({url,key:'test'},async (input,options)=>{
      requests.push(input);
      if(input.endsWith('/settings'))return Response.json({external_google_enabled:true,external_github_enabled:true});
      assert.deepEqual(JSON.parse(options.body),{action:'status'});
      return clientId?Response.json({clientId}):new Response(null,{status:503});
    });
    assert.deepEqual(requests,[url+'/auth/v1/settings',url+'/functions/v1/google-login']);
    assert.deepEqual(enabled.map(p=>p.id),expected);
  }
});
