// Dependency-free static build: src/pages/*.html + src/partials -> repo root.
// Run `npm run build` (CSS first, then this). Output is committed for GitHub Pages.
import { readFileSync, writeFileSync, readdirSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const partials = Object.fromEntries(
  readdirSync(join(root, 'src/partials')).map((f) => [f.replace('.html', ''), read(`src/partials/${f}`)])
);

function parse(src, name) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${name}: missing front matter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  for (const k of ['title', 'description']) if (!meta[k]) throw new Error(`${name}: missing ${k}`);
  return { meta, body: m[2] };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const include = (html) => html.replace(/\{\{> (\w+)\}\}/g, (_, n) => {
  if (!partials[n]) throw new Error(`unknown partial ${n}`);
  return partials[n];
});

const pages = readdirSync(join(root, 'src/pages')).filter((f) => f.endsWith('.html'));
const outputs = new Map();
for (const file of pages) {
  const { meta, body } = parse(read(`src/pages/${file}`), file);
  let html = include(partials.layout);
  html = html.replace('{{content}}', () => body.trim());
  html = html
    .replaceAll('{{title}}', esc(meta.title))
    .replaceAll('{{description}}', esc(meta.description))
    .replaceAll('{{canonical}}', file === 'index.html' ? '' : file)
    .replaceAll('{{source}}', esc(meta.source || meta.title))
    .replace(/ data-page="([^"]+)"/g, (_, p) => (p === file ? ' aria-current="page"' : ''));
  if (/\{\{[^}]+\}\}/.test(html)) throw new Error(`${file}: unresolved placeholder ${html.match(/\{\{[^}]+\}\}/)[0]}`);
  outputs.set(file, html);
}

mkdirSync(join(root, 'assets'), { recursive: true });
copyFileSync(join(root, 'src/js/site.js'), join(root, 'assets/site.js'));

// Validate internal links and anchors before writing anything.
const ids = new Map([...outputs].map(([f, h]) => [f, new Set([...h.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]));
const extras = ['favicon.ico', 'CNAME'];
const errors = [];
for (const [file, html] of outputs) {
  for (const [, href] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|\/favicon)/.test(href)) continue;
    const [pathPart, hash] = href.split('#');
    const target = pathPart || file;
    if (!outputs.has(target) && !existsSync(join(root, target)) && !extras.includes(target)) {
      errors.push(`${file}: broken link ${href}`);
    } else if (hash && outputs.has(target) && !ids.get(target).has(hash)) {
      errors.push(`${file}: missing anchor ${href}`);
    }
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

for (const [file, html] of outputs) writeFileSync(join(root, file), html);

const urls = [...outputs.keys()].filter((f) => f !== '404.html')
  .map((f) => `  <url><loc>https://harmonilab.org/${f === 'index.html' ? '' : f}</loc></url>`).join('\n');
writeFileSync(join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
writeFileSync(join(root, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://harmonilab.org/sitemap.xml\n');
console.log(`built ${outputs.size} pages`);
