const {test}=require('node:test');
const assert=require('node:assert/strict');
const {marketCapSeries}=require('../web/market-cap.js');
const row=(time,ludoman,ton=1)=>({time,ludoman:String(ludoman),ton:String(ton),tx:String(time),kind:'buy'});
const snapshot=rows=>({holders:{totalSupply:'1000000'},trades:{asOf:200,since:1,rows}});
test('fewer tokens per TON raises valuation; baseline uses the last earlier trade',()=>{
 const d=marketCapSeries(snapshot([row(190,50),row(90,100)]),100);
 assert.equal(d.latestCap,20000);assert.equal(d.change,100);assert.equal(d.points[0].time,100);assert.equal(d.points[0].row.time,90);assert.equal(d.partial,false);
});
test('missing supply does not fabricate a market cap',()=>{
 const s=snapshot([row(190,50)]);delete s.holders;
 assert.equal(marketCapSeries(s,100).latestCap,null);assert.deepEqual(marketCapSeries(s,100).points,[]);
});
test('same bucket retains a spike followed by a return to the initial level',()=>{
 const d=marketCapSeries(snapshot([row(110,100),row(111,10),row(112,200),row(113,100)]),100,1);
 assert.equal(d.high,100000);assert.equal(d.low,5000);assert.equal(d.points.length,4);
});
test('no recent trades carries last observed value and reports zero new trades',()=>{
 const d=marketCapSeries(snapshot([row(90,100)]),100);
 assert.equal(d.latestCap,10000);assert.equal(d.tradeCount,0);assert.equal(d.change,0);assert.equal(d.points[0].time,100);
});
test('incomplete history is marked partial and invalid/future rows are excluded',()=>{
 const d=marketCapSeries(snapshot([row(120,100),row(190,50),row(195,0),row(210,1)]),100);
 assert.equal(d.partial,true);assert.equal(d.tradeCount,2);assert.equal(d.latest.time,190);assert.equal(d.change,100);
});
test('historical estimate deliberately uses the supplied current total supply',()=>{
 const s=snapshot([row(90,100),row(190,50)]);const a=marketCapSeries(s,100);s.holders.totalSupply='500000';const b=marketCapSeries(s,100);
 assert.equal(b.latestCap,a.latestCap/2);assert.equal(b.change,a.change);
});
test('USD uses the applicable historical rate and filters out DeDust prices',()=>{
 const s=snapshot([
  {...row(90,100),dex:'STON.fi'},
  {...row(170,50),dex:'STON.fi'},
  {...row(190,10),dex:'DeDust'}
 ]);
 s.rates={rows:[[80,2],[150,3],[180,4]]};
 const d=marketCapSeries(s,100,60,'USD');
 assert.deepEqual(d.points.map(p=>p.cap),[20000,60000,80000]);
 assert.equal(d.latestCap,80000);
 assert.equal(d.change,300);
});
test('USD stays empty without rates and GRAM remains available',()=>{
 const s=snapshot([row(190,100)]);
 assert.equal(marketCapSeries(s,100,60,'USD').latestCap,null);
 assert.equal(marketCapSeries(s,100).latestCap,10000);
});

const {marketStats,valuationAxisLabels}=require('../web/market-cap.js');
const PRIMARY='EQDUK1q0zadi3cWKYZrqtIIavMazqgYKIFYRDBBhlIPTxQAV';
test('primary coverage remains usable when a separate DeDust pool is unavailable',()=>{
 const s=snapshot([{...row(90,100),pool:PRIMARY},{...row(190,50),pool:PRIMARY}]);
 s.trades.since=200;s.trades.complete=false;s.trades.coveredPools={[PRIMARY]:1};s.trades.poolAsOf={[PRIMARY]:200};s.trades.failed=['missing-dedust'];
 const d=marketCapSeries(s,100);assert.equal(d.partial,false);assert.equal(d.change,100);
});
test('another STON.fi pair cannot change the primary-pool valuation',()=>{
 const s=snapshot([{...row(190,50),dex:'STON.fi',pool:PRIMARY},{...row(195,1),dex:'STON.fi',pool:'other'}]);
 assert.equal(marketCapSeries(s,100).latestCap,20000);
});
test('small price range produces distinct valuation axis ticks in both languages',()=>{
 for(const lang of ['ru','en']){
  const labels=valuationAxisLabels(56228,56313,4,lang);assert.equal(new Set(labels).size,4);
  assert(labels.every(x=>x.length<18));
 }
});
const indexedFixture=()=>{
 const now=Math.floor(Date.now()/1000/60)*60+30;
 const candles=[{time:now-150,open:2,high:8,low:1,close:3,volume:20,trades:1},{time:now-90,open:3,high:3,low:3,close:3,volume:0,trades:0},{time:now-30,open:3,high:3,low:3,close:3,volume:0,trades:0}];
 return {token:'LUDO',holders:{totalSupply:'100'},market:{token:'LUDO',primaryPool:PRIMARY,asOf:now,candles:{usd:{minute:{pool:PRIMARY,asOf:now,resolution:60,candles}},ton:{minute:{pool:PRIMARY,asOf:now,resolution:60,candles:candles.map(r=>({...r,open:r.open*2,high:r.high*2,low:r.low*2,close:r.close*2}))}}}}};
};
test('OHLC retains spikes while flat fill does not become a fresh trade',()=>{
 const s=indexedFixture(),d=marketCapSeries(s,120,1,'USD');
 assert.equal(d.latestCap,300);assert.equal(d.low,100);assert.equal(d.high,800);assert.equal(d.change,50);assert.equal(d.tradeCount,1);
 assert.equal(d.latest.time,s.market.asOf-150);assert.equal(d.partial,false);assert(d.points.some(p=>p.observed===false));
 assert(d.points.some(p=>p.cap===800));assert.equal(marketCapSeries(s,120,1,'GRAM').latestCap,600);
});
test('missing leading candles falls back to a coarser complete interval',()=>{
 const s=indexedFixture(),short=s.market.candles.ton.minute;s.market.candles.ton.hour={...short,resolution:3600,candles:[{time:short.asOf-3600,open:1,high:2,low:1,close:2,trades:1,volume:1}]};
 short.candles=short.candles.slice(-1);
 const d=marketCapSeries(s,120,1,'GRAM');assert.equal(d.resolution,3600);assert.equal(d.latestCap,200);
});
test('wrong candle pool and insufficient history cannot supply an indexed chart',()=>{
 const s=indexedFixture();assert.equal(marketCapSeries(s,10000,1,'USD').candleRows,undefined);
 s.market.candles.usd.minute.pool='wrong';assert.equal(marketCapSeries(s,120,1,'USD').candleRows,undefined);
});
test('all-pool daily stats do not depend on raw DeDust completeness',()=>{
 const now=Date.now()/1000,s=indexedFixture();s.trades={complete:false};s.market.stats={asOf:now,from:now-86400,to:now,volume_total:14,volume_buy:8,volume_sell:6,trades_total:4,trades_buy:2,trades_sell:2,unique_traders:3,unique_buyers:2,unique_sellers:2};
 assert.equal(marketStats(s).trades_sell,2);
 s.market.stats.asOf=now-86401;assert.equal(marketStats(s),null);
});
test('partial boundary candles cannot count trades outside the requested window',()=>{
 const s=indexedFixture(),end=s.market.asOf,start=end-120;
 s.market.recent={asOf:end,coveredSince:start-100,rows:[{pool:PRIMARY,time:start-1,volume_usd:90},{pool:PRIMARY,time:end-20,volume_usd:10}]};
 const d=marketCapSeries(s,120,60,'USD');
 assert.equal(d.volumeComplete,true);assert.equal(d.tradeCount,1);assert.equal(d.volumeRows.reduce((n,r)=>n+r.volume,0),10);
 delete s.market.recent;const missing=marketCapSeries(s,120,60,'USD');assert.equal(missing.volumeComplete,false);
});
