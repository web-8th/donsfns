import { resolve } from 'node:path';

import { SITE, TUTORIAL } from '../../scripts/env.ts';
import { signInDon } from '../browser.ts';
import type { Video } from '../types.ts';

type C = { r: { page: import('playwright').Page } };
// The side panel the quote opens in (popovers are dialogs too, so not by role)
const panel = (ctx: C) => ctx.r.page.locator('[data-slot="sheet-content"]');
// The line items table, not the pricing helper above it (both have Feet and Rate)
const items = (ctx: C) =>
  panel(ctx).locator('div.overflow-x-auto').filter({ hasText: 'Qty / Length' });

export const quotesVideo: Video = {
  id: 'quotes',
  title: 'Making and sending a quote',
  subtitle: 'Part 1 of 3',
  who: 'don',
  async prepare({ context }) {
    await signInDon(context);
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${SITE}/invoicing/quotes`);
    await page.getByRole('link', { name: 'New Quote' }).waitFor();
    // Clicks before the page is interactive would load New Quote as a full page
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    return page;
  },
  steps: [
    {
      id: 'intro',
      say: 'Hi Don. This video shows you how to make a quote and email it to a customer. It all starts on the Quotes tab.',
      async run({ r }) {
        await r.pause(1200);
        await r.moveTo(r.page.getByRole('link', { name: 'Quotes', exact: true }));
        await r.pause(1500);
      },
    },
    {
      id: 'new',
      say: 'To start a new quote, click the New Quote button, up here on the right.',
      zoom: 1.4,
      async run({ r }) {
        await r.click(r.page.getByRole('link', { name: 'New Quote' }), { after: 1500 });
        await r.page.getByRole('combobox').filter({ hasText: 'Select client' }).waitFor();
      },
    },
    {
      id: 'client',
      say: 'First, pick the customer. Click where it says Select client, and start typing their name.',
      zoom: 1.5,
      async run(ctx) {
        const { r } = ctx;
        await r.click(
          panel(ctx).getByRole('combobox').filter({ hasText: 'Select client' })
        );
        await r.type(r.page.getByPlaceholder('Search clients…'), 'Sarah');
      },
    },
    {
      id: 'client-pick',
      say: 'Click their name when it shows up. For a brand new customer, click Add a new client instead.',
      zoom: 1.5,
      async run({ r }) {
        await r.moveTo(
          r.page.getByRole('option', { name: /Add "Sarah" as a new client/ })
        );
        await r.pause(900);
        await r.click(r.page.getByRole('option', { name: 'Sarah Thompson' }), {
          after: 1000,
        });
      },
    },
    {
      id: 'pricing',
      say: 'Under that is the pricing helper, for working out a price from your material costs. If you already know your price, you can skip it.',
      async run({ r }) {
        await r.moveTo({ x: 720, y: 520 });
        await r.scroll(320);
        await r.pause(1200);
      },
    },
    {
      id: 'line',
      say: 'Now the line items. In the first row, type what the job is. For example, six foot cedar privacy fence.',
      zoom: 1.5,
      async run(ctx) {
        const { r } = ctx;
        await r.scroll(panel(ctx).getByText('Line Items', { exact: true }));
        await r.type(
          items(ctx).getByPlaceholder('Description').first(),
          '6 ft cedar privacy fence'
        );
      },
    },
    {
      id: 'per-foot',
      say: 'Fences are priced by the foot, so click the Type box and choose Per foot.',
      zoom: 1.5,
      async run(ctx) {
        const { r } = ctx;
        await r.click(items(ctx).getByRole('combobox', { name: 'Line type' }).first());
        await r.click(r.page.getByRole('option', { name: 'Per foot' }), { after: 900 });
      },
    },
    {
      id: 'length',
      say: 'Type the length in feet, then your price per foot. The amount works itself out.',
      zoom: 1.5,
      async run(ctx) {
        const { r } = ctx;
        await r.type(items(ctx).getByLabel('Feet').first(), '94', { clear: true });
        await r.type(items(ctx).getByLabel('Rate').first(), '62', { clear: true });
        await r.press('Tab', 1200);
      },
    },
    {
      id: 'gate',
      say: 'To add something else, like a gate, click Add Row, and fill it in the same way.',
      zoom: 1.4,
      async run(ctx) {
        const { r } = ctx;
        await r.click(panel(ctx).getByRole('button', { name: 'Add Row' }));
        await r.type(items(ctx).getByPlaceholder('Description').nth(1), 'Walk gate');
        await r.type(items(ctx).getByLabel('Rate').nth(1), '450', { clear: true });
        await r.press('Tab', 1500);
      },
    },
    {
      id: 'sketch',
      say: 'If you drew a sketch of the fence, add it here. You can take a photo of it with your phone, or pick the file.',
      zoom: 1.3,
      async run(ctx) {
        const { r } = ctx;
        const drop = panel(ctx).getByText('Take a photo, choose a file, or drop it here');
        await r.scroll(drop);
        const chooser = r.page.waitForEvent('filechooser');
        await r.click(drop, { after: 300 });
        await (await chooser).setFiles(resolve(TUTORIAL, 'assets/fence-sketch.png'));
        await r.pause(3000);
      },
    },
    {
      id: 'notes',
      say: 'Use the notes box for anything the customer should know, like where the gate goes.',
      zoom: 1.4,
      async run(ctx) {
        const { r } = ctx;
        const notes = panel(ctx).getByPlaceholder(
          'Gate placement, post spacing, cleanup, etc.'
        );
        await r.scroll(notes);
        await r.type(
          notes,
          'Gate on the right side of the house. Posts 8 ft apart, set in concrete. Old fence removed and hauled away.',
          { delay: 45 }
        );
      },
    },
    {
      id: 'create',
      say: 'When it all looks right, click Create Quote. Nothing gets sent yet.',
      zoom: 1.4,
      async run(ctx) {
        const { r } = ctx;
        await r.click(panel(ctx).getByRole('button', { name: 'Create Quote' }), {
          after: 500,
        });
        await panel(ctx)
          .getByRole('button', { name: 'Send Quote' })
          .waitFor({ timeout: 30_000 });
        await r.pause(1500);
      },
    },
    {
      id: 'review',
      say: 'Here is your finished quote. Have a quick look over it to check everything is right.',
      async run({ r }) {
        await r.moveTo({ x: 900, y: 450 });
        await r.scroll(700, 2500);
        await r.pause(1000);
        await r.scroll(-700, 1500);
      },
    },
    {
      id: 'send',
      say: "When you're ready, click Send Quote.",
      zoom: 1.5,
      async run(ctx) {
        const { r } = ctx;
        await r.click(panel(ctx).getByRole('button', { name: 'Send Quote' }), {
          after: 1200,
        });
      },
    },
    {
      id: 'confirm',
      say: 'It checks with you first, and shows the email it is going to. Click Send.',
      zoom: 1.5,
      async run({ r }) {
        const dialog = r.page.getByRole('alertdialog');
        await r.moveTo(dialog.getByText(/email it to/));
        await r.pause(1200);
        await r.click(dialog.getByRole('button', { name: 'Send', exact: true }), {
          after: 500,
        });
        await r.page.getByText(/has been sent to/).waitFor({ timeout: 60_000 });
        await r.pause(1500);
      },
    },
    {
      id: 'sent',
      say: 'Done. Your customer gets an email with the quote, and a link to accept it online. Click Close.',
      zoom: 1.5,
      async run({ r }) {
        await r.click(r.page.getByRole('button', { name: 'Close', exact: true }).last());
      },
    },
    {
      id: 'list',
      say: 'Back on the Quotes tab, your new quote now says Sent. In the next video, we will see what your customer gets.',
      async run({ r }) {
        await r.press('Escape', 1500);
        await r.moveTo(r.page.getByRole('row', { name: /Sarah Thompson/ }));
        await r.pause(3000);
      },
    },
  ],
};
