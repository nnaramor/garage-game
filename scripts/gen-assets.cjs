// Renders the app icon and iOS splash screens with the bundled Chromium.
// Usage: node scripts/gen-assets.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const font = 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2')).toString('base64');
const out = (p) => path.join(root, 'public', p);
fs.mkdirSync(out('icons'), { recursive: true });
fs.mkdirSync(out('splash'), { recursive: true });

const card = (rank, suit, color, x, y, rot, s) => `
  <g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="${-110 * s}" y="${-155 * s}" width="${220 * s}" height="${310 * s}" rx="${22 * s}" fill="#fbfaf6"/>
    <text x="0" y="${-15 * s}" text-anchor="middle" font-family="SG" font-size="${150 * s}" fill="${color}">${rank}</text>
    <text x="0" y="${120 * s}" text-anchor="middle" font-family="SG" font-size="${120 * s}" fill="${color}">${suit}</text>
  </g>`;

// The icon: felt, with 7-2 (the house hand) in the four-color deck.
const iconSvg = (size, pad = 0) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  <defs><radialGradient id="f" cx="50%" cy="45%" r="65%"><stop offset="0" stop-color="#22684a"/><stop offset="1" stop-color="#123b2a"/></radialGradient></defs>
  <rect width="1024" height="1024" fill="url(#f)"/>
  <g transform="translate(512 540) scale(${1 - pad}) translate(-512 -540)">
    ${card('7', '♣', '#23804a', 380, 520, -12, 1.55)}
    ${card('2', '♦', '#2b66cf', 650, 545, 10, 1.55)}
  </g>
</svg>`;

const page = (body, w, h) => `<!doctype html><html><head><style>
@font-face { font-family: SG; src: url(${font}); }
html,body { margin:0; width:${w}px; height:${h}px; overflow:hidden; background:#0d1210; }
</style></head><body>${body}</body></html>`;

// iPhone portrait screens: [device px width, height, pixel ratio].
const SCREENS = [
  [1320, 2868, 3], [1206, 2622, 3], [1290, 2796, 3], [1179, 2556, 3], [1284, 2778, 3], [1170, 2532, 3],
  [1125, 2436, 3], [1242, 2688, 3], [1080, 2340, 3], [828, 1792, 2], [750, 1334, 2], [1242, 2208, 3],
];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (html, w, h, file) => {
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(page(html, w, h));
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out(file) });
  };
  await shot(iconSvg(1024), 1024, 1024, 'icons/icon-1024.png');
  await shot(iconSvg(512), 512, 512, 'icons/icon-512.png');
  await shot(iconSvg(192), 192, 192, 'icons/icon-192.png');
  await shot(iconSvg(180), 180, 180, 'icons/apple-touch-icon.png');
  await shot(iconSvg(512, 0.25), 512, 512, 'icons/icon-maskable-512.png');
  const links = [];
  for (const [w, h, r] of SCREENS) {
    const icon = Math.round(w * 0.42);
    const html = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${w * 0.05}px">
      <div style="width:${icon}px;height:${icon}px;border-radius:${icon * 0.22}px;overflow:hidden">${iconSvg(icon)}</div>
      <div style="font-family:SG;font-size:${w * 0.075}px;color:#eef3ef">Garage Game</div></div>`;
    const file = `splash/splash-${w}x${h}.png`;
    await shot(html, w, h, file);
    links.push(`<link rel="apple-touch-startup-image" media="(device-width: ${w / r}px) and (device-height: ${h / r}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="./${file}">`);
  }
  fs.writeFileSync(path.join(root, 'scripts/splash-links.html'), links.join('\n') + '\n');
  await b.close();
  console.log('done');
})();
