import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import swap_market as market

class MarketTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seed=json.loads((Path(__file__).resolve().parents[1]/'data/swap-market-seed.json').read_text())

    def test_real_seed_stats_and_per_component_newness(self):
        result=market.apply_seed({},self.seed)
        self.assertEqual(result['stats']['trades_total'],result['stats']['trades_buy']+result['stats']['trades_sell'])
        newer=copy.deepcopy(result);newer['stats']['asOf']+=1
        self.assertEqual(market.apply_seed(newer,self.seed)['stats']['asOf'],newer['stats']['asOf'])

    def test_wrong_pool_and_bad_ohlc_rejected(self):
        item=copy.deepcopy(self.seed['candles']['usd']['minute']);item['pool']=self.seed['token']
        with self.assertRaises(ValueError):market.candles(item,item['asOf'],60,21600)
        item=copy.deepcopy(self.seed['candles']['usd']['minute']);item['candles'][0]['high']=0
        with self.assertRaises(ValueError):market.candles(item,item['asOf'],60,21600)

    def test_partial_outage_does_not_redate_previous_candles(self):
        previous=market.apply_seed({},self.seed);now=previous['asOf']+3600
        def request(path):
            if '/stats?' in path:return {'stats':self.seed['stats']}
            raise OSError('offline')
        with patch.object(market,'swap_request',side_effect=request):result=market.collect(previous,now)
        self.assertEqual(result['candles'],previous['candles']);self.assertEqual(result['recent'],previous['recent'])
        self.assertEqual(result['stats']['asOf'],now);self.assertEqual(len(result['failed']),7)

    def test_missing_transaction_is_omitted_without_fabricating_a_link(self):
        value=market.recent(self.seed['recent']['rows'],self.seed['asOf'])
        self.assertEqual(len(value['rows'])+value['omitted'],len(self.seed['recent']['rows']))
        self.assertGreater(value['omitted'],0)
        self.assertTrue(all(row.get('tx') for row in value['rows']))

    def test_inconsistent_totals_rejected(self):
        value=copy.deepcopy(self.seed['stats']);value['trades_total']+=1
        with self.assertRaises(ValueError):market.stats({'stats':value},self.seed['asOf'])

    def test_market_checkpoint_survives_interrupted_onchain_collection(self):
        import collect
        now=self.seed['asOf']
        burn={'asOf':now-3600,'since':1,'rows':[{'proof':'keep'}]}
        snapshot={'schema':1,'token':market.MASTER,'burns':burn,'zeroBurns':copy.deepcopy(burn),
                  'refreshStatus':{key:{'attemptedAt':now,'ok':True} for key in ('pools','vesting','staking')}}
        result=market.apply_seed({},self.seed)
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'snapshot.json';path.write_text(json.dumps(snapshot))
            with patch.object(collect,'DATA',path),patch.object(collect.time,'time',return_value=now),patch.object(collect.swap_market,'collect',return_value=result),patch.object(collect.assets,'holders',side_effect=KeyboardInterrupt):
                with self.assertRaises(KeyboardInterrupt):collect.refresh()
            saved=json.loads(path.read_text());self.assertEqual(saved['market'],result)
            self.assertEqual(saved['burns'],burn);self.assertEqual(saved['zeroBurns'],burn)
