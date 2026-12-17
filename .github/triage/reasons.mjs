// Fixed rejection texts. The webhook emails this text to the submitter,
// so no model-written text is allowed here.
const TAIL = ' You can submit the game again if this changes.';

export const REASONS = {
  missing_fields: 'The suggestion has no name, URL, category, or description.' + TAIL,
  invalid_url: 'The URL is not a public HTTPS address.' + TAIL,
  dead_link: 'The URL did not load (address not found, or a 404 page).' + TAIL,
  duplicate: 'This game is already on the site, or an earlier suggestion has the same URL.',
  not_daily: 'The game has no puzzle or challenge that changes each day.' + TAIL,
  needs_payment_or_account: 'The game needs payment or an account before play.' + TAIL,
  app_only: 'The page only links to an app store. The site lists games that play in the browser.' + TAIL,
  low_quality: 'The game did not meet the quality bar for the site.' + TAIL,
  disallowed_content: 'The site does not list this type of content.',
};
