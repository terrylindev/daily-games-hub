import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSuggestion } from './parse.mjs';

const BODY = '\n**Name:** Genshillion\n**URL:** https://genshillion.app\n**Category:** gaming\n**Tags:** trivia, daily game, quiz\n\n**Description:**\nFree daily Genshin Impact trivia: seven prompts a day.\n';

test('parses a form-created issue body', () => {
  assert.deepEqual(parseSuggestion(BODY), {
    name: 'Genshillion', url: 'https://genshillion.app', category: 'gaming',
    tags: ['trivia', 'daily game', 'quiz'],
    description: 'Free daily Genshin Impact trivia: seven prompts a day.',
  });
});

test('category is the first word, lower case, as in the webhook', () => {
  const s = parseSuggestion(BODY.replace('gaming', 'Daily logic / puzzle'));
  assert.equal(s.category, 'daily');
});

test('an empty body gives empty fields', () => {
  assert.deepEqual(parseSuggestion(''), { name: '', url: '', category: '', tags: [], description: '' });
});
