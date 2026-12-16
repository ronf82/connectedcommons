# Resources section: how to add content

The /resources page lists free guides and carousels. Every page is generated from one list,
`resources/resources.json`, by `tools/build-resources.mjs`. Never edit the generated HTML by hand.

## What's where

| Path | What it is |
|---|---|
| `resources/resources.json` | The list: one entry per item (edit this) |
| `resources/resources.css`, `resources/resources.js` | Look, filters, download box (edit these) |
| `resources/site.css` | Generated from `faq.html`'s styles, so header, footer and colours match the site |
| `resources/index.html`, `resources/<slug>/index.html` | Generated pages |
| `resources.md` | Generated Markdown copy for AI agents (listed in `llms.txt`) |
| `sitemap.xml` | Only the block between `<!-- resources:start -->` and `<!-- resources:end -->` is generated |
| `images/resources/<cover>.webp` + `.jpg` | Covers, 600×800 (3:4, like a TikTok grid) |
| `images/resources/<slug>/slide-NN.webp` | Carousel slides, 540×720 |
| `files/resources/<slug>.pdf`, `<slug>-slides.pdf` | Downloads |
| `tools/test-resources.py` | Browser test (Python Playwright) |

Content sources on Google Drive: finished carousels in `My Drive\Completed Content for Upload\<name> <date>\`
(slide-NN.jpg are 1080×1440), the one-page PDFs and their editable HTML in
`My Drive\Content Brainstorm\drafts\2026-12-13-where-ai-fits-one-pager\` and `...\2026-12-13-resource-pdfs\`.

## Rules (Ron)

- Connected Commons pieces only. Not Ron's personal pieces (SFF, Reddit finds, "3 tools I built", talking heads about himself).
- Never invent facts. Text on the pages comes from the published script (`drafts\<folder>\carousel.md`) or the PDF.
  Leave out unsourced claims (the RPA "profit margins" line, "the same 4 problems as last March").
- Plain everyday English. Downloads are free; the email box is optional and only for the newsletter.
- Nothing goes live without Ron's OK on the preview.

## Add an item

1. **Covers and slides** (Python with Pillow; run from the repo root):
   ```python
   from PIL import Image; import glob, os
   slug = 'my-new-guide'
   src = sorted(glob.glob(r'H:/My Drive/Completed Content for Upload/<Folder>/*slide-*.jpg'))
   ims = [Image.open(f).convert('RGB') for f in src]
   cov = ims[0].resize((600, 800), Image.LANCZOS)
   cov.save(f'images/resources/{slug}.webp', 'WEBP', quality=82); cov.save(f'images/resources/{slug}.jpg', 'JPEG', quality=82)
   os.makedirs(f'images/resources/{slug}', exist_ok=True)
   for i, im in enumerate(ims, 1): im.resize((540, 720), Image.LANCZOS).save(f'images/resources/{slug}/slide-{i:02d}.webp', 'WEBP', quality=80)
   ims[0].save(f'files/resources/{slug}-slides.pdf', 'PDF', resolution=150, save_all=True, append_images=ims[1:], quality=80)
   ```
   For a one-page PDF cover, render page 1 and keep the top 3:4 (PyMuPDF: `clip=fitz.Rect(0, 0, w, w*4/3)`, dpi 200), then save at 600×800.
2. **Add an entry** to `items` in `resources/resources.json` (copy an existing one):
   - `slug` (lowercase-dashes, becomes `/resources/<slug>`), `title`, `label` (Free PDF / Free checklist / Free cheat sheet / Free worksheet / Carousel), `description` (1-2 lines),
     `datePosted` (YYYY-MM-DD; the day it was posted), optional `publishFrom` (hidden until that date), `topics`.
   - `cover` (file name without extension) and `coverAlt` (what the cover shows).
   - `download` (optional): `file`, `name` (the downloaded file name), `what` ("One-page checklist, A4"), optional `cover` (the PDF's own cover).
   - `slides` (optional): `dir`, `count`, `title`, `pdf`.
   - `links` (optional): `tiktok`, `instagram`, `linkedin` URLs. They show as "View on TikTok" buttons.
   - `intro` (1-2 paragraphs) and `body` (small Markdown: `## heading`, `- list`, `1. list`, `| table |` with the first row as the header, `**bold**`, `[link](/resources/other-slug)`).
3. **Build** from the repo root: `node tools/build-resources.mjs` then `node scripts/build-llms-full.js`.
   The build lists any missing files. `--all` also shows items whose `publishFrom` is in the future: for local previews only, don't commit that build.
4. **Preview:** `python -m http.server 8765 --bind 127.0.0.1` in the repo root, then open http://127.0.0.1:8765/resources/
5. **Test:** `python -I tools/test-resources.py` (needs the preview server; emails to the real Google Sheet are intercepted, never sent).
   The card counts in the test match the current list; update them when you add items.
6. **Show Ron, then commit and push the branch only after his OK.** Vercel publishes `main`.
7. **After it goes live, test the live site too:** `$env:RESOURCES_BASE='https://www.connectedcommons.co'; python -I tools/test-resources.py`.
   The local preview ignores `.vercelignore` and `vercel.json`. On 2026-12-14 the live check caught `files/` being ignored
   (every download was 404; Vercel doesn't honour `!` exceptions there) and Vercel's own Content-Disposition renaming the PDFs.

## Follow on TikTok

`tiktok` and `tiktokHandle` at the top of `resources.json` (Ron's account: @rftechstuff, confirmed 2026-12-14; the old
@rfstuff links were wrong) drive three "Follow on TikTok" spots: a button in the hub header, a line in the newsletter strip,
and a box under the slides on every item page. Remove `tiktok` to hide them all. The site footer's TikTok icon comes
from `faq.html` (hand-edited pages: faq, index, ron-foo and their .md copies, llms.txt).

## Scheduled

- **26 Dec 2026:** `one-week-firefighting-check` (worksheet + carousel) has `publishFrom: 2026-12-26`. On or after that day, run step 3,
  check, and commit, so it appears.

## Emails

The download box and the newsletter strip post to the same Google Apps Script as the scorecard (`apps-script/Code.gs`,
URL in `newsletterEndpoint`). Anything without `source=scorecard` lands in the Sheet's "Email list" tab with source
`resources: <slug>` or `resources: newsletter`. The privacy policy already covers the email list.

**Where the emails land (from 2026-12-16):** Google Sheet **"CC Website Sign-ups created 161226"** in hello@connectedcommons.co's
Drive, folder Leads (tabs "Email list" and "Scorecard"). Its script is the Apps Script project **"CC Website leads"**
(Extensions > Apps Script in that Sheet), deployed as a web app: Execute as Me (hello@), Who has access Anyone.
The old form (before 2026-12-16) had disappeared and its emails were lost; the site test now checks the real form answers.
Report emails are capped (one per address per day, 50 a day): see `MAX_REPORTS_PER_DAY` in `apps-script/Code.gs`.
Changing `Code.gs` here does nothing on its own: paste it into the project, Save, then Deploy > Manage deployments >
edit the existing deployment > New version (keeps the same URL).
