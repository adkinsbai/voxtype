const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  const outDir = path.resolve(__dirname, 'screenshots');
  fs.mkdirSync(outDir, { recursive: true });

  const rendererPath = '/mnt/c/Users/10990/Desktop/voxtype-v0.1/renderer/index.html';
  const rendererUrl = 'file://' + rendererPath;

  // 1. Login screen (default view without logged in)
  await page.setViewport({ width: 960, height: 680 });
  await page.goto(rendererUrl, { waitUntil: 'load', timeout: 20000 });
  await new Promise(r => setTimeout(r, 2000));
  await page.screenshot({ path: path.join(outDir, 'v02-renderer-login.png'), fullPage: false });
  console.log('✅ v02-renderer-login.png');

  // 2. Main screen — force show by injecting
  await page.evaluate(() => {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('main-screen').style.display = '';
    document.querySelector('.page.active')?.classList?.remove?.('active');
    document.getElementById('page-home')?.classList?.add?.('active');
  });
  await new Promise(r => setTimeout(r, 1500));
  await page.screenshot({ path: path.join(outDir, 'v02-renderer-main.png'), fullPage: false });
  console.log('✅ v02-renderer-main.png');

  // 3. Stats page
  await page.evaluate(() => {
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelector('[data-page="stats"]')?.classList?.add('active');
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-stats')?.classList?.add('active');
  });
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(outDir, 'v02-renderer-stats.png'), fullPage: false });
  console.log('✅ v02-renderer-stats.png');

  // 4. Settings page
  await page.evaluate(() => {
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelector('[data-page="settings"]')?.classList?.add('active');
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-settings')?.classList?.add('active');
  });
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(outDir, 'v02-renderer-settings.png'), fullPage: false });
  console.log('✅ v02-renderer-settings.png');

  await browser.close();
  console.log('\n✅ All done');
})();
