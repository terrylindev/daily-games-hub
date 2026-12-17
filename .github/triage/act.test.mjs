import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from './act.mjs';
import { REASONS } from './reasons.mjs';

function fake(comments = []) {
  const calls = [];
  const rec = (name) => async (args) => { calls.push([name, args]); return { data: comments }; };
  return { calls, rest: { issues: {
    listComments: rec('list'), createComment: rec('comment'), update: rec('update'), addLabels: rec('label'),
  } } };
}
const repo = { owner: 'o', repo: 'r' };
const names = (o) => o.calls.map((c) => c[0]);

test('approve closes as completed with no comment', async () => {
  const o = fake();
  assert.equal(await act(o, repo, 1, { state: 'approve', code: null }), 'approve');
  assert.deepEqual(names(o), ['update']);
  assert.equal(o.calls[0][1].state_reason, 'completed');
});

test('reject posts one comment, then closes as not planned', async () => {
  const o = fake();
  assert.equal(await act(o, repo, 1, { state: 'reject', code: 'dead_link' }), 'reject');
  assert.deepEqual(names(o), ['list', 'comment', 'update']);
  assert.equal(o.calls[1][1].body, REASONS.dead_link);
  assert.equal(o.calls[2][1].state_reason, 'not_planned');
});

test('reject does not repeat its own comment', async () => {
  const o = fake([{ body: REASONS.dead_link }]);
  await act(o, repo, 1, { state: 'reject', code: 'dead_link' });
  assert.deepEqual(names(o), ['list', 'update']);
});

test('reject becomes review when a person already commented', async () => {
  const o = fake([{ body: 'hello' }]);
  assert.equal(await act(o, repo, 1, { state: 'reject', code: 'dead_link' }), 'review');
  assert.deepEqual(names(o), ['list', 'label']);
});

test('review adds the label', async () => {
  const o = fake();
  await act(o, repo, 1, { state: 'review', code: 'model_unsure' });
  assert.deepEqual(o.calls[0][1].labels, ['needs-review']);
});
