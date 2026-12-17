// Suggestion triage. Three commands, run in this order by the workflow:
//   select  - list open suggestions and run the provable checks (needs GITHUB_TOKEN)
//   render  - open each remaining URL in a headless browser (no secrets)
//   decide  - ask the model, then close or label the issues (needs GITHUB_TOKEN, GEMINI_API_KEY)
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseSuggestion } from './parse.mjs';
import { CATEGORIES, staticCheck, findOlderDuplicate, findLookalike, classifyRender, siteDuplicate } from './checks.mjs';
import { judge, QuotaError } from './judge.mjs';
import { act } from './act.mjs';
import { unsubscribe } from './subscription.mjs';

const env = process.env;
const [owner, repo] = (env.GITHUB_REPOSITORY || '/').split('/');
const repoRef = { owner, repo };
const WORK = 'work';
// The Gemini free tier allows 15 requests per minute. One call per 4.5 s stays under it.
const JUDGE_GAP_MS = 4500;
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

async function newOctokit() {
  const { Octokit } = await import('@octokit/rest');
  return new Octokit({ auth: env.GITHUB_TOKEN });
}

async function select() {
  const gh = await newOctokit();
  const issues = await gh.paginate(gh.rest.issues.listForRepo, {
    ...repoRef, state: 'open', labels: 'game-suggestion', sort: 'created', direction: 'asc', per_page: 100,
  });
  const all = issues.filter((i) => !i.pull_request).map((i) => ({
    number: i.number, nodeId: i.node_id, labels: i.labels.map((l) => l.name),
    suggestion: parseSuggestion(i.body || ''),
  }));
  const limit = Number(env.TRIAGE_BATCH_LIMIT || 10);
  const batch = all.filter((i) => !i.labels.includes('needs-review')).slice(0, limit);
  const queue = [];
  for (const item of batch) {
    let decision = null;
    const code = staticCheck(item.suggestion);
    if (code) decision = { state: 'reject', code };
    else if (!CATEGORIES.includes(item.suggestion.category)) decision = { state: 'review', code: 'bad_category' };
    else if (findOlderDuplicate(item, all)) decision = { state: 'reject', code: 'duplicate' };
    else {
      const onSite = await siteDuplicate(env.SITE_URL, item.suggestion);
      if (onSite === null) decision = { state: 'skip', code: 'site_check_failed' };
      else if (onSite) decision = { state: 'reject', code: 'duplicate' };
    }
    queue.push({ ...item, lookalike: findLookalike(item, all), decision });
  }
  await mkdir(WORK, { recursive: true });
  await writeFile(`${WORK}/queue.json`, JSON.stringify(queue));
  console.log(`selected ${queue.length} of ${all.length} open suggestions`);
}

async function render() {
  const { chromium } = await import('playwright');
  const { renderPage } = await import('./render.mjs');
  const queue = await readJson(`${WORK}/queue.json`);
  const browser = await chromium.launch();
  try {
    for (const item of queue.filter((i) => !i.decision)) {
      const result = await renderPage(browser, item.suggestion.url);
      await writeFile(`${WORK}/render-${item.number}.json`, JSON.stringify(result));
      console.log(`#${item.number} ${result.outcome} ${result.status}`);
    }
  } finally {
    await browser.close();
  }
}

async function decideOne(item) {
  if (item.decision) return item.decision;
  const page = await readJson(`${WORK}/render-${item.number}.json`);
  const blocked = classifyRender(page);
  if (blocked === 'dead_link') return { state: 'reject', code: 'dead_link' };
  if (blocked === 'review') return { state: 'review', code: 'render_blocked' };
  await sleep(JUDGE_GAP_MS);
  const v = await judge(item.suggestion, page, { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL });
  if (v.verdict === 'reject') return { state: 'reject', code: v.code };
  if (v.verdict === 'review') return { state: 'review', code: 'model_unsure' };
  return item.lookalike
    ? { state: 'review', code: `lookalike_of_${item.lookalike}` }
    : { state: 'approve', code: '' };
}

async function decide() {
  const live = env.TRIAGE_MODE === 'live';
  const queue = await readJson(`${WORK}/queue.json`);
  const expected = await readJson('expected.json');
  const gh = live ? await newOctokit() : null;
  const rows = [], approved = [], notes = [];
  let unsubscribeFailures = 0;
  for (const item of queue) {
    let d;
    try {
      d = await decideOne(item);
    } catch (e) {
      if (!(e instanceof QuotaError)) throw e;
      notes.push(`Stopped early: ${e.message}. The remaining issues wait for the next run.`);
      break;
    }
    let state = d.state;
    if (live && state !== 'skip') {
      // Stop the close email to the issue author before the issue changes.
      if (env.NOTIFICATIONS_TOKEN && d.state !== 'review' && !(await unsubscribe(item.nodeId, env.NOTIFICATIONS_TOKEN))) {
        unsubscribeFailures++;
      }
      state = await act(gh, repoRef, item.number, d);
    }
    const want = expected[item.number];
    const check = want ? (want === state ? 'match' : `MISMATCH (${want})`) : '';
    rows.push(`| #${item.number} | ${item.suggestion.name.replace(/\|/g, ' ')} | ${state} | ${d.code || ''} | ${check} |`);
    if (live && state === 'approve') {
      approved.push(item);
      await sleep(60000); // each approval starts a Vercel deployment
    }
  }
  for (const item of approved) {
    if (!(await siteDuplicate(env.SITE_URL, item.suggestion))) {
      notes.push(`Warning: #${item.number} was approved but is not on the site. Look at the webhook deliveries.`);
    }
  }
  if (unsubscribeFailures) {
    notes.push(`Warning: could not unsubscribe from ${unsubscribeFailures} issues. Look at the NOTIFICATIONS_TOKEN secret and its "notifications" scope.`);
  }
  const mismatches = rows.filter((r) => r.includes('MISMATCH')).length;
  const summary = [
    `## Triage (${live ? 'live' : 'dry'})`, '',
    '| Issue | Name | Decision | Code | Expected |', '|---|---|---|---|---|', ...rows, '',
    `Mismatches with expected.json: ${mismatches}`, ...notes, '',
  ].join('\n');
  console.log(summary);
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, summary);
}

const commands = { select, render, decide };
const run = commands[process.argv[2]];
if (!run) {
  console.error('usage: node main.mjs select|render|decide');
  process.exit(2);
}
await run();
