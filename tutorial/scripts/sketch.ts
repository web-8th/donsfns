// Draws the made-up fence sketch the video uploads (assets/fence-sketch.png).
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright';

import { TUTORIAL } from './env.ts';

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"
  font-family="'Segoe Print','Comic Sans MS',cursive">
  <rect width="1200" height="900" fill="#fbfaf6"/>
  <g stroke="#dfe6ee" stroke-width="1">
    ${Array.from({ length: 30 }, (_, i) => `<line x1="0" y1="${i * 30}" x2="1200" y2="${i * 30}"/>`).join('')}
  </g>
  <text x="60" y="80" font-size="40" fill="#1f3b5c">Thompson backyard - 1482 Cedar Ridge Rd</text>
  <rect x="400" y="520" width="400" height="260" fill="none" stroke="#555" stroke-width="4" stroke-dasharray="14 8"/>
  <text x="530" y="660" font-size="30" fill="#555">HOUSE</text>
  <g stroke="#7a4a1f" stroke-width="8" fill="none" stroke-linecap="round">
    <path d="M400 520 L150 520 L150 160 L1050 160 L1050 520 L880 520"/>
  </g>
  <g fill="#7a4a1f">
    ${[150, 300, 450, 600, 750, 900, 1050].map((x) => `<circle cx="${x}" cy="160" r="9"/>`).join('')}
    ${[160, 280, 400, 520].map((y) => `<circle cx="150" cy="${y}" r="9"/><circle cx="1050" cy="${y}" r="9"/>`).join('')}
  </g>
  <g stroke="#2e7d32" stroke-width="6"><line x1="800" y1="520" x2="880" y2="520"/></g>
  <text x="790" y="565" font-size="26" fill="#2e7d32">walk gate</text>
  <text x="520" y="135" font-size="30" fill="#1f3b5c">36 ft</text>
  <text x="40" y="345" font-size="30" fill="#1f3b5c">22 ft</text>
  <text x="1065" y="345" font-size="30" fill="#1f3b5c">22 ft</text>
  <text x="60" y="860" font-size="26" fill="#444">6 ft cedar privacy - posts 8 ft apart, set in concrete</text>
</svg>`;

const out = resolve(TUTORIAL, 'assets');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.setContent(`<body style="margin:0">${svg}</body>`);
await page.screenshot({ path: resolve(out, 'fence-sketch.png') });
await browser.close();
console.log('Wrote assets/fence-sketch.png');
