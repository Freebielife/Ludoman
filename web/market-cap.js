/* Estimated valuation in GRAM or USD, with no external chart library. */
(function(root){
  const PRIMARY='EQDUK1q0zadi3cWKYZrqtIIavMazqgYKIFYRDBBhlIPTxQAV';
  function marketStats(snapshot,now=Date.now()/1000){
    const market=snapshot.market,s=market?.stats;
    if(!s||market.token!==snapshot.token||s.asOf>now+300||now-s.asOf>86400||s.to-s.from!==86400)return null;
    const keys=['volume_total','volume_buy','volume_sell','trades_total','trades_buy','trades_sell','unique_traders','unique_buyers','unique_sellers'];
    if(keys.some(k=>!Number.isFinite(s[k])||s[k]<0)||s.trades_total!==s.trades_buy+s.trades_sell)return null;
    return s;
  }
  function valuationAxisLabels(min,max,count=4,locale='ru'){
    const scale=Math.abs(max)>=1e9?1e9:Math.abs(max)>=1e6?1e6:Math.abs(max)>=1e3?1e3:1;
    const suffix=scale===1?'':locale==='ru'?({1000:' тыс.',1000000:' млн',1000000000:' млрд'}[scale]):({1000:'k',1000000:'m',1000000000:'b'}[scale]);
    const step=Math.abs(max-min)/(count-1)/scale;
    const digits=Math.max(0,Math.min(12,Math.ceil(-Math.log10(step||1))+1));
    return Array.from({length:count},(_,i)=>( (max-(max-min)*i/(count-1))/scale).toLocaleString(locale,{maximumFractionDigits:digits})+suffix);
  }
  function candleSeries(snapshot,duration,buckets,currency){
    const market=snapshot.market,supply=Number(snapshot.holders?.totalSupply);
    if(!market||market.token!==snapshot.token||market.primaryPool!==PRIMARY||!(supply>0)||!Number.isFinite(supply)||!(duration>0))return null;
    const key=currency==='USD'?'usd':'ton';
    const options=Object.values(market.candles?.[key]||{}).filter(v=>v.pool===PRIMARY&&v.asOf>0&&v.asOf<Date.now()/1000+300&&Date.now()/1000-v.asOf<86400&&v.candles?.length).sort((a,b)=>a.resolution-b.resolution);
    const section=options.find(v=>v.candles[0].time<=v.asOf-duration&&v.candles.at(-1).time+v.resolution>=v.asOf);
    if(!section)return null;
    const end=section.asOf,start=end-duration,resolution=section.resolution;
    const rows=section.candles.filter(r=>r.time+resolution>start&&r.time<=end);
    if(!rows.length||rows.some(r=>!['open','high','low','close'].every(k=>Number.isFinite(r[k])&&r[k]>0)||r.low>Math.min(r.open,r.close)||r.high<Math.max(r.open,r.close)))return null;
    const points=[];
    for(const r of rows){
      const time=Math.max(start,r.time),finish=Math.min(end,r.time+resolution),observed=r.trades>0;
      // OHLC extrema have no exact intrabar time: retain them within their original bar.
      points.push({time,cap:r.open*supply,observed},{time,cap:r.low*supply,observed},{time,cap:r.high*supply,observed},{time:finish,cap:r.close*supply,observed});
    }
    const groups=new Map();
    for(const point of points){const key=Math.floor((point.time-start)/duration*buckets);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(point);}
    const reduced=[];
    for(const group of groups.values()){
      const picked=new Set([group[0],group.at(-1),group.reduce((a,b)=>a.cap<b.cap?a:b),group.reduce((a,b)=>a.cap>b.cap?a:b)]);
      reduced.push(...group.filter(p=>picked.has(p)));
    }
    const observed=section.candles.filter(r=>r.time<=end&&r.trades>0).at(-1);
    const exact=(market.recent?.rows||[]).filter(r=>r.pool===PRIMARY&&r.time<=end).sort((a,b)=>b.time-a.time)[0];
    const latest=exact?{time:exact.time}:observed?{time:observed.time}:null;
    const recent=market.recent;
    const exactVolume=recent&&recent.asOf>=end&&Number.isFinite(recent.coveredSince)&&recent.coveredSince<=start;
    const volumeRows=exactVolume?recent.rows.filter(r=>r.pool===PRIMARY&&r.time>=start&&r.time<=end).map(r=>({time:r.time,volume:r.volume_usd})):
      rows.filter(r=>r.time>=start).map(r=>({time:r.time,volume:r.volume}));
    const volumeComplete=exactVolume||rows[0].time>=start||rows[0].volume===0;
    return {supply,end,start,latest,latestCap:rows.at(-1).close*supply,points:reduced,volumeRows,volumeComplete,
      change:(rows.at(-1).close/rows[0].open-1)*100,partial:false,tradeCount:exactVolume?volumeRows.length:rows.reduce((n,r)=>n+r.trades,0),
      low:Math.min(...rows.map(r=>r.low))*supply,high:Math.max(...rows.map(r=>r.high))*supply,candleRows:rows,resolution};
  }
  function marketCapSeries(snapshot, duration, buckets=60, currency="GRAM"){
    const indexed=candleSeries(snapshot,duration,buckets,currency);if(indexed)return indexed;
    const section=snapshot.trades,primary=PRIMARY;
    const supply=Number(snapshot.holders?.totalSupply), end=Number(section?.poolAsOf?.[primary]??section?.asOf), start=end-duration;
    const validSupply=Number.isFinite(supply)&&supply>0;
    const rates=snapshot.rates?.rows||[];
    function usdAt(time){
      let start=0,end=rates.length;
      while(start<end){
        const middle=(start+end)>>1;
        if(rates[middle][0]<=time)start=middle+1;
        else end=middle;
      }
      const rate=rates[start-1];
      return rate&&time-rate[0]<=2*86400?rate[1]:null;
    }
    const rows=(snapshot.trades?.rows||[]).filter(r=>
      (!r.dex||r.dex==="STON.fi")&&(!r.pool||r.pool===primary)&&Number.isFinite(r.time)&&r.time<=end&&
      Number.isFinite(Number(r.ludoman))&&Number(r.ludoman)>0&&Number.isFinite(Number(r.ton))&&Number(r.ton)>0)
      .slice().sort((a,b)=>a.time-b.time||(a.lt||"").localeCompare(b.lt||"",undefined,{numeric:true})||a.tx.localeCompare(b.tx));
    function value(row,time=row.time){
      const rate=currency==="USD"?usdAt(time):1;
      return rate===null?null:Number(row.ton)/Number(row.ludoman)*supply*rate;
    }
    const latest=rows.at(-1);
    const result={supply,end,start,latest,latestCap:validSupply&&latest?value(latest,end):null,points:[],change:null,partial:true,tradeCount:0};
    if(!validSupply||!Number.isFinite(end)||!Number.isFinite(duration)||duration<=0) return result;
    const before=rows.filter(r=>r.time<=start).at(-1);
    const within=rows.filter(r=>r.time>=start);
    const points=within.map(row=>({time:row.time,cap:value(row),row})).filter(point=>point.cap!==null);
    result.tradeCount=within.length;
    const startingCap=before?value(before,start):null;
    const missingRate=points.length<within.length;
    if(before&&before.time<start&&startingCap!==null) points.unshift({time:start,cap:startingCap,row:before});
    if(currency==="USD"&&latest&&latest.time<end&&result.latestCap!==null){
      points.push({time:end,cap:result.latestCap,row:latest});
    }
    if(!points.length)return result;
    const primarySince=section.coveredPools?.[primary];
    const incomplete=primarySince!=null?(primarySince>start||(section.failed||[]).includes(primary)):(section.complete===false||section.since>start);
    result.partial=incomplete||startingCap===null||missingRate;
    result.low=points.reduce((min,p)=>Math.min(min,p.cap),Infinity); result.high=points.reduce((max,p)=>Math.max(max,p.cap),0);
    const first=points[0], last=points.at(-1);
    if(points.length>1||(!result.partial&&before)) result.change=(last.cap/first.cap-1)*100;
    // Keep each interval's first, last, low and high so a large trade cannot disappear.
    const groups=new Map();
    for(const p of points){
      const key=Math.floor((p.time-start)/duration*buckets);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(p);
    }
    for(const group of groups.values()){
      const picked=new Set([group[0],group.at(-1),group.reduce((a,b)=>a.cap<b.cap?a:b),group.reduce((a,b)=>a.cap>b.cap?a:b)]);
      result.points.push(...group.filter(p=>picked.has(p)));
    }
    return result;
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={marketCapSeries,marketStats,valuationAxisLabels};
  else Object.assign(root,{marketCapSeries,marketStats,valuationAxisLabels});
})(globalThis);
