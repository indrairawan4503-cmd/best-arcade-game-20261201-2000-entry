// Takes the screenshots listed in shots.json with headless Chromium, one real render of
// the game per scene. Usage: node shoot.mjs  (serve.ts must be running on :8080, or this
// script starts it). Saves JPEGs into screenshots/ and prints each file's size.
import { spawn } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/node_modules/playwright-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
// A port nobody else uses: sibling builders share this machine and also serve on :8080.
const PORT = 8097;

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: here, stdio: 'ignore' });
await new Promise((resolve) => setTimeout(resolve, 1200));

try {
  const browser = await chromium.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('CONSOLE ERROR:', message.text());
  });
  page.on('pageerror', (error) => console.log('PAGE ERROR:', String(error)));
  for (const shot of shots) {
    await page.goto(`http://localhost:${PORT}/${shot.query}`, { waitUntil: 'load' });
    const title = await page.title();
    if (title !== 'Ember Run') throw new Error(`wrong page served (title ${JSON.stringify(title)}), aborting`);
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 15000 });
    const path = join(here, 'screenshots', shot.name);
    await page.screenshot({ path, type: 'jpeg', quality: 80 });
    console.log(`${shot.name}: ${statSync(path).size} bytes`);
  }
  console.log(`network requests: ${requests.length}`);
  for (const url of requests) console.log('  ', url);
  await browser.close();
} finally {
  server.kill();
}
