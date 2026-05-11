const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const PROJECT = path.resolve(__dirname);
const OUT = path.join(PROJECT, 'screenshots');
const SKETCHES = path.join(PROJECT, 'sketches');

async function snap(page, htmlPath, name, width = 960, height = 680) {
  const abs = path.resolve(htmlPath);
  if (!fs.existsSync(abs)) { console.log('  ⚠️  不存在:', abs); return; }
  await page.setViewport({ width, height });
  await page.goto('file://' + abs, { waitUntil: 'networkidle0', timeout: 10000 });
  await new Promise(r => setTimeout(r, 2000));
  const outPath = path.join(OUT, name);
  await page.screenshot({ path: outPath, fullPage: false });
  console.log('  ✅', name);
}

(async () => {
  console.log('启动 Chrome...');
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();

  fs.mkdirSync(OUT, { recursive: true });

  console.log('\n📁 UI 设计方案预览:');
  await snap(page, path.join(SKETCHES, '01-cyberpunk-neon/index.html'), 'sketch-01-cyberpunk.png');
  await snap(page, path.join(SKETCHES, '02-glass-minimal/index.html'), 'sketch-02-glass.png');
  await snap(page, path.join(SKETCHES, '03-holographic/index.html'), 'sketch-03-holo.png');

  console.log('\n📱 桌面客户端页面:');
  await snap(page, path.join(PROJECT, 'renderer/index.html'), 'app-login.png');
  await snap(page, path.join(PROJECT, 'renderer/index.html'), 'app-home.png', 960, 680);

  await browser.close();
  console.log('\n✅ 全部截图完成 →', OUT);
  console.log('   让 Claude Code 分析任意 PNG 文件即可');
})();
