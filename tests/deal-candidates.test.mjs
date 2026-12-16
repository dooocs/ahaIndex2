import { test } from 'node:test';
import assert from 'node:assert/strict';
import {candidateItems,toCsv} from '../src/lib/deal-candidates.ts';
import {currentResources} from '../src/lib/free-resources.ts';
const now=Date.now();
const c={group:'api',id:'abcdef0123456789abcdef01',name:'Some API',use:'数据查询',quota:'每天 30 次',cycle:'按天',domain:'some.test',source:'index',check:'检查额度',summary:'',url:'https://github.com/ripienaar/free-for-dev/blob/master/README.md#L1',until:now+86400000};
const snap={version:1,checkedAt:new Date(now).toISOString(), offers:[], candidates:[c]};
test('candidates are never offers, and cannot extend the review window',()=>{
  assert.deepEqual(currentResources(snap,now),[]);
  assert.equal(candidateItems(snap,'free',now).length,1);
  assert.equal(candidateItems(snap,'free',now-1).length,0);
  assert.equal(candidateItems(snap,'free',c.until).length,0);
  assert.equal(candidateItems(snap,'deals',now).length,0);
  assert.equal(candidateItems(undefined,'free',now).length,0);
  assert.equal(candidateItems({...snap,candidates:[c,c]},'free',now).length,1);
});
test('reject forged links and untrusted display fields, and strip private data',()=>{
  for(const patch of [{url:'https://other.test/'},{source:'issuer'},{name:'<svg>'},{url:'javascript:alert(1)'},{id:'../'},{summary:'</script>'},{url:'https://github.com/example/README.md#L12'}]){
    assert.equal(candidateItems({...snap,candidates:[{...c,...patch}]},'free',now).length,0);
  }
  assert.ok(!('internal' in candidateItems({...snap,candidates:[{...c,internal:'notes'}]},'free',now)[0]));
});
test('CSV escapes spreadsheet formulae and quotes',()=>{
  assert.equal(toCsv([['=1+2','a"b','可用']]),String.fromCharCode(65279)+`"'=1+2","a""b","可用"`);
});
