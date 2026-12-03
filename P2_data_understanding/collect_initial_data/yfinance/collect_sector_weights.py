"""Pesos por sector del mercado mundial (composición de VT en Yahoo) -> data/P2/sector_weights.csv."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import pandas as pd
import yfinance as yf

from common import config

REFERENCE_ETF = "VT"
LABELS = {
    "technology": "Tecnología", "financial_services": "Finanzas", "industrials": "Industriales",
    "consumer_cyclical": "Consumo cíclico", "healthcare": "Salud", "communication_services": "Comunicaciones",
    "consumer_defensive": "Consumo defensivo", "energy": "Energía", "basic_materials": "Materiales",
    "utilities": "Servicios públicos", "realestate": "Inmobiliario",
}


def to_frame(weights: dict) -> pd.Series:
    s = pd.Series({LABELS.get(k, k): v * 100 for k, v in weights.items()}, name="weight_pct")
    return s.sort_values(ascending=False).round(2)


def fetch(retries=3) -> pd.Series:
    """Yahoo a veces responde 401 o falla un pedido suelto: se reintenta antes de rendirse."""
    for attempt in range(retries):
        try:
            return to_frame(yf.Ticker(REFERENCE_ETF).funds_data.sector_weightings)
        except Exception as e:  # dato secundario: un fallo no tiene que frenar la actualización ni las alertas
            print(f"intento {attempt + 1}/{retries} falló: {type(e).__name__}: {str(e)[:80]}")
            time.sleep(3 * (attempt + 1))
    return None


def main():
    s = fetch()
    if s is None:
        print("WARNING sin pesos sectoriales: se sigue sin ellos (la sección de sector no se muestra hoy)")
        return
    config.P2_DATA.mkdir(parents=True, exist_ok=True)
    s.to_csv(config.SECTOR_WEIGHTS_CSV, index_label="sector")
    print(f"OK {len(s)} sectores (fuente {REFERENCE_ETF}), suma {s.sum():.1f}%")


if __name__ == "__main__":
    main()
