import type { Page } from 'playwright';

import type { Video } from '../types.ts';
import { NUMBER } from './quote.ts';
import { keptRow, waitForEmail } from './gmail.ts';

// Subjects of the two emails Sarah gets (Gmail only ever shows these)
const QUOTE_EMAIL = `Quote ${NUMBER}`;
const SIGNED_EMAIL = `Quote ${NUMBER} accepted`;
let gmail: Page;
let quotePage: Page;

export const clientVideo: Video = {
  id: 'client',
  title: 'What your customer sees',
  subtitle: 'Part 2 of 3',
  who: 'client',
  async prepare({ context }) {
    gmail = context.pages()[0] ?? (await context.newPage());
    await waitForEmail(gmail, QUOTE_EMAIL, { not: 'accepted' });
    return gmail;
  },
  steps: [
    {
      id: 'inbox',
      say: "Now let's see what your customer gets. This is Sarah's email inbox, and here is the quote you just sent her.",
      zoom: 1.3,
      async run({ r }) {
        await r.pause(1000);
        await r.moveTo(keptRow(r.page));
        await r.pause(1500);
      },
    },
    {
      id: 'open',
      say: "She clicks on it to open it. It comes from Don's Fences and Services.",
      zoom: 1.2,
      async run({ r }) {
        await r.click(keptRow(r.page), {
          after: 2500,
        });
      },
    },
    {
      id: 'email',
      say: 'The email shows the total, the deposit, and the date the quote is good until. The quote is attached as a PDF as well.',
      zoom: 1.3,
      async run({ r }) {
        await r.moveTo(
          r.page.locator('p', { hasText: /Don has sent you a quote for/ }).last()
        );
        await r.pause(2500);
        await r.moveTo(
          r.page.locator('p', { hasText: /The quote is valid until/ }).last()
        );
        await r.pause(1500);
      },
    },
    {
      id: 'button',
      say: 'To look at it properly, she clicks View and accept your quote.',
      zoom: 1.4,
      async run({ r, context }) {
        const opened = context.waitForEvent('page');
        await r.click(
          r.page.getByRole('link', { name: /View and accept your quote/i }).last(),
          {
            after: 300,
          }
        );
        quotePage = await opened;
        await quotePage.waitForLoadState('networkidle');
        await r.attach(quotePage);
        await r.pause(1500);
      },
    },
    {
      id: 'quote',
      say: 'That opens the quote on your website, with every line, the price, your sketch and the terms.',
      async run({ r }) {
        await r.moveTo({ x: 720, y: 400 });
        await r.scroll(900, 4000);
        await r.pause(1000);
      },
    },
    {
      id: 'other-options',
      say: 'If something is not right, she can ask you for changes, or decline it. You would see that in your Activity tab.',
      zoom: 1.4,
      async run({ r }) {
        await r.scroll(r.page.getByRole('button', { name: 'Request changes' }));
        await r.moveTo(r.page.getByRole('button', { name: 'Request changes' }));
        await r.pause(1200);
        await r.moveTo(r.page.getByRole('button', { name: 'Decline this quote' }));
        await r.pause(1200);
      },
    },
    {
      id: 'agree',
      say: 'To say yes, she ticks this box to agree to the quote and the deposit.',
      zoom: 1.5,
      async run({ r }) {
        await r.click(r.page.getByRole('checkbox'), { after: 1200 });
      },
    },
    {
      id: 'sign',
      say: 'Then she types her full name. That is her signature.',
      zoom: 1.5,
      async run({ r }) {
        await r.type(r.page.getByLabel('Full name (your signature)'), 'Sarah Thompson', {
          delay: 110,
        });
      },
    },
    {
      id: 'accept',
      say: 'And clicks Accept Quote.',
      zoom: 1.5,
      async run({ r }) {
        await r.click(r.page.getByRole('button', { name: 'Accept Quote' }), {
          after: 500,
        });
        await r.page.getByText('Quote accepted. Next step: your deposit').waitFor({
          timeout: 60_000,
        });
        await r.pause(1500);
      },
    },
    {
      id: 'deposit',
      say: 'Right away she sees how to pay the deposit, by e-Transfer or cheque.',
      zoom: 1.4,
      async run({ r }) {
        await r.scroll(r.page.getByText('Quote accepted. Next step: your deposit'));
        await r.moveTo(r.page.getByRole('button', { name: 'Copy Amount' }));
        await r.pause(2500);
      },
    },
    {
      id: 'signed-copy',
      say: 'She also gets an email with her signed copy of the quote, and the same deposit details.',
      zoom: 1.2,
      async run({ r }) {
        await r.attach(gmail);
        const row = await waitForEmail(gmail, SIGNED_EMAIL);
        await r.pause(800);
        await r.click(row, { after: 3000 });
      },
    },
  ],
};
