// Turns a suggestion issue body into a suggestion object.
// The patterns match app/webhook/route.ts, so both read an issue the same way.
const field = (body, label) => {
  const m = body.match(new RegExp(`\\*\\*${label}:\\*\\* (.*?)(\\n|$)`));
  return m ? m[1].trim() : '';
};

export function parseSuggestion(body = '') {
  const text = body.replace(/\r\n/g, '\n');
  const desc = text.match(/\*\*Description:\*\*\n([\s\S]*?)(\n\n|$)/);
  return {
    name: field(text, 'Name'),
    url: field(text, 'URL'),
    category: field(text, 'Category').toLowerCase().split(' ')[0],
    tags: field(text, 'Tags').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
    description: desc ? desc[1].trim() : '',
  };
}
