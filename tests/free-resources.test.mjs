import test from 'node:test';
import assert from 'node:assert/strict';
import { currentResources } from '../src/lib/free-resources.ts';

const checkedAt = '2026-12-16T08:00:00+08:00';
const now = Date.parse(checkedAt);
const offer = { id:'demo', group:'api', name:'测试', use:'翻译', amount:'1 万', unit:'字', cycle:'每月',
  limit:'共享', need:'实名', main:'暂停', risk:'wait', region:'杭州', steps:['开通'], warning:'注意用量',
  url:'https://help.aliyun.com/free', evidence:'https://help.aliyun.com/region',
  identity:'https://help.aliyun.com/account', scope:'CN-mainland', verification:'official-terms',
  reviewedAt:checkedAt, validUntil:new Date(now + 30 * 3600000).toISOString() };
const catalog = { version:1, checkedAt, offers:[offer] };

test('public free resources require official eligibility, region and quota evidence', () => {
  assert.deepEqual(currentResources(catalog, now),[offer]);
  for (const change of [{scope:'global'}, {identity:null}, {evidence:'https://cloud.tencent.com.invalid/china'},
    {url:'javascript:alert(1)'}, {verification:'preview'}, {group:'edu'}, {steps:[]}, {limit:''},
    {reviewedAt:'bad'}, {validUntil:new Date(now + 31 * 3600000).toISOString()}]) {
    assert.deepEqual(currentResources({...catalog,offers:[{...offer,...change}]}, now),[]);
  }
  assert.deepEqual(currentResources(undefined,now),[]);
  assert.deepEqual(currentResources({...catalog,version:2}, now),[]);
  assert.deepEqual(currentResources({...catalog,offers:[null,offer,offer]}, now),[offer]);
});

test('skip future evidence and enforce original expiration even when the catalog is fresh', () => {
  const end = Date.parse(offer.validUntil);
  assert.deepEqual(currentResources(catalog,now-1),[]);
  assert.deepEqual(currentResources(catalog,end-1),[offer]);
  assert.deepEqual(currentResources({...catalog,checkedAt:new Date(end-1).toISOString()},end),[]);
});
