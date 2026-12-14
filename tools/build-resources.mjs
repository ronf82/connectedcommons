// Builds the Resources section from resources/resources.json.
// Run from the repo root after changing that file:   node tools/build-resources.mjs
//   --all   also build items whose publishFrom date is still in the future (local preview only; don't commit that build)
//
// Writes:
//   resources/index.html, resources/<slug>/index.html   plain HTML, so search engines and AI agents read every word
//   resources/site.css     the shared look, copied from faq.html's <style> so the header, footer and colours stay identical
//   resources.md           Markdown copy for AI agents (like /faq.md); then run: node scripts/build-llms-full.js
//   sitemap.xml            only the block between the "resources" markers is replaced
// No dependencies.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const data = JSON.parse(readFileSync(join(ROOT, 'resources/resources.json'), 'utf8'));
const SITE = data.site.replace(/\/$/, '');
const includeAll = process.argv.includes('--all');
const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

const items = data.items
  .filter(it => includeAll || !it.publishFrom || it.publishFrom <= today)
  .sort((a, b) => b.datePosted.localeCompare(a.datePosted));
const skipped = data.items.filter(it => !items.includes(it));

// ---------- helpers ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceDate = d => { const [y, m, day] = d.split('-'); return `${+day} ${MONTHS[+m - 1]} ${y}`; };
const fileUrl = f => (f.startsWith('/') ? f : `/files/resources/${f}`);
const coverUrl = (name, ext = 'webp') => `/images/resources/${name}.${ext}`;
const itemUrl = it => `/resources/${it.slug}`;
const kinds = it => [it.download && 'download', it.slides && 'carousel', it.video && 'video'].filter(Boolean);
const plain = s => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[(.+?)\]\((.+?)\)/g, '$1');
const mdLinks = s => s.replace(/\]\(\//g, `](${SITE}/`);

function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
}

// Tiny markdown: "## " headings, "- " lists, "1. " lists, "| a | b |" tables (first row = header), paragraphs.
function md(src) {
  const out = [];
  for (const block of src.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n');
    let i = 0;
    while (i < lines.length) {
      const l = lines[i];
      if (l.startsWith('## ')) { out.push(`<h2>${inline(l.slice(3))}</h2>`); i++; continue; }
      if (l.startsWith('- ')) {
        const lis = []; while (i < lines.length && lines[i].startsWith('- ')) lis.push(`<li>${inline(lines[i++].slice(2))}</li>`);
        out.push(`<ul>${lis.join('')}</ul>`); continue;
      }
      if (/^\d+\. /.test(l)) {
        const lis = []; while (i < lines.length && /^\d+\. /.test(lines[i])) lis.push(`<li>${inline(lines[i++].replace(/^\d+\. /, ''))}</li>`);
        out.push(`<ol>${lis.join('')}</ol>`); continue;
      }
      if (l.startsWith('|')) {
        const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++].replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
        const [head, ...body] = rows;
        out.push(`<div class="r-table"><table><thead><tr>${head.map(c => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${
          body.map(r => `<tr>${r.map((c, j) => j === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      const para = []; while (i < lines.length && !/^(## |- |\d+\. |\|)/.test(lines[i])) para.push(lines[i++]);
      out.push(`<p>${inline(para.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

// Markdown version of the body for resources.md: tables as "Department: a; b" lines (easier for agents to read).
function bodyToMd(src) {
  return mdLinks(src).replace(/((?:^\|.*\n?)+)/gm, table => {
    const rows = table.trim().split('\n').map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    const [head, ...body] = rows;
    return body.map(r => `- **${r[0]}**: ${r.slice(1).map((c, j) => `${head[j + 1]}: ${c}`).join('. ')}.`).join('\n') + '\n';
  });
}

// ---------- shared look: header, footer and styles from faq.html ----------
const faq = readFileSync(join(ROOT, 'faq.html'), 'utf8').replace(/\r\n/g, '\n');
function absolutise(html) {
  return html
    .replace(/href="(?:\/)?(faq|ron-foo|privacy-policy|terms-of-use|cookie-policy|pricing|scorecard)\.html"/g, 'href="/$1"')
    .replace(/src="images\//g, 'src="/images/')
    .replace(/ aria-current="page"/g, '')
    // faq.html may already link to Resources; drop it so it's added exactly once below
    .replace(/<a class="nav-link optional" href="\/resources">Resources<\/a>\n?\s*/g, '')
    .replace(/<a href="\/resources">Resources<\/a>/g, '');
}
const HEADER_RAW = absolutise(faq.match(/<header class="site-nav">[\s\S]*?<\/header>/)[0]);
const FOOTER_RAW = absolutise(faq.match(/<footer>[\s\S]*?<\/footer>/)[0]);
const header = cur => HEADER_RAW.replace(/(<a class="nav-link optional" href="\/faq">FAQ<\/a>)/,
  `$1\n      <a class="nav-link optional" href="/resources"${cur ? ` aria-current="${cur}"` : ''}>Resources</a>`);
const footer = () => FOOTER_RAW.replace(/(<a href="\/faq">FAQ<\/a>)/, '$1<a href="/resources">Resources</a>');
const SITE_CSS = '/* Generated by tools/build-resources.mjs from faq.html. Do not edit; edit faq.html or resources/resources.css. */\n' +
  faq.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/url\('css\//g, "url('/css/").trim() + '\n';

const ORG_ID = SITE + '/#org';
const WEBSITE_ID = SITE + '/#website';

function page({ title, description, path, image, type = 'website', jsonld, body, cur, mdAlt }) {
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#2F3235">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${mdAlt ? `<link rel="alternate" type="text/markdown" href="${mdAlt}" title="Resources as Markdown, for AI agents">\n` : ''}<link rel="alternate" type="text/plain" href="/llms.txt" title="Site summary for AI agents (llms.txt)">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Connected Commons">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE + image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE + image}">
<link rel="icon" href="/images/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/images/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
${jsonld.map(j => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
<link rel="stylesheet" href="/resources/site.css">
<link rel="stylesheet" href="/resources/resources.css">
</head>
<body data-newsletter="${esc(data.newsletterEndpoint || '')}">

${header(cur)}
<main>
${body}
</main>

${footer()}

${dialog()}
<script src="/resources/resources.js" defer></script>
<script src="/cookie-consent.js?v=m1" defer></script>
</body>
</html>
`;
}

function dialog() {
  return `<dialog class="dl" id="dl" aria-labelledby="dl-title">
  <form method="dialog" id="dl-form" class="dl-form" novalidate>
    <button class="dl-x" type="submit" value="cancel" formnovalidate aria-label="Close">&times;</button>
    <p class="eyebrow">Free download</p>
    <h2 id="dl-title">Your guide is ready.</h2>
    <p class="dl-text">Want more guides like this? Leave your email for our newsletter: occasional tips and new guides from Connected Commons. Unsubscribe any time. See our <a href="/privacy-policy">Privacy Policy</a>.</p>
    <label class="dl-label" for="dl-email">Email <span>(optional)</span></label>
    <input class="r-input" type="email" id="dl-email" name="email" autocomplete="email" placeholder="you@company.com">
    <p class="dl-error" id="dl-error" hidden>That email doesn't look right. Fix it, or clear the box to just download.</p>
    <button class="btn btn-primary dl-go" type="submit" value="download">Download</button>
    <p class="dl-small">No email? Just press Download.</p>
  </form>
</dialog>`;
}

// "Follow on TikTok": the account comes from resources.json (tiktok, tiktokHandle); the icon is faq.html's footer TikTok icon.
const TIKTOK_ICON = (faq.match(/<a href="https:\/\/www\.tiktok\.com[^>]*>(<svg[\s\S]*?<\/svg>)/) || [])[1] || '';
const followLink = (label, cls = '') => data.tiktok
  ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(data.tiktok)}" target="_blank" rel="noopener me" data-follow="tiktok">${label}</a>` : '';
const followButton = cls => followLink(`${TIKTOK_ICON}<span>Follow ${esc(data.tiktokHandle || 'us')} on TikTok</span>`, `${cls} r-follow`);

const dlButton = (it, label = 'Download free', cls = 'btn btn-primary') =>
  `<a class="${cls}" href="${fileUrl(it.download.file)}" download="${esc(it.download.name)}" data-dl data-resource="${esc(it.slug)}">${label}</a>`;
const slidesButton = (it, cls) =>
  `<a class="${cls}" href="${fileUrl(it.slides.pdf)}" download data-dl data-resource="${esc(it.slug)}-slides">Download the slides (PDF)</a>`;

function card(it, h = 'h3') {
  return `<li class="r-card" data-kinds="${kinds(it).join(' ')}">
  <a href="${itemUrl(it)}">
    <span class="r-cover"><img src="${coverUrl(it.cover)}" alt="${esc(it.coverAlt)}" width="600" height="800" loading="lazy" decoding="async"></span>
    <span class="r-card-body">
      <span class="r-kicker">${esc(it.label)} · <time datetime="${it.datePosted}">${niceDate(it.datePosted)}</time></span>
      <${h} class="r-card-title">${esc(it.title)}</${h}>
      <span class="r-desc">${esc(it.description)}</span>
    </span>
  </a>
</li>`;
}

// ---------- hub page ----------
const featured = items.find(it => it.slug === data.featured) || items[0];
const gridItems = items.filter(it => it !== featured);
const kindsPresent = new Set(items.flatMap(kinds));
const chips = [['all', 'All'], ['download', 'Free downloads'], ['carousel', 'Carousels'], ['video', 'Videos']]
  .filter(([k]) => k === 'all' || kindsPresent.has(k))
  .map(([k, label]) => `<button type="button" class="r-chip" data-filter="${k}" aria-pressed="${k === 'all'}">${label}</button>`).join('\n      ');

const hubTitle = 'Free Guides for Growing Businesses | Connected Commons';
const hubDesc = 'Free one-page guides, checklists and explainers on AI and operations for small and growing businesses in Singapore and Southeast Asia. Download free, no sign-up needed.';
const hubBody = `<section class="band dots-dark r-hero">
  <div class="wrap r-wide">
    <p class="eyebrow">Resources</p>
    <h1 style="margin-top:16px">Free guides for <span class="mark">growing businesses</span>.</h1>
    <p class="lead">Practical guides on AI and operations, so your team spends less time firefighting and more time growing. Free to download, no sign-up needed.</p>
    ${data.tiktok ? `<p class="r-follow-line">More bite-size carousels on TikTok. ${followButton('btn btn-ghost r-btn-sm')}</p>` : ''}
    <div class="r-filters" role="group" aria-label="Filter resources">
      ${chips}
    </div>
  </div>
</section>

<section class="band dots-light r-list">
  <div class="wrap r-wide">
    <article class="r-featured" data-kinds="${kinds(featured).join(' ')}">
      <a class="r-featured-cover" href="${itemUrl(featured)}"><img src="${coverUrl(featured.cover)}" alt="${esc(featured.coverAlt)}" width="600" height="800"></a>
      <div>
        <p class="eyebrow">${esc(featured.label)} · <time datetime="${featured.datePosted}">${niceDate(featured.datePosted)}</time></p>
        <h2><a href="${itemUrl(featured)}">${esc(featured.title)}</a></h2>
        <p class="r-desc-lg">${esc(featured.description)}</p>
        <div class="ctas">
          ${featured.download ? dlButton(featured) : ''}
          <a class="btn r-btn-line" href="${itemUrl(featured)}">What's inside <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </article>

    <ul class="r-grid" id="r-grid">
${gridItems.map(it => card(it)).join('\n')}
    </ul>
    <p class="r-empty" id="r-empty" hidden>Nothing here yet. More coming soon.</p>
  </div>
</section>

${signup()}`;

function signup() {
  return `<section class="band dots-dark r-signup" aria-labelledby="signup-title">
  <div class="wrap r-wide r-signup-grid">
    <div>
      <p class="eyebrow">Newsletter</p>
      <h2 id="signup-title" style="margin-top:12px">New guides, <span class="mark">in your inbox</span>.</h2>
      <p class="lead">Occasional tips and new guides from Connected Commons. Unsubscribe any time. See our <a href="/privacy-policy">Privacy Policy</a>.</p>
      ${data.tiktok ? `<p class="r-signup-alt">Prefer TikTok? ${followLink(`Follow ${esc(data.tiktokHandle)}`)} for new carousels.</p>` : ''}
    </div>
    <form class="r-signup-form" data-signup novalidate>
      <label class="r-sr" for="signup-email">Email</label>
      <input class="r-input r-input-dark" type="email" id="signup-email" name="email" autocomplete="email" placeholder="you@company.com" required>
      <button class="btn btn-primary" type="submit">Subscribe</button>
      <p class="r-signup-msg" role="status" hidden></p>
    </form>
  </div>
</section>`;
}

const hubLd = [
  { '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': SITE + '/resources#page', url: SITE + '/resources', name: 'Free guides for growing businesses',
    description: hubDesc, isPartOf: { '@id': WEBSITE_ID }, about: { '@id': ORG_ID }, publisher: { '@id': ORG_ID },
    mainEntity: { '@type': 'ItemList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + itemUrl(it), name: it.title })) } },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
    { '@type': 'ListItem', position: 2, name: 'Resources', item: SITE + '/resources' }] },
];

// clear old item pages so removed items disappear
for (const e of readdirSync(join(ROOT, 'resources'), { withFileTypes: true })) {
  if (e.isDirectory()) rmSync(join(ROOT, 'resources', e.name), { recursive: true });
}
writeFileSync(join(ROOT, 'resources/site.css'), SITE_CSS);
writeFileSync(join(ROOT, 'resources/index.html'), page({ title: hubTitle, description: hubDesc, path: '/resources', image: coverUrl(featured.cover, 'jpg'), jsonld: hubLd, body: hubBody, cur: 'page', mdAlt: '/resources.md' }));

// ---------- item pages ----------
function related(it) {
  const score = o => o.topics.filter(t => it.topics.includes(t)).length;
  return items.filter(o => o !== it).sort((a, b) => score(b) - score(a) || b.datePosted.localeCompare(a.datePosted)).slice(0, 3);
}

for (const it of items) {
  const d = it.download, s = it.slides, links = it.links || {};
  const linkBtns = [['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn']]
    .filter(([k]) => links[k]).map(([k, n]) => `<a class="btn btn-ghost" href="${esc(links[k])}" target="_blank" rel="noopener">View on ${n}</a>`).join('\n        ');

  const slidesHtml = s ? `<section class="r-slides" aria-labelledby="slides-title">
      <div class="r-slides-head"><h2 id="slides-title">${esc(s.title)}</h2>${s.pdf ? slidesButton(it, 'btn r-btn-line r-btn-sm') : ''}</div>
      <ol class="r-slide-row">${Array.from({ length: s.count }, (_, i) => {
        const n = String(i + 1).padStart(2, '0');
        return `<li><img src="/images/resources/${s.dir}/slide-${n}.webp" alt="${esc(it.title)}, slide ${i + 1} of ${s.count}" width="540" height="720" loading="lazy" decoding="async"></li>`;
      }).join('')}</ol>
    </section>` : '';

  const dlBox = d ? `<aside class="r-dlbox">
      ${d.cover || it.cover ? `<img src="${coverUrl(d.cover || it.cover)}" alt="" width="600" height="800" loading="lazy">` : ''}
      <div>
        <p class="eyebrow">Free download</p>
        <h2>${esc(it.title)}</h2>
        <p>${esc(d.what)}. Free, no sign-up needed.</p>
        ${dlButton(it)}
      </div>
    </aside>` : '';

  const body = `<section class="band dots-dark r-item-hero">
  <div class="wrap r-wide">
    <nav class="r-crumbs" aria-label="Breadcrumb"><a href="/resources">Resources</a> <span aria-hidden="true">›</span> <span aria-current="page">${esc(it.title)}</span></nav>
    <div class="r-item-top">
      <img class="r-item-cover" src="${coverUrl(it.cover)}" alt="${esc(it.coverAlt)}" width="600" height="800">
      <div>
        <p class="eyebrow">${esc(it.label)} · <time datetime="${it.datePosted}">${niceDate(it.datePosted)}</time></p>
        <h1 class="r-item-title">${esc(it.title)}</h1>
        <p class="lead">${esc(it.description)}</p>
        <div class="ctas">
        ${d ? dlButton(it) : ''}
        ${s && s.pdf ? slidesButton(it, d ? 'btn btn-ghost' : 'btn btn-primary') : ''}
        ${linkBtns}
        </div>
        <p class="r-topics">${it.topics.map(t => `<span>${esc(t)}</span>`).join('')}</p>
      </div>
    </div>
  </div>
</section>

<section class="band dots-light">
  <div class="wrap r-wide">
    <article class="r-prose">
${it.intro.map(p => `      <p class="r-intro">${inline(p)}</p>`).join('\n')}
${md(it.body)}
    </article>
    ${dlBox}
    ${slidesHtml}
    ${data.tiktok ? `<aside class="r-followbox" aria-label="Follow on TikTok">
      <div>
        <p class="eyebrow">On TikTok</p>
        <h2>Liked this? There's more on TikTok.</h2>
        <p>Bite-size carousels on AI and operations for growing businesses.</p>
      </div>
      ${followButton('btn btn-primary')}
    </aside>` : ''}
    <section class="r-more" aria-labelledby="more-title">
      <h2 id="more-title">More like this</h2>
      <ul class="r-grid r-grid-3">
${related(it).map(o => card(o)).join('\n')}
      </ul>
      <p class="r-all"><a href="/resources">All resources <span aria-hidden="true">→</span></a></p>
    </section>
  </div>
</section>

<section class="band dots-dark r-help">
  <div class="wrap r-wide">
    <h2>Want help putting this <span class="mark">into practice</span>?</h2>
    <p class="lead">Tell us what's slowing the business down. We'll find the root cause and the fix that fits.</p>
    <div class="ctas">
      <a class="btn btn-primary" href="${esc(data.whatsapp)}" target="_blank" rel="noopener">Chat on WhatsApp</a>
      <a class="btn btn-ghost" href="${esc(data.calendar)}" target="_blank" rel="noopener">Book a call</a>
    </div>
  </div>
</section>`;

  const ld = [
    { '@context': 'https://schema.org', '@type': d ? 'DigitalDocument' : 'CreativeWork', '@id': SITE + itemUrl(it) + '#resource',
      name: it.title, headline: it.title, description: it.description, url: SITE + itemUrl(it), image: SITE + coverUrl(it.cover, 'jpg'),
      datePublished: it.datePosted, inLanguage: 'en', keywords: it.topics.join(', '), isAccessibleForFree: true,
      isPartOf: { '@id': SITE + '/resources#page' }, author: { '@id': ORG_ID }, publisher: { '@id': ORG_ID },
      ...(d ? { encodingFormat: 'application/pdf', associatedMedia: { '@type': 'MediaObject', contentUrl: SITE + fileUrl(d.file), encodingFormat: 'application/pdf' } } : {}) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Resources', item: SITE + '/resources' },
      { '@type': 'ListItem', position: 3, name: it.title, item: SITE + itemUrl(it) }] },
  ];
  mkdirSync(join(ROOT, 'resources', it.slug), { recursive: true });
  writeFileSync(join(ROOT, 'resources', it.slug, 'index.html'), page({
    title: `${it.title} | Connected Commons`, description: it.description, path: itemUrl(it),
    image: coverUrl(it.cover, 'jpg'), type: 'article', jsonld: ld, body, cur: 'true', mdAlt: '/resources.md',
  }));
}

// ---------- Markdown copy for AI agents ----------
const mdOut = `---
title: Free guides for growing businesses
url: ${SITE}/resources
---

# Free guides for growing businesses

Practical guides on AI and operations from Connected Commons, for small and growing businesses in Singapore and Southeast Asia. Every guide is free to download, with no sign-up needed. Leaving an email (optional) adds you to the newsletter, and you can unsubscribe any time.
${data.tiktok ? `\nMore carousels on TikTok: ${data.tiktok}\n` : ''}

${items.map(it => `## ${it.title}

- Page: ${SITE}${itemUrl(it)}
- Type: ${it.label}. Posted ${niceDate(it.datePosted)}. Topics: ${it.topics.join(', ')}.
${it.download ? `- Free PDF: ${SITE}${fileUrl(it.download.file)} (${it.download.what})\n` : ''}${it.slides?.pdf ? `- Carousel slides (PDF): ${SITE}${fileUrl(it.slides.pdf)}\n` : ''}
${it.description}

${it.intro.map(p => mdLinks(p)).join('\n\n')}

${bodyToMd(it.body).replace(/^## /gm, '### ')}
`).join('\n')}
More: ${SITE}/llms.txt
`;
writeFileSync(join(ROOT, 'resources.md'), mdOut);

// ---------- sitemap: replace only the resources block ----------
const smPath = join(ROOT, 'sitemap.xml');
let sm = readFileSync(smPath, 'utf8').replace(/\r\n/g, '\n');
const block = `  <!-- resources:start (generated by tools/build-resources.mjs) -->
${[['/resources', items[0]?.datePosted || today], ...items.map(it => [itemUrl(it), it.datePosted])]
  .map(([p, d]) => `  <url>\n    <loc>${SITE}${p}</loc>\n    <lastmod>${d}</lastmod>\n  </url>`).join('\n')}
  <!-- resources:end -->`;
sm = /<!-- resources:start[\s\S]*?<!-- resources:end -->/.test(sm)
  ? sm.replace(/ *<!-- resources:start[\s\S]*?<!-- resources:end -->/, block)
  : sm.replace('</urlset>', block + '\n</urlset>');
writeFileSync(smPath, sm);

// ---------- report ----------
console.log(`Built ${items.length} resource page(s)${includeAll ? ' (PREVIEW: scheduled items included, do not commit this build)' : ''}.`);
if (skipped.length) console.log(`Waiting for their date: ${skipped.map(it => `${it.slug} (${it.publishFrom})`).join(', ')}`);
if (!data.newsletterEndpoint) console.log('WARNING: newsletterEndpoint is empty. Emails will NOT be saved.');
for (const it of items) {
  for (const f of [it.download && fileUrl(it.download.file), it.slides?.pdf && fileUrl(it.slides.pdf), coverUrl(it.cover)].filter(Boolean)) {
    if (!existsSync(join(ROOT, f))) console.log(`MISSING FILE: ${f} (for ${it.slug})`);
  }
}
console.log('Next: node scripts/build-llms-full.js  (refreshes llms-full.txt with resources.md)');
