import unittest

import pandas as pd

from P3_data_preparation.construct_indicators import pctile, period_return, ratio_stats
from P6_deployment.check_alerts import evaluate


class Indicators(unittest.TestCase):
    def test_pctile_max_is_100(self):
        self.assertEqual(pctile(pd.Series([1, 2, 3])), 100.0)

    def test_pctile_min_is_low(self):
        self.assertAlmostEqual(pctile(pd.Series([3, 2, 1])), 100 / 3)

    def test_period_return(self):
        s = pd.Series([100.0, 110.0], index=pd.to_datetime(["2024-01-01", "2024-01-11"]))
        self.assertAlmostEqual(period_return(s, 10), 0.10)

    def test_ratio(self):
        idx = pd.date_range("2024-01-01", periods=10)
        prices = pd.DataFrame({"A": range(1, 11), "B": [1] * 10}, index=idx)
        r = ratio_stats(prices, [{"key": "AB", "num": "A", "den": "B", "name": "A/B"}])[0]
        self.assertEqual(r["last"], 10.0)
        self.assertEqual(r["pctile"], 100.0)


class Alerts(unittest.TestCase):
    ind = {"assets": [{"key": "SP500", "last": 6000}], "ratios": [{"key": "R", "last": 2.0, "pctile": 95}]}

    def test_fires(self):
        rules = [{"id": "a", "kind": "price", "key": "SP500", "op": "<=", "value": 6500, "message": "m"},
                 {"id": "b", "kind": "ratio_pctile", "key": "R", "op": ">=", "value": 90, "message": "m"}]
        self.assertEqual([f["id"] for f in evaluate(rules, self.ind)], ["a", "b"])

    def test_not_fires(self):
        rules = [{"id": "a", "kind": "price", "key": "SP500", "op": ">=", "value": 7000, "message": "m"}]
        self.assertEqual(evaluate(rules, self.ind), [])

    def test_unknown_key_ignored(self):
        rules = [{"id": "x", "kind": "price", "key": "NOPE", "op": ">=", "value": 1, "message": "m"}]
        self.assertEqual(evaluate(rules, self.ind), [])
