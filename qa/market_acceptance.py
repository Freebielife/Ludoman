"""Market-content regression on the actual standalone Ludoman file."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path.cwd()
html=(root/'index.html').read_text();client=(root/'data/client-snapshot.json').read_text();expected=json.loads(client)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
    for width in (320,390,800,1280):
        page=browser.new_page(viewport={'width':width,'height':900});errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.route('**/*',lambda route:route.fulfill(status=200,content_type='application/json',body=client) if 'snapshot.json' in route.request.url else route.abort())
        page.set_content(html,wait_until='load')
        page.wait_for_function("syncState.phase==='success'")
        stats=expected['market']['stats']
        assert page.locator('#stats .stat b').all_text_contents()[:3]==[str(stats['trades_buy']),str(stats['trades_sell']),str(stats['unique_buyers'])+' / '+str(stats['unique_sellers'])]
        assert all('USD' in x for x in page.locator('#stats .stat small').all_text_contents()[:2])
        assert page.evaluate("indexedTradeRows().every(r=>r.wallet&&Number.isFinite(r.estimatedTokens))")
        assert page.locator('#feed .operationRow').count()>0
        assert page.locator('#feed .opDex[data-dex="dedust"]').count()>0
        assert page.locator('#feed .opDex[data-dex="ston"]').count()>0
        for currency in (0,1):
            page.locator('#currency button').nth(currency).click()
            for period in range(6):
                page.locator('#periods button').nth(period).click()
                assert page.locator('#lastPrice').inner_text()!='—'
                labels=page.locator('#plot .valuationTick').all_text_contents()
                assert len(labels)==4 and len(set(labels))==4,labels
                assert page.locator('#plot svg').count()==1
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#periods button').nth(1).click()
        assert 'USD' in page.locator('#volumeBuys').inner_text()
        assert not page.locator('#volumeSells').inner_text()
        # Unavailable raw source cannot replace a successful independent daily total.
        page.evaluate("snapshot.trades.complete=false;snapshot.errors=['trades','tradeHistory'];stats()")
        assert page.locator('#stats .stat b').all_text_contents()[:2]==[str(stats['trades_buy']),str(stats['trades_sell'])]
        page.locator('#dexFilters button').nth(2).click()
        assert page.locator('#feed .opDex[data-dex="ston"]').count()==0
        assert not errors,errors
        (root/'build').mkdir(exist_ok=True)
        page.screenshot(path=str(root/'build'/f'market-review-{width}.png'),full_page=True)
        page.close()
        print('Market content passed',width,flush=True)
    page=browser.new_page(viewport={'width':390,'height':900})
    page.route('**/*',lambda route:route.abort())
    page.set_content(html,wait_until='load')
    assert all(x!='—' for x in page.locator('#stats .stat b').all_text_contents()[:3])
    assert page.locator('#lastPrice').inner_text()!='—'
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    browser.close()
print('Daily totals, both currencies, six periods, DEX filters, distinct ticks and offline content passed')
