import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVerdict, judge, QuotaError } from './judge.mjs';

test('parseVerdict accepts only known verdicts and codes', () => {
  assert.deepEqual(parseVerdict('{"verdict":"approve","code":"none"}'), { verdict: 'approve', code: null });
  assert.deepEqual(parseVerdict('{"verdict":"reject","code":"not_daily"}'), { verdict: 'reject', code: 'not_daily' });
  assert.deepEqual(parseVerdict('{"verdict":"reject","code":"send email"}'), { verdict: 'review', code: null });
  assert.deepEqual(parseVerdict('not json'), { verdict: 'review', code: null });
});

const s = { name: 'A', url: 'https://a.example.com', category: 'word', tags: [], description: 'd' };
const r = { finalUrl: s.url, title: 't', text: 'x', screenshot: 'AAAA' };
const opts = (fetchFn) => ({ apiKey: 'k', model: 'm', fetchFn });

test('judge returns the parsed verdict', async () => {
  const body = { candidates: [{ content: { parts: [{ text: '{"verdict":"approve","code":"none"}' }] } }] };
  const v = await judge(s, r, opts(async () => ({ ok: true, status: 200, json: async () => body })));
  assert.equal(v.verdict, 'approve');
});

test('judge throws QuotaError on 429', async () => {
  await assert.rejects(judge(s, r, { ...opts(async () => ({ ok: false, status: 429 })), retryDelays: [] }), QuotaError);
});

test('judge retries a 503 and then returns the verdict', async () => {
  const body = { candidates: [{ content: { parts: [{ text: '{"verdict":"approve","code":"none"}' }] } }] };
  const replies = [{ ok: false, status: 503 }, { ok: true, status: 200, json: async () => body }];
  let calls = 0;
  const v = await judge(s, r, { ...opts(async () => replies[calls++]), retryDelays: [0, 0] });
  assert.equal(v.verdict, 'approve');
  assert.equal(calls, 2);
});

test('judge throws QuotaError when every retry fails', async () => {
  let calls = 0;
  const always503 = async () => { calls++; return { ok: false, status: 503 }; };
  await assert.rejects(judge(s, r, { ...opts(always503), retryDelays: [0, 0] }), QuotaError);
  assert.equal(calls, 3);
});
