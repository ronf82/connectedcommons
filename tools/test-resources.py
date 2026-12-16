# Browser test for /resources. Start a local server in the repo root first:
#   python -m http.server 8765 --bind 127.0.0.1
# then run:  python -I tools/test-resources.py
# Emails to the real Google Apps Script are intercepted (never sent). Update the card counts when items are added.
from playwright.sync_api import sync_playwright
import os
B=os.environ.get('RESOURCES_BASE','http://127.0.0.1:8765')
ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(channel='chrome')
    pg=br.new_page(accept_downloads=True)
    real=[]
    pg.route('https://script.google.com/**',lambda r: (real.append(r.request.post_data),r.fulfill(status=200,body='ok')))
    logs=[];pg.on('console',lambda m: logs.append(m.text))
    pg.goto(B+'/resources/')
    vis=lambda: pg.eval_on_selector_all('#r-grid .r-card',"els=>els.filter(e=>!e.hidden).length")
    ok(vis()==13,f'hub shows 13 cards in grid + featured (got {vis()})')
    pg.click('.r-chip[data-filter=carousel]'); ok(vis()==13,f'Carousels filter shows 13 (got {vis()})')
    pg.click('.r-chip[data-filter=download]'); ok(vis()==3,f'Free downloads filter shows 3 (got {vis()})')
    pg.click('.r-chip[data-filter=all]'); ok(vis()==13,'All restores 13')
    # download box: invalid email, then no email
    pg.goto(B+'/resources/rpa-vs-ai-agents/')
    pg.click('.r-item-top a[data-dl]')
    ok(pg.is_visible('#dl'),'download box opens')
    pg.fill('#dl-email','not-an-email'); pg.click('.dl-go')
    ok(pg.is_visible('#dl-error') and pg.is_visible('#dl'),'bad email shows error and box stays open')
    pg.fill('#dl-email','')
    with pg.expect_download() as d: pg.click('.dl-go')
    ok(d.value.suggested_filename=='RPA vs AI agents cheat sheet - Connected Commons.pdf',f'download with no email: {d.value.suggested_filename}')
    ok(not pg.is_visible('#dl'),'box closes after download')
    ok(not real,'no email -> nothing sent')
    # with email: the real endpoint is intercepted above, nothing reaches the Sheet
    pg.goto(B+'/resources/rpa-vs-ai-agents/')
    pg.click('.r-item-top a[data-dl]'); pg.fill('#dl-email','test@example.com')
    with pg.expect_download() as d2: pg.click('.dl-go')
    pg.wait_for_timeout(600)
    ok(bool(real) and 'test%40example.com' in real[-1] and 'source=resources%3A+rpa-vs-ai-agents' in real[-1] and 'website=' in real[-1],f'email goes to the Email list collector (intercepted): {real[-1:]}')
    # slides download (no dialog bypass): carousel-only page
    pg.goto(B+'/resources/what-are-ai-evals/')
    pg.click('.r-item-top a[data-dl]'); pg.fill('#dl-email','')
    with pg.expect_download() as d3: pg.click('.dl-go')
    ok(d3.value.suggested_filename.endswith('.pdf'),f'slides PDF downloads: {d3.value.suggested_filename}')
    # close button
    pg.click('.r-item-top a[data-dl]'); pg.click('.dl-x'); ok(not pg.is_visible('#dl'),'close button closes box')
    # newsletter strip
    pg.goto(B+'/resources/')
    pg.fill('#signup-email','bad'); pg.click('.r-signup-form .btn')
    ok("doesn't look right" in pg.inner_text('.r-signup-msg'),'strip rejects bad email')
    pg.fill('#signup-email','a@b.co'); pg.click('.r-signup-form .btn'); pg.wait_for_timeout(600)
    ok('source=resources%3A+newsletter' in (real[-1] if real else ''),'strip sends source resources: newsletter')
    ok("on the list" in pg.inner_text('.r-signup-msg'),'strip thanks valid email')
    # broken links/images on every page
    pages=['/resources/']+[a for a in pg.eval_on_selector_all('#r-grid a, .r-featured h2 a','els=>els.map(e=>e.getAttribute("href"))')]
    ok(len(set(pages))==15,f'hub links to 14 item pages ({len(set(pages))-1})')
    bad=[]
    for u in dict.fromkeys(pages):
        pg.goto(B+u.rstrip('/')+'/')
        for src in pg.eval_on_selector_all('img','els=>els.map(e=>e.getAttribute("src"))')+pg.eval_on_selector_all('a[href^="/files"]','els=>els.map(e=>e.getAttribute("href"))'):
            r=pg.request.get(B+src)
            if r.status!=200: bad.append((u,src,r.status))
    ok(not bad,f'all images and files load on {len(dict.fromkeys(pages))} pages {bad[:5]}')
    # Follow on TikTok (@rftechstuff), and no old @rfstuff links anywhere
    TT='https://www.tiktok.com/@rftechstuff'
    pg.goto(B+'/resources/')
    ok(pg.locator(f'.r-hero a[data-follow=tiktok][href="{TT}"]').count()==1,'hub header has Follow @rftechstuff')
    ok(pg.locator(f'.r-signup a[data-follow=tiktok][href="{TT}"]').count()==1,'newsletter strip has Follow @rftechstuff')
    pg.goto(B+'/resources/ai-audit-finance/')
    ok(pg.locator(f'.r-followbox a[data-follow=tiktok][href="{TT}"]').count()==1,'item page has the follow box')
    old=[]
    for u in ['/','/faq','/ron-foo','/pricing','/resources/','/resources/ai-audit-finance/']:
        pg.goto(B+u); old+=[(u,h) for h in pg.eval_on_selector_all('a[href*="tiktok.com"]','els=>els.map(e=>e.href)') if '@rfstuff' in h]
    ok(not old,f'no links to the old @rfstuff {old[:3]}')
    # homepage still renders with the new link
    pg.goto(B+'/'); pg.wait_for_timeout(2500)
    ok(pg.locator('a[href="/resources"]').count()>=1,'homepage shows Resources link')
    # the real form must exist: one post with only the spam-trap field, which the form ignores (saves and sends nothing).
    # Added 2026-12-16 after the old form turned out to be gone while the intercepted tests still passed.
    import json, urllib.request, urllib.parse
    ep=json.load(open(os.path.join(os.path.dirname(__file__),'..','resources','resources.json'),encoding='utf-8'))['newsletterEndpoint']
    try: r=urllib.request.urlopen(urllib.request.Request(ep,data=urllib.parse.urlencode({'website':'site-test'}).encode()),timeout=30); live=(r.status,r.read(50).decode(errors='replace').strip())
    except Exception as e: live=(getattr(e,'code','error'),str(e)[:80])
    ok(live==(200,'ok'),f'the real email form answers (got {live})')
    sc=open(os.path.join(os.path.dirname(__file__),'..','scorecard.html'),encoding='utf-8').read()
    ok(ep in sc,'scorecard uses the same email form as Resources')
    print('requests intercepted (never sent to the real Sheet):',len(real))
    br.close()
