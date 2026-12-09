import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const url = process.env.SUPABASE_URL?.trim();
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url ?? '') ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey ?? '')) {
  console.error('Configure SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY antes de gerar o site.');
  process.exit(1);
}

cpSync(resolve('ui'), resolve('public'), { recursive: true });
mkdirSync('public/api', { recursive: true });
writeFileSync('public/api/auth-config.json', JSON.stringify({ enabled: true, url, publishableKey }));

mkdirSync('public/vendor', { recursive: true });
for (const file of ['gsap.min.js', 'ScrollTrigger.min.js']) {
  cpSync('node_modules/gsap/dist/' + file, 'public/vendor/' + file);
}
cpSync('node_modules/lucide-static/LICENSE', 'public/media/lucide.LICENSE');

let home = readFileSync('ui/index.html', 'utf8');
const iconMarkup = home + readFileSync('ui/painel.html', 'utf8');
const iconNames = new Set([...iconMarkup.matchAll(/data-lucide="([a-z-]+)"/g)].map(match => match[1]));
for (const name of ['x','house','settings','user-round','chevron-down','palette','accessibility','log-out','sliders-horizontal','shield-check','circle-help']) iconNames.add(name);
const symbols = [...iconNames].map(name => {
  const icon = readFileSync('node_modules/lucide-static/icons/' + name + '.svg', 'utf8');
  const markup = icon.match(/<svg\b[^>]*>([\s\S]+)<\/svg>/)[1].trim();
  return '<symbol id="' + name + '" viewBox="0 0 24 24">' + markup + '</symbol>';
});
writeFileSync('public/media/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join('\n') + '</svg>');

const email = process.env.VIATRACK_CONTACT_EMAIL?.trim() || '';
const whatsapp = process.env.VIATRACK_WHATSAPP?.trim().replace(/[\s()+-]/g, '') || '';
const contact = {
  email: /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ? email : '',
  whatsapp: /^[1-9]\d{9,14}$/.test(whatsapp) ? whatsapp : ''
};
if (contact.email || contact.whatsapp) {
  home = home.replace('<!-- contact-config -->', '<script type="application/json" id="site-contact">' + JSON.stringify(contact) + '</script>');
}

const host = process.env.VIATRACK_SITE_URL?.trim() || process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
const base = host && /^(?:https:\/\/)?[a-z0-9.-]+\.[a-z]{2,}\/?$/i.test(host)
  ? new URL(/^https:\/\//i.test(host) ? host : 'https://' + host).origin
  : '';
let robots = 'User-agent: *\nAllow: /\nDisallow: /api/\n';
if (base) {
  home = home.replace('"@type":"WebSite","name":"ViaTrack"', '"@type":"WebSite","url":"' + base + '/","name":"ViaTrack"');
  home = home.replace('<!-- site-origin -->', [
    '<link rel="canonical" href="' + base + '/">',
    '<meta property="og:url" content="' + base + '/">',
    '<meta property="og:image" content="' + base + '/media/hero.jpg">',
    '<meta property="og:image:alt" content="Veículo prateado em uma garagem com iluminação azul">'
  ].join('\n  '));
  writeFileSync('public/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + base + '/</loc></url></urlset>\n');
  robots += 'Sitemap: ' + base + '/sitemap.xml\n';
} else {
  rmSync('public/sitemap.xml', { force: true });
}
writeFileSync('public/robots.txt', robots);
writeFileSync('public/index.html', home);
