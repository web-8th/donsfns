import type { Locator, Page } from 'playwright';

import { demo } from '../../scripts/env.ts';
import { KEEP } from '../browser.ts';

// The inbox is shown with every row blurred (see browser.ts) except the one email the
// video is about, matched by sender and subject. If it isn't in the main inbox list
// (another Gmail tab, say), an exact search for it is used instead, blurred the same way.
const INBOX = 'https://mail.google.com/mail/u/0/#inbox';

function exactSearch(subject: string, not?: string) {
  const from = demo().app.FROM_EMAIL || 'donsfences@web8th.com';
  const q = `from:(${from}) subject:("${subject}")${not ? ` -subject:(${not})` : ''} newer_than:1d`;
  return `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(q)}`;
}

/** The un-blurred row, once waitForEmail has found it. */
export const keptRow = (page: Page) => page.locator(`tr.zA[${KEEP}]`).first();

/**
 * Stops everything unless every email row (except the kept one) and the sidebar are
 * really blurred, as rendered. Never record or screenshot Gmail without passing this.
 */
export async function assertBlurred(page: Page) {
  // No named helpers inside: tsx would wrap them in a __name() the page doesn't have
  const bad = await page.evaluate(
    (keep) =>
      [
        ...[...document.querySelectorAll('tr.zA')].filter((r) => !r.hasAttribute(keep)),
        ...document.querySelectorAll('[role="navigation"], [role="tablist"]'),
      ].filter((el) => !getComputedStyle(el).filter.includes('blur')).length,
    KEEP
  );
  if (bad) {
    await page.goto('about:blank');
    throw new Error(`Privacy blur is not working (${bad} parts unblurred). Stopped.`);
  }
}

async function findRow(page: Page, url: string, subject: string, not?: string) {
  await page.goto(url);
  if (!page.url().startsWith('https://mail.google.com/')) {
    throw new Error('This Gmail profile is not signed in. Run: pnpm gmail-login <who>');
  }
  await page
    .locator('tr.zA')
    .first()
    .waitFor({ timeout: 15_000 })
    .catch(() => {});
  await assertBlurred(page);
  let row: Locator = page
    .locator('tr.zA')
    .filter({ hasText: "Don's Fences" })
    .filter({ hasText: subject });
  if (not) row = row.filter({ hasNotText: not });
  if (!(await row.count())) return null;
  await row.first().evaluate((el, keep) => el.setAttribute(keep, ''), KEEP);
  await keepMarked(page, subject, not);
  return keptRow(page);
}

/**
 * Gmail redraws the list (when an email is read, say), which drops the mark and blurs
 * the row again. This re-marks rows from the same sender with this subject, nothing
 * else, whenever the page changes. Plain-text script for the same tsx reason as in
 * browser.ts.
 */
async function keepMarked(page: Page, subject: string, not?: string) {
  await page.evaluate(`(() => {
    const keep = ${JSON.stringify(KEEP)};
    const subject = ${JSON.stringify(subject)};
    const not = ${JSON.stringify(not ?? null)};
    if (window.__tutorialKeeper) window.__tutorialKeeper.disconnect();
    function mark() {
      for (const r of document.querySelectorAll('tr.zA:not([' + keep + '])')) {
        const t = r.innerText;
        if (t.includes("Don's Fences") && t.includes(subject) && !(not && t.includes(not))) {
          r.setAttribute(keep, '');
        }
      }
    }
    window.__tutorialKeeper = new MutationObserver(mark);
    window.__tutorialKeeper.observe(document.body, { childList: true, subtree: true });
    mark();
  })()`);
}

/**
 * Shows the inbox with only this email readable, waiting (and reloading) until it
 * arrives. `not` excludes a word, to tell "Quote X" from "Quote X accepted".
 */
export async function waitForEmail(
  page: Page,
  subject: string,
  opts: { not?: string; timeoutMs?: number } = {}
) {
  const end = Date.now() + (opts.timeoutMs ?? 180_000);
  while (Date.now() < end) {
    const row =
      (await findRow(page, INBOX, subject, opts.not)) ??
      (await findRow(page, exactSearch(subject, opts.not), subject, opts.not));
    if (row) return row;
    await page.waitForTimeout(5000);
  }
  throw new Error(`The email "${subject}" did not arrive`);
}
