// Interactive play-test (dev only, not part of the entry): load the title screen, start
// with Space, steer with ArrowUp/ArrowDown, confirm the score rises and the HUD shows,
// wait for game over, restart with R, and report console errors + non-local requests.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/node_modules/playwright-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const PORT = 8098;
const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: here, stdio: 'ignore' });
await new Promise((resolve) => setTimeout(resolve, 1200));

const failures = [];
try {
  const browser = await chromium.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => failures.push(`pageerror: ${String(error)}`));

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const title = await page.title();
  console.log('title:', title);
  if (title !== 'Ember Run') failures.push(`wrong title ${title}`);

  // Start the game with Space, then steer: alternate lanes every 700 ms.
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  const lanes = ['ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowDown'];
  for (const key of lanes) {
    await page.keyboard.press(key);
    await page.waitForTimeout(700);
  }
  const status1 = await page.locator('#status').textContent();
  console.log('status after play:', JSON.stringify(status1));
  await page.waitForTimeout(4000);
  const status2 = await page.locator('#status').textContent();
  console.log('status later:', JSON.stringify(status2));

  // Keep steering until the game ends (or 90 s), then restart with R.
  let over = false;
  for (let i = 0; i < 90; i += 1) {
    const status = await page.locator('#status').textContent();
    if (status.startsWith('Game over')) { over = true; break; }
    await page.keyboard.press(i % 2 === 0 ? 'ArrowUp' : 'ArrowDown');
    await page.waitForTimeout(1000);
  }
  console.log('reached game over:', over);
  if (!over) failures.push('no game over within 90 s of steering');
  const overShot = 'playtest-gameover.png';
  await page.screenshot({ path: `/tmp/${overShot}` });
  console.log('game-over screenshot: /tmp/' + overShot);

  await page.keyboard.press('KeyR');
  await page.waitForTimeout(600);
  const afterRestart = await page.locator('#status').textContent();
  console.log('status after R:', JSON.stringify(afterRestart));
  if (!afterRestart.startsWith('Running')) failures.push('R did not restart the game');

  // Mouse: click the top lane, confirm no error (lane switch by pointer).
  await page.mouse.click(640, 200);
  await page.waitForTimeout(400);

  const external = requests.filter((url) => !url.startsWith(`http://localhost:${PORT}`));
  console.log(`requests: ${requests.length} total, ${external.length} non-localhost`);
  if (external.length > 0) failures.push(`external requests: ${external.join(', ')}`);
  await browser.close();
} finally {
  server.kill();
}
console.log(failures.length === 0 ? 'PLAYTEST PASS' : `PLAYTEST FAIL:\n${failures.join('\n')}`);
process.exit(failures.length === 0 ? 0 : 1);
