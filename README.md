# harmonilab.org

Static site for HARMONI Lab: home (including the YentlBench and MenoBench summaries), AXIOM, She Decoded, and legal pages. Served by GitHub Pages from the repo root (`CNAME` = harmonilab.org).

## Layout

| Path | What it is |
| --- | --- |
| `src/pages/*.html` | One file per page. Starts with front matter (`title`, `description`, optional `source`), then the page body. |
| `src/partials/` | `layout.html` (document shell), `nav.html`, `footer.html` (includes the contact form). |
| `src/css/input.css` | Tailwind entry plus shared component classes (`.btn`, `.panel`, `.h1`, ...). |
| `src/js/site.js` | Mobile menu, footer year, Formspree forms. Copied to `assets/site.js`. |
| `tailwind.config.js` | Design tokens (ink, paper, plum, teal; Fraunces / Inter / JetBrains Mono). |
| `scripts/build.mjs` | Assembles pages, validates internal links and anchors, writes `sitemap.xml` and `robots.txt`. |

**Generated, committed files:** the root `*.html`, `assets/`, `sitemap.xml`, `robots.txt`. Do not edit them by hand. Edit `src/` and rebuild.

## Develop

```bash
npm install
npm run dev     # build, then serve on http://localhost:8000
npm run build   # build only (Tailwind CSS, then HTML)
```

The build fails if an internal link or `#anchor` is broken.

## Content rules

- AXIOM is proprietary and is described as educational evidence retrieval. It does not diagnose or give individual clinical advice.
- YentlBench (MIT) and MenoBench (CC BY 4.0) are open. Keep `terms.html` and the page copy in sync with those licenses.
- The site loads no third-party scripts. Google Fonts is the only external request, and `privacy.html` says so. If you add a third party, update the privacy policy first.
- The contact form posts to Formspree. Pages must not ask visitors for health information.
