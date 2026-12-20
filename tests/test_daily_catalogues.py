import unittest
from unittest.mock import patch

import pools
import supply
from badges import POOL_RAW


class DailyCatalogueTests(unittest.TestCase):
    def setUp(self):
        for name, value in [('swap_catalog', {'groups': [{'total_count': 0, 'pools': []}], 'top': []}), ('by_address', ([], []))]:
            mock = patch.object(pools, name, return_value=value)
            mock.start()
            self.addCleanup(mock.stop)

    def test_main_jvault_principal_replaces_catalogue_tvl(self):
        main = {'asOf': 100, 'principal': '12', 'active': '8'}
        jvault = {'asOf': 100, 'source': 'JVault', 'principal': '10', 'positions': {POOL_RAW: '8', '0:'+'1'*64: '2'}}
        raffles = {'asOf': 100, 'source': 'TON Raffles', 'principal': '3', 'positions': {'0:'+'2'*64: '3'}}
        with patch.object(supply.observatory, 'staking', return_value=main), patch.object(supply.catalog, 'jvault_staking', return_value=jvault), patch.object(supply.catalog, 'raffles_staking', return_value=raffles):
            result = supply.staking(100)
        self.assertEqual(result['principal'], '17')
        self.assertEqual(result['active'], '8')
        self.assertEqual(result['sources']['JVault']['principal'], '14')

    def test_failed_pool_source_keeps_previous_values(self):
        previous = {'asOf': 100, 'rows': [{'address': pools.MASTER, 'token': pools.NATIVE, 'symbol': 'TON', 'dex': 'Ston.fi', 'liquidityUsd': '12.5'}]}
        with patch.object(pools, 'indexed', side_effect=OSError()), patch.object(pools, 'moon', return_value=[]), patch.object(pools, 'tonco', side_effect=OSError()):
            result = pools.collect(200, previous)
        self.assertEqual(result['rows'][0]['asOf'], 100)
        self.assertEqual(result['rows'][0]['liquidityUsd'], 12.5)
        self.assertTrue(result['venues']['Moon.cx']['complete'])
        self.assertIn('TONCO', result['failed'])

    def test_masterchain_pairs_do_not_break_unrelated_discovery(self):
        self.assertIsNone(pools.matching(pools.NATIVE, [{'address': pools.NATIVE, 'symbol': 'TON'}, {'address': '-1:'+'a'*64, 'symbol': 'Other'}], 'Moon.cx', pools.MASTER, 1))
