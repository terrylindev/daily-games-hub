import test from 'node:test';
import assert from 'node:assert/strict';
import { unsubscribe } from './subscription.mjs';

test('unsubscribe sends the mutation with the issue node id', async () => {
  let sent;
  const fetchFn = async (url, init) => { sent = { url, init }; return { ok: true, json: async () => ({ data: {} }) }; };
  assert.equal(await unsubscribe('NODE1', 'tok', fetchFn), true);
  assert.equal(sent.url, 'https://api.github.com/graphql');
  assert.equal(sent.init.headers.authorization, 'Bearer tok');
  const body = JSON.parse(sent.init.body);
  assert.match(body.query, /updateSubscription/);
  assert.match(body.query, /UNSUBSCRIBED/);
  assert.deepEqual(body.variables, { id: 'NODE1' });
});

test('unsubscribe returns false on an HTTP error, a GraphQL error, or a network error', async () => {
  assert.equal(await unsubscribe('N', 't', async () => ({ ok: false, json: async () => ({}) })), false);
  assert.equal(await unsubscribe('N', 't', async () => ({ ok: true, json: async () => ({ errors: [{ type: 'INSUFFICIENT_SCOPES' }] }) })), false);
  assert.equal(await unsubscribe('N', 't', async () => { throw new Error('network'); }), false);
});
