"""P6 check_alerts: reglas de common/alerts.yaml, avisos y envío por Telegram."""
import contextlib
import io
import os
import unittest
from unittest import mock

from P6_deployment.check_alerts import describe, evaluate, is_active, load_rules, send, send_telegram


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

    def test_y_exige_todas_las_condiciones(self):
        extra = {"kind": "ratio_pctile", "key": "R", "op": ">=", "value": 90}
        base = {"id": "a", "kind": "price", "key": "SP500", "op": "<=", "value": 6500, "message": "m"}
        self.assertTrue(is_active({**base, "and": [extra]}, self.ind))
        self.assertFalse(is_active({**base, "and": [{**extra, "value": 99}]}, self.ind))   # la extra no se cumple
        self.assertFalse(is_active({**base, "and": [{**extra, "key": "NOPE"}]}, self.ind))  # sin dato no hay aviso


class MomentoDeComprar(unittest.TestCase):
    """Las reglas de common/alerts.yaml: avisan por tramos según cuánto cayó el S&P 500 de su máximo (sin mirar el valor de mercado)."""

    def ids(self, dd, cape=None, cape_prev=None):
        ind = {"assets": [{"key": "SP500", "drawdown": dd}], "ratios": [], "cape": {"world_calc": {"pctile": cape, "pctile_prev": cape_prev}}}
        return [f["id"] for f in evaluate(load_rules(), ind)]

    def test_tramos(self):
        self.assertEqual(self.ids(-0.15), [])                                # a -10/-15% comprar no rindió más que un día cualquiera
        self.assertEqual(self.ids(-0.22), ["caida-20"])
        self.assertEqual(self.ids(-0.35), ["caida-20", "caida-30"])

    def test_cape_barato_avisa_solo_al_cruzar(self):
        self.assertEqual(self.ids(-0.05, 45, 55), ["cape-barato"])           # cruzó el percentil 50 hacia abajo
        self.assertEqual(self.ids(-0.05, 45, 48), [])                        # ya estaba barato: no repite
        self.assertEqual(self.ids(-0.05, 60, 70), [])                        # caro: nada
        self.assertEqual(self.ids(-0.25, 45, 55), ["caida-20", "cape-barato"])

    def test_sin_dato_no_hay_aviso(self):
        self.assertEqual(evaluate(load_rules(), {"assets": [], "ratios": []}), [])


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
    env = {"TELEGRAM_BOT_TOKEN": "tok", "TELEGRAM_CHAT_ID": "123"}

    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))  # el script imprime lo que manda: no ensuciar la salida de los tests

    def test_sin_credenciales_no_envia(self):
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch("urllib.request.urlopen") as u:
            self.assertFalse(send_telegram("t"))
            u.assert_not_called()

    def test_envia_al_chat(self):
        with mock.patch.dict(os.environ, self.env, clear=True), mock.patch("urllib.request.urlopen") as u:
            self.assertTrue(send_telegram("Inversión: 1 alerta"))
            self.assertIn("/bottok/sendMessage", u.call_args[0][0])
            self.assertIn(b"chat_id=123", u.call_args[0][1])

    def test_si_falla_el_envio_termina_con_error_para_que_se_note(self):
        fired = [{"id": "x", "message": "m", "key": "k", "kind": "ratio", "op": ">=", "value": 0, "current": 1}]
        with mock.patch.dict(os.environ, self.env, clear=True), mock.patch("urllib.request.urlopen", side_effect=OSError("429")):
            with self.assertRaises(SystemExit):
                send(fired)
