// Draws the app, tray and badge icons (Midnight Gold ring) into assets/. Run: npm run icons
// Uses sharp from the main project's node_modules.
import sharp from 'sharp';

const ring = (size, { bg = true, stroke = 'url(#g)', dot = true } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f6e2a4"/><stop offset=".45" stop-color="#d9b45a"/><stop offset="1" stop-color="#9a7424"/></linearGradient></defs>
  ${bg ? '<rect x="4" y="4" width="92" height="92" rx="22" fill="#141a26"/>' : ''}
  <circle cx="50" cy="50" r="${bg ? 26 : 34}" fill="none" stroke="${stroke}" stroke-width="${bg ? 11 : 16}"/>
  ${dot ? `<circle cx="${bg ? 71 : 78}" cy="${bg ? 29 : 22}" r="${bg ? 7 : 10}" fill="${stroke}"/>` : ''}
</svg>`;

const out = (svg, file) => sharp(Buffer.from(svg)).png().toFile(`assets/${file}`);
await out(ring(1024), 'icon.png');
await out(ring(32, { bg: false }), 'tray.png');
await out(ring(16, { bg: false, stroke: '#000' }), 'trayTemplate.png');
await out(ring(32, { bg: false, stroke: '#000' }), 'trayTemplate@2x.png');
await out(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="#e0563b"/></svg>`, 'badge.png');
console.log('icons written to assets/');
