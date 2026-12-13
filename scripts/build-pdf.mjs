// Builds assets/shedecoded-prompt-library.pdf from the prompt data in src/pages/shedecoded.html.
// Requires Chrome/Chromium (set CHROME=/path if not on PATH). Run: npm run build:pdf
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/pages/shedecoded.html'), 'utf8');
const m = src.match(/var EVIDENCE=([\s\S]*?);\s*var C=(\[[\s\S]*?\n  \]);\s*\n/);
if (!m) throw new Error('Could not find prompt data in shedecoded.html');
const C = new Function(`var EVIDENCE=${m[1]};return ${m[2]};`)();

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const prompt = (s) => esc(s).replace(/\[[^\]]+\]/g, (b) => `<mark>${b}</mark>`).replace(/\n/g, '<br>');

let n = 0;
const sections = C.map((cat, i) => `
<section id="s${i + 1}">
  <h2><span>§ ${String(i + 1).padStart(2, '0')}</span>${esc(cat.title)}</h2>
  ${cat.intro.map((p) => `<p class="intro">${esc(p)}</p>`).join('')}
  ${cat.list ? `<ul>${cat.list.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
  ${cat.items.map((it) => `
  <article>
    <div class="num">PROMPT ${String(++n).padStart(2, '0')}</div>
    <h3>${esc(it[0])}</h3>
    <p class="sum">${esc(it[1])}</p>
    <div class="prompt">${prompt(it[2])}</div>
    ${it[3] ? `<p class="note">${esc(it[3])}</p>` : ''}
    <p class="why"><strong>Why this works.</strong> ${esc(it[4])}</p>
  </article>`).join('')}
</section>`).join('');

const toc = (pages) => C.map((c, i) => `<li><a href="#s${i + 1}"><span>${esc(c.title)}</span><i></i><em>${pages ? pages[i] : ''}</em></a></li>`).join('');

const buildHtml = (pages) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>She Decoded Prompt Library · HARMONI Lab</title>
<style>
@page{size:Letter;margin:0.8in 0.75in}
body{font:10.5pt/1.55 Georgia,'Times New Roman',serif;color:#1a1a1a}
.cover{page-break-after:always;padding-top:2.2in}
.cover h1{font-size:40pt;line-height:1.05;font-weight:300;margin:0 0 .3in}.cover h1 b{color:#7a2e7a}
.cover p{max-width:5.2in;color:#444}
.cover ol{padding-left:1.4em;margin-top:.4in;max-width:5.6in}.cover li{margin:.07in 0}.cover a{display:flex;align-items:baseline;gap:6pt;color:inherit;text-decoration:none}.cover a span{color:#1a1a1a}.cover a i{flex:1;border-bottom:1px dotted #aaa}.cover em{font-style:normal;color:#7a2e7a;font:9pt monospace}
h2{font-size:20pt;font-weight:300;border-bottom:1px solid #ccc;padding-bottom:6pt;margin:0 0 10pt;page-break-before:always}
h2 span{display:block;font:9pt monospace;color:#7a2e7a;letter-spacing:.1em;margin-bottom:4pt}
.intro{color:#444}
article{page-break-inside:avoid;border:1px solid #ddd;padding:10pt 12pt;margin:12pt 0}
.num{font:8pt monospace;color:#7a2e7a;letter-spacing:.1em}
h3{font-size:13pt;margin:3pt 0}.sum{margin:0 0 6pt;color:#555;font-size:10pt}
.prompt{background:#f6f2ee;border:1px solid #e4ddd5;padding:8pt 10pt;font:9.5pt/1.55 Helvetica,Arial,sans-serif}
mark{background:#f1dff1;padding:0 2px}
.note,.why{font-size:9.5pt;color:#444;margin:6pt 0 0}
.foot{font-size:9pt;color:#555;margin-top:.3in}
</style></head><body>
<div class="cover">
  <div style="font:9pt monospace;color:#7a2e7a;letter-spacing:.1em">HARMONI LAB · SHEDECODED</div>
  <h1>Question the <b>AI.</b><br>Check the answer.</h1>
  <p>${n} copy-and-paste prompts for questioning AI about your health, sorted by what you want to do. Each one works in Claude, ChatGPT, Gemini, or any chatbot you already use. Copy a prompt, fill in the [brackets], and paste it into your AI.</p>
  <p>Leave out names, dates of birth, and ID numbers. These prompts are educational and are not medical advice.</p>
  <ol>${toc(pages)}</ol>
  <p class="foot">Curated by She Decoded · harmonilab.org/shedecoded.html</p>
</div>${sections}</body></html>`;

const tmp = mkdtempSync(join(tmpdir(), 'pdf-'));
const page = join(tmp, 'library.html');
const out = join(root, 'assets/shedecoded-prompt-library.pdf');
const chrome = process.env.CHROME || 'google-chrome';
const render = (pages) => {
  writeFileSync(page, buildHtml(pages));
  execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${out}`, `file://${page}`], { stdio: 'ignore' });
};

// Pass 1 renders without page numbers; pass 2 fills them in (the cover/TOC length does not change).
render(null);
const total = Number(execFileSync('pdfinfo', [out]).toString().match(/Pages:\s+(\d+)/)[1]);
const text = (p) => execFileSync('pdftotext', ['-f', String(p), '-l', String(p), out, '-']).toString();
const pages = C.map((_, i) => {
  for (let p = 2; p <= total; p++) if (text(p).includes(`§ ${String(i + 1).padStart(2, '0')}`)) return p;
  throw new Error(`Section ${i + 1} not found in PDF`);
});
render(pages);
rmSync(tmp, { recursive: true });
console.log(`Wrote ${out} (${n} prompts, sections start on pages ${pages.join(', ')})`);
