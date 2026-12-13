// Shows exactly what the recorder would show in a Gmail profile, without recording:
// opens the same exact search and saves a screenshot to check for anything private.
//   pnpm check-gmail client|don [out.png]
import { resolve } from 'node:path';

import { openBrowser, type Who } from '../record/browser.ts';
import { assertBlurred, waitForEmail } from '../record/videos/gmail.ts';
import { NUMBER } from '../record/videos/quote.ts';

const who = process.argv[2] as Who;
const SUBJECTS: Record<Who, string> = {
  client: `Quote ${NUMBER}`,
  don: `Signed quote ${NUMBER}`,
};
if (!SUBJECTS[who]) {
  console.error('Usage: pnpm check-gmail client|don [out.png]');
  process.exit(1);
}
const out = resolve(process.argv[3] ?? `gmail-${who}.png`);

const context = await openBrowser(who);
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await waitForEmail(page, SUBJECTS[who], {
    not: who === 'client' ? 'accepted' : undefined,
    timeoutMs: 30_000,
  });
  await page.waitForTimeout(1500);
  await assertBlurred(page);
  await page.screenshot({ path: out });
  console.log(`Saved ${out}`);
} finally {
  await context.close();
}
