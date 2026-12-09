import json
import os
import unittest
import unittest.mock
from unittest import mock

import numpy as np
import pandas as pd

from P3_data_preparation.construct_indicators import asset_stats, macro_stats, pctile, period_return, ratio_stats
from P6_deployment.check_alerts import describe, evaluate, send, send_telegram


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


class Alerts(unittest.TestCase):
    ind = {"assets": [{"key": "SP500", "last": 6000}], "ratios": [{"key": "R", "last": 2.0, "pctile": 95}]}

    def test_zscore(self):
        ind = {"assets": [], "ratios": [{"key": "R", "last": 5, "pctile": 99, "zscore": 2.3}]}
        rules = [{"id": "hi", "kind": "ratio_zscore", "key": "R", "op": ">=", "value": 2, "message": "m"},
                 {"id": "lo", "kind": "ratio_zscore", "key": "R", "op": "<=", "value": -2, "message": "m"}]
        self.assertEqual([f["id"] for f in evaluate(rules, ind)], ["hi"])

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


class MomentoDeComprar(unittest.TestCase):
    """Las reglas «es el momento» de common/alerts.yaml: avisan por tramos según cuánto cayó el S&P 500 de su máximo."""

    def ids(self, dd, cape):
        import yaml
        from common import config
        rules = yaml.safe_load(config.ALERTS.read_text())["rules"]
        ind = {"assets": [{"key": "SP500", "drawdown": dd}], "ratios": [], "cape": {"world_calc": {"pctile": cape}}}
        return [f["id"] for f in evaluate(rules, ind)]

    def test_tramos_con_cape_barato(self):
        self.assertEqual(self.ids(-0.15, 30), [])                                # a -10/-15% comprar no rindió más que un día cualquiera
        self.assertEqual(self.ids(-0.22, 30), ["momento-tramo-1"])
        self.assertEqual(self.ids(-0.35, 30), ["momento-tramo-1", "momento-tramo-2"])

    def test_caida_con_cape_caro_no_es_compra(self):
        self.assertEqual(self.ids(-0.22, 85), ["caida-con-cape-caro"])
        self.assertEqual(self.ids(-0.10, 85), [])

    def test_sin_dato_de_cape_no_hay_aviso_de_compra(self):
        import yaml
        from common import config
        rules = yaml.safe_load(config.ALERTS.read_text())["rules"]
        self.assertEqual(evaluate(rules, {"assets": [{"key": "SP500", "drawdown": -0.35}], "ratios": []}), [])


class CapeMundial(unittest.TestCase):
    def test_retornos_siguientes_por_percentil(self):
        from P3_data_preparation.construct_indicators import cape_forward
        idx = pd.date_range("2000-01-31", periods=96, freq="ME")
        world = pd.Series(range(1, 97), index=idx, dtype=float)               # CAPE sube: los meses del final son los "caros"
        sp = pd.Series(100.0, index=idx); sp.iloc[48:] = 200.0                 # el S&P se duplica a mitad de camino
        out = cape_forward(world, sp)
        self.assertEqual([c["cut"] for c in out], [50, 75])
        barato = out[0]["rows"][0]
        self.assertEqual((barato["label"], barato["dd"]), ("Percentil ≤ 50", False))
        self.assertAlmostEqual(barato["1"]["pos"], barato["1"]["pos"])         # la estructura existe
        self.assertIsNone(out[0]["rows"][2]["5"])                              # los meses caros no tienen 5 años de futuro


class AvisoAlCruzar(unittest.TestCase):
    rule = {"id": "r", "kind": "return", "key": "X", "period": "vs_ma200", "op": "<=", "value": 0, "cross": True, "message": "m"}

    def ind(self, now, prev):
        return {"assets": [{"key": "X", "vs_ma200": now, "vs_ma200_prev": prev}], "ratios": []}

    def test_avisa_solo_el_dia_que_cruza(self):
        self.assertEqual(len(evaluate([self.rule], self.ind(-0.01, 0.01))), 1)   # ayer arriba, hoy abajo: cruzó
        self.assertEqual(evaluate([self.rule], self.ind(-0.02, -0.01)), [])      # ya estaba abajo: no repite
        self.assertEqual(evaluate([self.rule], self.ind(0.03, 0.01)), [])        # sigue arriba

    def test_sin_dato_anterior_avisa(self):
        self.assertEqual(len(evaluate([self.rule], self.ind(-0.01, None))), 1)

    def test_sin_cross_repite(self):
        r = {k: v for k, v in self.rule.items() if k != "cross"}
        self.assertEqual(len(evaluate([r], self.ind(-0.02, -0.01))), 1)


class RespaldoDePrecios(unittest.TestCase):
    def test_completa_historial_corto_y_columnas_perdidas(self):
        import tempfile
        from pathlib import Path
        from P2_data_understanding.collect_initial_data.yfinance.collect_prices import with_backup
        d = pd.date_range("2000-01-03", periods=6, freq="B")
        old = pd.DataFrame({"A": [1, 2, 3, 4, 5, 6.], "B": [9.0] * 6}, index=d)
        old.index.name = "date"
        folder = Path(tempfile.mkdtemp())
        old.to_csv(folder / "x.csv")
        with unittest.mock.patch("common.config.backup_dir", return_value=folder):
            out = with_backup(pd.DataFrame({"A": [8, 10, 12.]}, index=d[3:]), Path("data/x.csv"))   # Yahoo acortó el historial y perdió B
        self.assertEqual(out["A"].tolist(), [2, 4, 6, 8, 10, 12])               # tramo viejo reescalado para empalmar
        self.assertEqual(out["B"].tolist(), [9.0] * 6)


class RenovarRespaldo(unittest.TestCase):
    def test_no_pierde_datos(self):
        from P2_data_understanding.collect_initial_data.yfinance.backup_prices import compare
        d = pd.date_range("2000-01-03", periods=10, freq="B")
        old = pd.DataFrame({"A": range(10), "B": range(10)}, index=d, dtype=float)
        mejor = old.reindex(pd.date_range("2000-01-03", periods=12, freq="B"))
        mejor["A"] = range(12)                                                      # A ganó dos días; B quedó igual (con NaN al final)
        self.assertEqual(compare(old, mejor), ([], ["A"]))                          # A ganó dos días, B quedó igual
        acortado = old.copy(); acortado.loc[d[:3], "A"] = float("nan")              # Yahoo perdió el comienzo de A
        self.assertEqual(len(compare(old, acortado)[0]), 1)
        self.assertEqual(len(compare(old, old.drop(columns="B"))[0]), 1)           # falta una serie


class CaidasPorTamano(unittest.TestCase):
    def test_caida_y_rebote(self):
        from P3_data_preparation.construct_indicators import size_episodes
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
        from P3_data_preparation.construct_indicators import reverts_to_mean
        self.assertTrue(reverts_to_mean(self.serie(True))[0])
        self.assertFalse(reverts_to_mean(self.serie(False))[0])     # camino con deriva y sin reversión

    def test_poca_historia_no_alcanza(self):
        from P3_data_preparation.construct_indicators import reverts_to_mean
        self.assertFalse(reverts_to_mean(self.serie(True, anios=8))[0])


class Diversification(unittest.TestCase):
    def test_weights_block_adds_other(self):
        from P3_data_preparation.construct_indicators import weights_block
        df = pd.DataFrame({"country": ["A", "B"], "weight_pct": [60.0, 30.0]})
        rows = weights_block(df, "country", add_other=True)
        self.assertEqual(rows[-1], {"name": "Otros", "weight": 10.0})

    def test_parse_weights(self):
        from P2_data_understanding.collect_initial_data.sheet.collect_cape import parse_weights
        text = ',1.50%,62.40%,97.2%\nDate,Australia,USA,Promedio\n'
        s = parse_weights(text)
        self.assertEqual(s.to_dict(), {"Australia": 1.5, "USA": 62.4})


class CountryCorrelation(unittest.TestCase):
    def test_read_returns_and_matrix(self):
        import tempfile
        from pathlib import Path
        from P3_data_preparation.construct_correlation_matrix import build_matrix
        rows = lambda ch: 'Date,Change %\n"01/01/2024","{}"\n"02/01/2024","{}"\n"03/01/2024","{}"\n'.format(*ch)
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "A.csv").write_text(rows(("1.0%", "2.0%", "3.0%")))
            (Path(d) / "B.csv").write_text(rows(("2.0%", "4.0%", "6.0%")))
            (Path(d) / "C.csv").write_text(rows(("3.0%", "2.0%", "1.0%")))
            m = build_matrix(Path(d))
        self.assertAlmostEqual(m.loc["A", "B"], 1.0)
        self.assertAlmostEqual(m.loc["A", "C"], -1.0)

class AlertasPorRetorno(unittest.TestCase):
    ind = {"assets": [{"key": "SP500", "last": 6000, "m3": -0.06, "drawdown": -0.02}], "ratios": []}

    def test_retorno_3_meses(self):
        rule = {"id": "caida", "kind": "return", "key": "SP500", "period": "m3", "op": "<=", "value": -0.05, "message": "cayó"}
        fired = evaluate([rule], self.ind)
        self.assertEqual([f["id"] for f in fired], ["caida"])
        self.assertIn("-6.0%", describe(fired[0]))

    def test_no_dispara_si_no_se_cumple(self):
        rule = {"id": "dd", "kind": "return", "key": "SP500", "period": "drawdown", "op": "<=", "value": -0.10, "message": "x"}
        self.assertEqual(evaluate([rule], self.ind), [])


class Telegram(unittest.TestCase):
    def test_sin_credenciales_no_envia(self):
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch("urllib.request.urlopen") as u:
            self.assertFalse(send_telegram("t"))
            u.assert_not_called()

    def test_envia_al_chat(self):
        env = {"TELEGRAM_BOT_TOKEN": "tok", "TELEGRAM_CHAT_ID": "123"}
        with mock.patch.dict(os.environ, env, clear=True), mock.patch("urllib.request.urlopen") as u:
            self.assertTrue(send_telegram("Inversión: 1 alerta"))
            self.assertIn("/bottok/sendMessage", u.call_args[0][0])
            self.assertIn(b"chat_id=123", u.call_args[0][1])


    def test_si_falla_el_envio_termina_con_error_para_que_se_note(self):
        env = {"TELEGRAM_BOT_TOKEN": "tok", "TELEGRAM_CHAT_ID": "123"}
        fired = [{"id": "x", "message": "m", "key": "k", "kind": "ratio", "op": ">=", "value": 0, "current": 1}]
        with mock.patch.dict(os.environ, env, clear=True), mock.patch("urllib.request.urlopen", side_effect=OSError("429")):
            with self.assertRaises(SystemExit):
                send(fired)


class Drawdowns(unittest.TestCase):
    @staticmethod
    def serie(vals):
        return pd.Series(vals, index=pd.date_range("2000-01-03", periods=len(vals), freq="D"), dtype=float)

    def test_episodios(self):
        from P3_data_preparation.construct_drawdowns import episodes
        s = self.serie([100, 90, 80, 85, 100, 105, 100, 95, 105, 110, 98])  # -20% recuperado; -5% (ignorada); -11% abierta
        e = episodes(s)
        self.assertEqual(len(e), 2)
        self.assertAlmostEqual(e[0]["trough"] / e[0]["peak"] - 1, -0.20)
        self.assertEqual(e[0]["recovery_date"], s.index[4])
        self.assertIsNone(e[1]["recovery_date"])  # la última sigue abierta

    def test_entrada_y_retorno_futuro(self):
        from P3_data_preparation.construct_drawdowns import entry_stats
        s = pd.Series(np.concatenate([[100], np.linspace(100, 70, 60), np.linspace(70, 140, 800)]),
                      index=pd.date_range("2000-01-03", periods=861, freq="D"))
        r = entry_stats(s)["rows"][1]            # entrada a -20%
        self.assertEqual(r["n"], 1)
        self.assertLess(r["extra_drop"], 0)      # después de entrar todavía cae hasta el piso
        self.assertGreater(r["entry"]["1"]["median"], 0)       # a un año ya estaba arriba
        self.assertLess(r["at_peak"]["1"]["median"], 0.1)     # comprar en el máximo rinde menos

    def test_build_estructura(self):
        from P3_data_preparation.construct_drawdowns import build
        s = self.serie(list(range(100, 60, -1)) + list(range(60, 150)))
        d = build(s)
        self.assertEqual(len(d["buckets"]), 4)
        self.assertEqual(len(d["time_in"]), 3)
        self.assertLessEqual(d["current"]["drawdown"], 0)
        self.assertGreater(len(d["weekly"]["values"]), 10)  # precio semanal para recalcular el drawdown por período


class Investors(unittest.TestCase):
    def test_timing_ordena_a_los_inversores(self):
        from P3_data_preparation.construct_investors import build
        idx = pd.bdate_range("2000-01-03", "2012-12-31")
        s = pd.Series(100 * np.exp(np.linspace(0, 1, len(idx)) + 0.2 * np.sin(np.arange(len(idx)) / 40)), index=idx)
        d = build({"x": ("x", s)})["sources"]["x"]["horizons"]["10"]
        self.assertGreater(len(d["windows"]), 0)
        for w in d["windows"]:
            f = w["final"]
            self.assertEqual(f["cash"], 10000)
            self.assertGreaterEqual(f["perfect"], f["lump"])
            self.assertGreaterEqual(f["lump"], f["worst"])
        self.assertGreater(d["summary"]["perfect_vs_lump"], 0)
        self.assertLess(d["summary"]["worst_vs_lump"], 0)

    def test_ventanas_solo_con_anios_completos(self):
        from P3_data_preparation.construct_investors import windows
        idx = pd.bdate_range("2000-06-01", "2010-06-30")      # no tiene completos ni el primer ni el último año
        s = pd.Series(np.linspace(100, 200, len(idx)), index=idx)
        ws = windows(s, 5)
        self.assertEqual(ws[0]["start"], 2001)
        self.assertEqual(ws[-1]["end"], 2009)
