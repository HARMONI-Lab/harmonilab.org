// Dependency-free static build: src/pages/*.html + src/partials -> repo root.
// Run `npm run build` (CSS first, then this). Output is committed for GitHub Pages.
import { readFileSync, writeFileSync, readdirSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execSync } from 'node:child_process';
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

const SITE = 'https://harmonilab.org';
const ORG = {
  '@type': 'Organization', '@id': `${SITE}/#org`, name: 'HARMONI Lab', legalName: 'HARMONI Lab LLC', url: `${SITE}/`,
  logo: `${SITE}/images/brain_logo.png`,
  description: 'Independent AI research lab in Atlanta, Georgia measuring where health AI fails women, through open benchmarks (YentlBench, MenoBench) and the AXIOM evidence-retrieval system.',
  foundingDate: '2026',
  address: { '@type': 'PostalAddress', addressLocality: 'Atlanta', addressRegion: 'GA', addressCountry: 'US' },
  founder: { '@type': 'Person', name: 'Inna Campo', honorificSuffix: 'Ph.D.', jobTitle: 'Scientific Founder' },
  sameAs: ['https://github.com/harmoni-lab', 'https://www.linkedin.com/company/harmoni-lab', 'https://shedecoded.substack.com'],
};
function jsonld(file, meta) {
  const url = `${SITE}/${file === 'index.html' ? '' : file}`;
  const graph = [ORG];
  if (file === 'index.html') {
    graph.push({ '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'HARMONI Lab', publisher: { '@id': `${SITE}/#org` }, inLanguage: 'en' });
    graph.push({ '@type': 'Dataset', name: 'MenoBench', description: 'A 124-item open benchmark testing whether AI can reason across the medical specialties the menopausal transition touches.', license: 'https://creativecommons.org/licenses/by/4.0/', creator: { '@id': `${SITE}/#org` }, url: 'https://datasetcatalog.nlm.nih.gov/dataset?q=0003003940' });
    graph.push({ '@type': 'SoftwareSourceCode', name: 'YentlBench', description: 'Open-source benchmark of LLM emergency-triage bias: 70 MIMIC-IV-ED vignettes tested under four gender conditions across five frontier models.', codeRepository: 'https://github.com/harmoni-lab/yentlbench', license: 'https://opensource.org/license/mit', author: { '@id': `${SITE}/#org` } });
  } else {
    graph.push({ '@type': file === 'axiom.html' ? ['WebPage', 'SoftwareApplication'] : 'WebPage', '@id': `${url}#page`, url, name: meta.title, description: meta.description, isPartOf: { '@id': `${SITE}/#website` }, publisher: { '@id': `${SITE}/#org` }, inLanguage: 'en' });
    if (file === 'axiom.html') Object.assign(graph.at(-1), { applicationCategory: 'HealthApplication', operatingSystem: 'Any' });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
}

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
    .replace('{{jsonld}}', () => jsonld(file, meta))
    .replaceAll('{{source}}', esc(meta.source || meta.title))
    .replace(/ data-page="([^"]+)"/g, (_, p) => (p === file ? ' aria-current="page"' : ''));
  if (/\{\{[^}]+\}\}/.test(html)) throw new Error(`${file}: unresolved placeholder ${html.match(/\{\{[^}]+\}\}/)[0]}`);
  outputs.set(file, html);
}

mkdirSync(join(root, 'assets'), { recursive: true });
copyFileSync(join(root, 'src/js/site.js'), join(root, 'assets/site.js'));

// Validate internal links and anchors before writing anything.
const ids = new Map([...outputs].map(([f, h]) => [f, new Set([...h.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]));
const extras = ['favicon.ico', 'CNAME', 'llms.txt'];
const errors = [];
for (const [file, html] of outputs) {
  for (const [, href] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|\/favicon|\/llms)/.test(href)) continue;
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

const lastmod = (f) => {
  try { return execSync(`git log -1 --format=%cs -- src/pages/${f} src/partials`, { cwd: root }).toString().trim(); } catch { return ''; }
};
const list = [...outputs.keys()].filter((f) => f !== '404.html');
const urls = list.map((f) => {
  const d = lastmod(f);
  return `  <url><loc>${SITE}/${f === 'index.html' ? '' : f}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`;
}).join('\n');
writeFileSync(join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);

const bots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot'];
writeFileSync(join(root, 'robots.txt'), `User-agent: *\nAllow: /\n\n${bots.map((b) => `User-agent: ${b}\nAllow: /\n`).join('\n')}\nSitemap: ${SITE}/sitemap.xml\n`);

const llmsPath = join(root, 'src/llms.txt');
if (existsSync(llmsPath)) copyFileSync(llmsPath, join(root, 'llms.txt'));
console.log(`built ${outputs.size} pages`);
