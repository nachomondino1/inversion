"""P3 construct_indicators: retornos, ratios, macro, CAPE, tamaños y pesos de diversificación."""
import unittest
from unittest import mock

import numpy as np
import pandas as pd

from P3_data_preparation.construct_indicators import (asset_stats, cape_allocation, cape_forward, macro_stats, pctile, period_return, ratio_stats,
                                                      reverts_to_mean, size_episodes)


class Indicators(unittest.TestCase):
    def test_pctile_max_is_100(self):
        self.assertEqual(pctile(pd.Series([1, 2, 3])), 100.0)

    def test_pctile_min_is_low(self):
        self.assertAlmostEqual(pctile(pd.Series([3, 2, 1])), 100 / 3)

    def test_period_return(self):
        s = pd.Series([100.0, 110.0], index=pd.to_datetime(["2024-01-01", "2024-01-11"]))
        self.assertAlmostEqual(period_return(s, 10), 0.10)

    def test_activo_sin_datos_se_omite(self):
        idx = pd.date_range("2024-01-01", periods=10)
        prices = pd.DataFrame({"A": range(1, 11), "B": [float("nan")] * 10}, index=idx)
        assets = [{"key": "A", "name": "A"}, {"key": "B", "name": "B"}]
        self.assertEqual([a["key"] for a in asset_stats(prices, assets)], ["A"])
        self.assertEqual(ratio_stats(prices, [{"key": "AB", "num": "A", "den": "B", "name": "A/B"}]), [])

    def test_precio_y_retorno_total(self):
        idx = pd.date_range("2020-01-01", periods=2200)  # ~6 años
        total = pd.DataFrame({"A": [100.0 * 1.001 ** i for i in range(2200)]}, index=idx)
        precio = pd.DataFrame({"A": [100.0 * 1.0005 ** i for i in range(2200)]}, index=idx)
        a = asset_stats(total, [{"key": "A", "name": "A"}], precio)[0]
        self.assertGreater(a["y5"], a["y5_price"])                    # los dividendos suman
        self.assertAlmostEqual(a["last"], precio["A"].iloc[-1], 2)    # last = precio de cotización

    def test_ratio(self):
        idx = pd.date_range("2024-01-01", periods=10)
        prices = pd.DataFrame({"A": range(1, 11), "B": [1] * 10}, index=idx)
        with mock.patch("P3_data_preparation.construct_indicators.reverts_to_mean", return_value=(True, -0.5, 0.01)):
            r = ratio_stats(prices, [{"key": "AB", "num": "A", "den": "B", "name": "A/B"}])[0]
        self.assertEqual(r["last"], 10.0)
        self.assertEqual(r["pctile"], 100.0)

    def test_ratio_con_tendencia_es_drawdown(self):
        idx = pd.date_range("2024-01-01", periods=5)
        prices = pd.DataFrame({"A": [1, 2, 4, 3, 2], "B": [1] * 5}, index=idx)
        r = ratio_stats(prices, [{"key": "AB", "num": "A", "den": "B", "name": "A/B"}])[0]
        self.assertEqual(r["kind"], "drawdown")
        self.assertAlmostEqual(r["last"], -0.5)
        self.assertAlmostEqual(r["max_dd"], -0.5)


class Macro(unittest.TestCase):
    def test_curva_invertida_y_se_ordena(self):
        idx = pd.date_range("2023-01-01", periods=400)
        macro = pd.DataFrame({"VIX": 20.0, "US10Y": 3.0, "US3M": 4.5, "DXY": 100.0}, index=idx)
        items = [{"key": k, "name": k} for k in ("DXY", "US3M", "US10Y", "VIX")]
        out = macro_stats(macro, items)
        self.assertEqual([m["key"] for m in out], ["VIX", "CURVE", "US10Y", "DXY"])  # US3M solo arma la curva
        curve = out[1]
        self.assertAlmostEqual(curve["last"], -1.5)
        self.assertEqual(curve["change_kind"], "pp")

    def test_media_200d(self):
        idx = pd.date_range("2024-01-01", periods=300)
        prices = pd.DataFrame({"A": np.arange(1.0, 301.0), "B": np.arange(1.0, 301.0)}, index=idx)
        prices.loc[idx[100:], "B"] = float("nan")  # B tiene solo 100 datos: sin media de 200
        a, b = asset_stats(prices, [{"key": "A", "name": "A"}, {"key": "B", "name": "B"}])
        self.assertGreater(a["vs_ma200"], 0)  # sube siempre: está sobre su media
        self.assertIsNone(b["vs_ma200"])


class CapeMundial(unittest.TestCase):
    def test_retornos_siguientes_por_percentil(self):
        idx = pd.date_range("2000-01-31", periods=96, freq="ME")
        world = pd.Series(range(1, 97), index=idx, dtype=float)               # CAPE sube: los meses del final son los "caros"
        sp = pd.Series(100.0, index=idx); sp.iloc[48:] = 200.0                 # el S&P se duplica a mitad de camino
        out = cape_forward(world, sp)
        self.assertEqual([c["cut"] for c in out], [50, 75])
        barato = out[0]["rows"][0]
        self.assertEqual((barato["label"], barato["dd"]), ("Percentil ≤ 50", False))
        self.assertEqual(out[0]["cape_cut"], 48.0)                             # el corte p50 equivale a CAPE <= 48
        self.assertEqual(barato["1"]["n"], 48)                                 # los 48 meses baratos tienen todos 1 año de futuro
        self.assertIsNone(out[0]["rows"][2]["5"])                              # los meses caros no tienen 5 años de futuro


    def test_asignacion_por_mezcla_y_tramo(self):
        idx = pd.bdate_range("2000-01-03", periods=2000)
        stocks = pd.Series(100 * 1.0005 ** np.arange(len(idx)), index=idx)        # sube parejo
        cash = pd.Series(0.0, index=idx)                                          # letras que no rinden
        world = pd.Series(np.arange(1, 97, dtype=float), index=pd.date_range("2000-01-31", periods=96, freq="ME"))
        a = cape_allocation(world, stocks, cash)
        self.assertEqual(a["mixes"][0], 100)
        r100, r50, r0 = (a["cells"][f"{e}|1|0"]["median"] for e in (100, 40, 0))
        self.assertGreater(r100, r50); self.assertAlmostEqual(r0, 0.0, places=6)   # más acciones, más retorno; sin acciones, nada
        self.assertEqual(a["cells"]["100|1|0"]["loss"], 0.0)


class CaidasPorTamano(unittest.TestCase):
    def test_caida_y_rebote(self):
        d = pd.bdate_range("2019-12-02", "2021-12-31")
        p = pd.Series(100.0, index=d); p["2020-03-01":"2020-04-30"] = 50.0; p["2020-05-01":] = 75.0
        out = size_episodes(pd.DataFrame({"A": p}), keys=["A", "Z"], episodes=[("x", "2020-02-01", "2020-04-30")])[0]["assets"]
        self.assertEqual(out["A"]["drop"], -0.5)
        self.assertEqual(out["A"]["rebound"], 0.5)     # del piso (50) a un año después (75)
        self.assertIsNone(out["Z"])                    # activo que no existe


class ReversionAMedia(unittest.TestCase):
    def serie(self, vuelve, anios=30):
        rng = np.random.default_rng(4)
        x = np.zeros(anios * 12)
        for i in range(1, len(x)):
            x[i] = (0.9 * x[i - 1] if vuelve else x[i - 1] + 0.01) + rng.normal(0, 0.05)
        return pd.Series(np.exp(x), index=pd.date_range("1996-01-31", periods=len(x), freq="ME"))

    def test_distingue_reversion_de_tendencia(self):
        self.assertTrue(reverts_to_mean(self.serie(True))[0])
        self.assertFalse(reverts_to_mean(self.serie(False))[0])     # camino con deriva y sin reversión

    def test_poca_historia_no_alcanza(self):
        self.assertFalse(reverts_to_mean(self.serie(True, anios=8))[0])

