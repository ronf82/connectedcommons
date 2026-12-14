// Builds llms-full.txt: the whole site in one plain-text file for AI agents.
// Run from the repo root after changing any of the .md page copies:
//   node scripts/build-llms-full.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pages = ['index.md', 'pricing.md', 'ron-foo.md', 'faq.md', 'scorecard.md', 'resources.md'];

const strip = (md) => {
  const m = md.match(/^---\n([\s\S]*?)\n---\n/);
  const url = m && (m[1].match(/^url:\s*(.+)$/m) || [])[1];
  const body = m ? md.slice(m[0].length) : md;
  return (url ? `Source: ${url}\n\n` : '') + body.trim()
    // drop the per-page "More:" link line; the file already holds every page
    .replace(/\n+More: .*$/, '');
};

const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

const head = read('llms.txt').trim();
const out = [
  head,
  '',
  '# Full site content',
  '',
  'Below is the full text of every page on www.connectedcommons.co, so an agent can read the whole site in one request. Each page is also available on its own as Markdown: ' +
    pages.map((p) => `https://www.connectedcommons.co/${p}`).join(', ') + '.',
  ...pages.map((p) => '\n\n========================================\n\n' + strip(read(p))),
  '',
].join('\n');

fs.writeFileSync(path.join(root, 'llms-full.txt'), out);
console.log(`llms-full.txt written (${out.length} characters, ${pages.length} pages)`);
