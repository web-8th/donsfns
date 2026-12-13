// Browser setup for recording: real Chrome with a saved profile per person (so the demo
// Gmail stays signed in), Don signed in to the demo app, and a fixed page size.
import { resolve } from 'node:path';

import { createServerClient } from '@supabase/ssr';
import { chromium, type BrowserContext } from 'playwright';

import { demo, SITE, TUTORIAL } from '../scripts/env.ts';

export const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export type Who = 'client' | 'don';
export const profileDir = (who: Who) => resolve(TUTORIAL, '.profiles', who);

// The page is laid out at 1440x810 and captured at 2x (2880x1620), so the 1920x1080
// video can zoom in to 1.5x and stay sharp. 1440 wide also makes the text larger.
export const VIEW = { width: 1440, height: 810 };
export const SCALE = 2;

// On Gmail everything private is blurred from the first paint: every email row, the
// folder and label list, the side panel and the account button. The one email the video
// is about gets data-tutorial-keep (see videos/gmail.ts) once matched by its subject; if
// Gmail redraws the list, the attribute is gone and that row is blurred again.
export const KEEP = 'data-tutorial-keep';
const GMAIL_PRIVACY_CSS = `
  tr.zA:not([${KEEP}]) { filter: blur(9px) !important; }
  [role="navigation"], [role="complementary"], [aria-label="Side panel"], [role="tablist"],
  a[aria-label^="Google Account"] { filter: blur(8px) !important; }
`;

export async function openBrowser(who: Who): Promise<BrowserContext> {
  const context = await launch(who);
  // Plain-text script: tsx rewrites functions passed to the page with a helper the page
  // doesn't have, which made the blur silently fail. Re-adds the style if Gmail drops it.
  await context.addInitScript({
    content: `(() => {
      if (location.hostname !== 'mail.google.com') return;
      const css = ${JSON.stringify(GMAIL_PRIVACY_CSS)};
      function ensure() {
        const root = document.head || document.documentElement;
        if (root && !document.getElementById('tutorial-privacy')) {
          const s = document.createElement('style');
          s.id = 'tutorial-privacy';
          s.textContent = css;
          root.appendChild(s);
        }
      }
      ensure();
      new MutationObserver(ensure).observe(document, { childList: true, subtree: true });
    })();`,
  });
  return context;
}

function launch(who: Who) {
  return chromium.launchPersistentContext(profileDir(who), {
    executablePath: CHROME,
    headless: false,
    // Gmail's Content-Security-Policy blocks injected styles, which would leave the
    // privacy blur off. videos/gmail.ts also checks the blur before anything is shown.
    bypassCSP: true,
    viewport: VIEW,
    deviceScaleFactor: SCALE,
    locale: 'en-CA',
    timezoneId: 'America/Vancouver',
    colorScheme: 'light',
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      `--window-size=${VIEW.width + 40},${VIEW.height + 160}`,
      // Keep painting frames when the window is behind others
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--hide-crash-restore-bubble',
    ],
  });
}

/** Signs Don in to the demo app by setting the session cookies @supabase/ssr reads. */
export async function signInDon(context: BrowserContext) {
  const d = demo();
  const jar: { name: string; value: string }[] = [];
  const supabase = createServerClient(d.supabaseUrl, d.publishableKey, {
    cookies: {
      getAll: () => jar,
      setAll: (list) => {
        for (const c of list) {
          const i = jar.findIndex((j) => j.name === c.name);
          if (i >= 0) jar.splice(i, 1);
          if (c.value) jar.push({ name: c.name, value: c.value });
        }
      },
    },
  });
  const { error } = await supabase.auth.signInWithPassword({
    email: d.loginEmail,
    password: d.loginPassword,
  });
  if (error) throw new Error(`Demo sign-in failed: ${error.message}`);
  await context.addCookies(
    jar.map((c) => ({ ...c, url: SITE, sameSite: 'Lax' as const }))
  );
}
