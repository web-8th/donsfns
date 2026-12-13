import type { Page } from 'playwright';

import { SITE } from '../../scripts/env.ts';
import { signInDon } from '../browser.ts';
import type { Video } from '../types.ts';
import { NUMBER } from './quote.ts';
import { keptRow, waitForEmail } from './gmail.ts';

let gmail: Page;

export const activityVideo: Video = {
  id: 'activity',
  title: 'Activity and Settings',
  subtitle: 'Part 3 of 3',
  who: 'don',
  async prepare({ context }) {
    await signInDon(context);
    gmail = context.pages()[0] ?? (await context.newPage());
    await waitForEmail(gmail, `Signed quote ${NUMBER}`);
    return gmail;
  },
  steps: [
    {
      id: 'email',
      say: 'When a customer accepts a quote, you get an email with their signed copy attached. It looks like this.',
      zoom: 1.3,
      async run({ r }) {
        const row = keptRow(r.page);
        await r.pause(800);
        await r.click(row, { after: 3000 });
      },
    },
    {
      id: 'open-site',
      say: 'Everything your customers do also shows up on your website, in the Activity tab.',
      async run({ r }) {
        await r.page.goto(`${SITE}/invoicing/quotes`);
        await r.page.getByRole('link', { name: 'New Quote' }).waitFor();
        await r.pause(800);
        await r.click(r.page.getByRole('link', { name: /^Activity/ }), { after: 1500 });
      },
    },
    {
      id: 'badge',
      say: 'The number on the tab tells you how many things are new. The newest is always at the top.',
      zoom: 1.4,
      async run({ r }) {
        await r.moveTo(r.page.getByRole('link', { name: /^Activity/ }));
        await r.pause(1500);
        await r.moveTo(r.page.getByText('Quote accepted').first());
        await r.pause(1000);
      },
    },
    {
      id: 'items',
      say: 'Here, Sarah accepted her quote, and you can see who signed it. Below that, Linda asked for a change. She wants the gate moved.',
      zoom: 1.3,
      async run({ r }) {
        await r.moveTo(r.page.getByText('Signed by Sarah Thompson'));
        await r.pause(2500);
        await r.moveTo(r.page.getByText('Changes requested').first());
        await r.pause(2500);
      },
    },
    {
      id: 'open-item',
      say: 'Click on any of them to open that quote. Close it with the X when you are done.',
      async run({ r }) {
        await r.click(r.page.getByText('Changes requested').first(), { after: 3000 });
        const close = r.page
          .getByRole('dialog')
          .getByRole('button', { name: /close/i })
          .first();
        await r.click(close, { after: 1200 });
      },
    },
    {
      id: 'mark-read',
      say: "Once you've seen them all, click Mark all read.",
      zoom: 1.5,
      async run({ r }) {
        const button = r.page.getByRole('button', { name: 'Mark all read' });
        if (await button.isVisible()) await r.click(button, { after: 1500 });
      },
    },
    {
      id: 'settings',
      say: 'Last, the Settings tab. This is where your business details live.',
      async run({ r }) {
        await r.click(r.page.getByRole('link', { name: 'Settings', exact: true }), {
          after: 1500,
        });
      },
    },
    {
      id: 'fields',
      say: 'Your GST number goes on every quote and invoice. The e-Transfer email is where customers send their deposits. Your phone and email show on everything you send.',
      zoom: 1.4,
      async run({ r }) {
        for (const label of [
          'GST number',
          'e-Transfer email',
          'Business phone',
          'Business email',
        ]) {
          await r.moveTo(r.page.getByLabel(label, { exact: true }));
          await r.pause(1800);
        }
      },
    },
    {
      id: 'notify',
      say: 'This switch turns those emails about your quotes on or off. Either way, everything still shows in the Activity tab.',
      zoom: 1.5,
      async run({ r }) {
        await r.moveTo(r.page.getByRole('switch'));
        await r.pause(3000);
      },
    },
    {
      id: 'save',
      say: 'If anything changes, like a new phone number, type it in and click Save Settings.',
      zoom: 1.4,
      async run({ r }) {
        await r.type(
          r.page.getByLabel('Business phone', { exact: true }),
          '(250) 555-0199',
          {
            clear: true,
          }
        );
        await r.click(r.page.getByRole('button', { name: 'Save Settings' }), {
          after: 2000,
        });
      },
    },
    {
      id: 'outro',
      say: "That's it, Don. Make the quote, send it, and your customer can accept it online. Watch the Activity tab to see what they do.",
      async run({ r }) {
        await r.moveTo({ x: 720, y: 300 });
        await r.pause(2500);
      },
    },
  ],
};
