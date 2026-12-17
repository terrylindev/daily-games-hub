// The site creates every suggestion issue with the owner's token, so the owner is
// the author and GitHub emails them on each close. This removes the owner's
// subscription to one issue. The token needs only the "notifications" scope.
const MUTATION = `mutation($id: ID!) {
  updateSubscription(input: { subscribableId: $id, state: UNSUBSCRIBED }) {
    subscribable { viewerSubscription }
  }
}`;

// Returns true when GitHub accepted the change, false in every other case.
export async function unsubscribe(nodeId, token, fetchFn = fetch) {
  try {
    const res = await fetchFn('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query: MUTATION, variables: { id: nodeId } }),
    });
    if (!res.ok) return false;
    return !(await res.json()).errors;
  } catch {
    return false;
  }
}
