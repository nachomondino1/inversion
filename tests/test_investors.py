"""P3 construct_investors: experimento de los cinco inversores (mismo aporte, distinto día de compra)."""
import unittest

import numpy as np
import pandas as pd

from P3_data_preparation.construct_investors import build, windows


class Investors(unittest.TestCase):
    def test_timing_ordena_a_los_inversores(self):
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
        idx = pd.bdate_range("2000-06-01", "2010-06-30")      # no tiene completos ni el primer ni el último año
        s = pd.Series(np.linspace(100, 200, len(idx)), index=idx)
        ws = windows(s, 5)
        self.assertEqual(ws[0]["start"], 2001)
        self.assertEqual(ws[-1]["end"], 2009)
