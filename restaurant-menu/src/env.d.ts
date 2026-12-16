/**
 * Set when the app is built: true for the page that runs inside Claude, false for the site
 * the owner hosts. Code and wording that only matter inside Claude sit behind it, so the
 * hosted site ships none of it.
 */
declare const __CLOUD__: boolean;
