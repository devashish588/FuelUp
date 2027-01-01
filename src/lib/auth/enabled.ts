/**
 * Accounts need Clerk keys. Without them FuelUp still runs in full on local
 * data; sign-in and sync are switched off. Fixed at build time, so it is the
 * same on the server and in the browser.
 */
export const ACCOUNTS_ENABLED = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
