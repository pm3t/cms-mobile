const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
if (!fs.existsSync(indexPath)) {
  console.warn('[inject-pwa] dist/index.html not found, skipping');
  process.exit(0);
}

let html = fs.readFileSync(indexPath, 'utf8');

const pwaTags = `
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="Eklesia" />
`;

if (!html.includes('rel="manifest"')) {
  html = html.replace('</head>', `${pwaTags}</head>`);
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log('[inject-pwa] Injected PWA manifest & Android shortcut/splash tags into dist/index.html');
}
