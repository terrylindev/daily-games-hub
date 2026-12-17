import test from 'node:test';
import assert from 'node:assert/strict';
import { staticCheck, findOlderDuplicate, findLookalike, classifyRender, siteDuplicate } from './checks.mjs';

const ok = { name: 'A', url: 'https://a.example.com', category: 'word', tags: [], description: 'd' };
const item = (number, over) => ({ number, suggestion: { ...ok, ...over } });

test('staticCheck', () => {
  assert.equal(staticCheck(ok), null);
  assert.equal(staticCheck({ ...ok, description: '' }), 'missing_fields');
  assert.equal(staticCheck({ ...ok, url: 'http://a.example.com' }), 'invalid_url');
  assert.equal(staticCheck({ ...ok, url: 'https://127.0.0.1/x' }), 'invalid_url');
  assert.equal(staticCheck({ ...ok, url: 'https://localhost/x' }), 'invalid_url');
  assert.equal(staticCheck({ ...ok, url: 'not a url' }), 'invalid_url');
});

test('findOlderDuplicate ignores protocol, www and trailing slash', () => {
  const all = [item(3, { url: 'https://x.com' }), item(5, { url: 'https://www.X.com/' })];
  assert.equal(findOlderDuplicate(all[1], all), 3);
  assert.equal(findOlderDuplicate(all[0], all), null);
});

test('findLookalike finds a template description', () => {
  const a = item(478, { url: 'https://g.app', description: 'Free daily Genshin Impact trivia: seven prompts a day, 25 seconds each, rarer answers score more.' });
  const b = item(474, { url: 'https://f.app', description: 'Free daily Fortnite reverse-trivia: 7 prompts, 25 seconds each, rarer answers score more.' });
  const c = item(473, { url: 'https://m.app', description: 'Fill a daily 4x4 grid with digits 1 to 4.' });
  assert.equal(findLookalike(a, [a, b, c]), 474);
  assert.equal(findLookalike(c, [a, b, c]), null);
});

test('classifyRender', () => {
  const r = { outcome: 'ok', status: 200, title: 'Game', text: 'Play today' };
  assert.equal(classifyRender(r), null);
  assert.equal(classifyRender({ ...r, status: 404 }), 'dead_link');
  assert.equal(classifyRender({ ...r, outcome: 'dns', status: 0 }), 'dead_link');
  assert.equal(classifyRender({ ...r, status: 403 }), 'review');
  assert.equal(classifyRender({ ...r, outcome: 'error', status: 0 }), 'review');
  assert.equal(classifyRender({ ...r, title: 'Just a moment...' }), 'review');
});

test('siteDuplicate reads existingGame only', async () => {
  const reply = (body, okFlag = true) => async () => ({ ok: okFlag, status: okFlag ? 200 : 500, json: async () => body });
  assert.equal(await siteDuplicate('https://s', ok, reply({ exists: true, existingGame: null })), false);
  assert.equal(await siteDuplicate('https://s', ok, reply({ exists: true, existingGame: { id: 'a' } })), true);
  assert.equal(await siteDuplicate('https://s', ok, reply({}, false)), null);
});
