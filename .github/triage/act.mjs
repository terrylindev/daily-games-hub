import { REASONS } from './reasons.mjs';

// Applies a decision to an issue and returns the state that was applied.
// The webhook emails the first comment on a rejected issue, so a rejection
// is only safe when the reason is the only comment.
export async function act(octokit, repo, number, decision) {
  const ref = { ...repo, issue_number: number };
  const review = async () => {
    await octokit.rest.issues.addLabels({ ...ref, labels: ['needs-review'] });
    return 'review';
  };
  if (decision.state === 'review') return review();
  if (decision.state === 'approve') {
    await octokit.rest.issues.update({ ...ref, state: 'closed', state_reason: 'completed' });
    return 'approve';
  }
  const body = REASONS[decision.code];
  const { data: comments } = await octokit.rest.issues.listComments({ ...ref, per_page: 100 });
  if (comments.some((c) => c.body !== body)) return review();
  if (comments.length === 0) await octokit.rest.issues.createComment({ ...ref, body });
  await octokit.rest.issues.update({ ...ref, state: 'closed', state_reason: 'not_planned' });
  return 'reject';
}
