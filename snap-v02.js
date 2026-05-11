const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  const outDir = path.resolve(__dirname, 'screenshots');
  fs.mkdirSync(outDir, { recursive: true });

  const previewPath = '/mnt/c/Users/10990/Desktop/voxtype-v0.2-preview.html';
  const previewUrl = 'file://' + previewPath;

  const shots = [
    { name: 'v02-main.png', w: 1100, h: 720 },
    { name: 'v02-login.png', w: 1100, h: 540 },
    { name: 'v02-stats.png', w: 1100, h: 600 },
    { name: 'v02-settings.png', w: 1100, h: 600 },
  ];

  for (const s of shots) {
    await page.setViewport({ width: s.w, height: s.h });
    await page.goto(previewUrl, { waitUntil: 'networkidle0', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2000));
    // Click tab for this page
    const pageId = s.name.replace('v02-', '').replace('.png', '');
    if (pageId !== 'main') {
      const tab = await page.$(`.page-tab[data-page="${pageId}"]`);
      if (tab) await tab.click();
      await new Promise(r => setTimeout(r, 800));
    }
    const outPath = path.join(outDir, s.name);
    await page.screenshot({ path: outPath, fullPage: false });
    console.log('✅', s.name);
  }

  await browser.close();
  console.log('\n全部完成 →', outDir);
})();
