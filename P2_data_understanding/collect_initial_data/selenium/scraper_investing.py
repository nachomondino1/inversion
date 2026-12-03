
# Importo librerias
import sys
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[3]))
import pandas as pd
from web_scraping_selenium import Crawler
from tqdm import tqdm
from datetime import datetime, timedelta
from common.set_up_logging import logger
from common import config
import re
from random import randint
from time import sleep

# Investing.com
# Investing.com es una de las mayores plataformas de información financiera y tiene un interés muy alto en proteger sus datos, su infraestructura y su experiencia de usuario.


class InvestingCrawler(Crawler):

    def __init__(self, headless: bool = True, browser: str = "Chrome", _print: bool = False):
        super().__init__(headless, browser)
        self.child_driver = self.driver
        self.SEC_WAIT_MIN = 0.8  # Espera para elementos que muchas veces no estan # con 0.2 fallaba extraccion de campos que si estaban como goals
        self.SEC_WAIT_MED = 1.5  # Espera para elementos que casi siempre estan
        self.SEC_WAIT_MAX = 5  # Espera para elementos que casi siempre estan
        self._print = _print # Para imprimir el funcionamiento de cada funcion y poder hacer pruebas...

    def accept_cookies(self):
        """
        Aceptar ventana emergente de cookies
        :return:
        """
        # Accept cookies (a veces no llega a cargar, igual creo que no afecta)
        boton_cookies = super().extract_tag(xpath='.//button[@id="onetrust-accept-btn-handler"]')
        super().click_boton(boton_cookies)

    def search_ticker(self, ticker):
        xpath = './/td[@id="search"]//input'
        super().fill_form(xpath_input=xpath, text=ticker)

    def extract_fields(self):
        d_row = {}

        xpath_table = "//div[starts-with(@class, 'screener_snapshot-table-wrapper')]"
        d_field_xpath = {
            'actual_price': f"//div[@class='quote-header-wrapper']//*[@class='quote-price_wrapper_price']", # f"//div[@id='js-quote-header-prices']//*[@class='quote-price_wrapper_price']",
            'target_price': f"{xpath_table}//td[text()='Target Price']/following-sibling::td",
            # 'goals_home': './/div[@class="detailScore__wrapper"]/span[1]', # './/div[@class="detailScore__wrapper"]/div[@class="detailScore__divider"]/preceding-sibling::span',
            # 'goals_away': './/div[@class="detailScore__wrapper"]/span[3]' #  './/div[@class="detailScore__wrapper"]/div[@class="detailScore__wrapper"]/following-sibling::span'
        }

        # Por campo a extraer
        for field, xpath in d_field_xpath.items():
            value = super().extract_tag(xpath=xpath, text=True, sec_wait=self.SEC_WAIT_MIN, print_fail=False)
            d_row[field] = value    
    
        if self._print:
            print(f"Data:: {d_row}")
        return d_row
    
    def extract_income_statement(self):

        table = super().extract_tag(xpath='//table[contains(@class, "indicators-table_table--freeze-column")]', sec_wait=self.SEC_WAIT_MAX)
        print(table)

        rows = super().extract_tags(tag_inicial=table, xpath='./tbody/tr[contains(@class, "cursor-pointer")]', sec_wait=self.SEC_WAIT_MAX)
        print(len(rows))

        # cursor-pointer [&:not(.no-hover):hover_svg]:text-link indicators-table_row__Q16TJ # row
        # indicators-table_row__Q16TJ indicators-table_no-hover__RZkJC # no row

        pass


    def extract_balance_sheet(self):
        pass

    def extract_cashflow(self):
        pass
   
def extract_data(l_tickers):

    tickers = pd.read_excel(config.P2_DATA / 'investing' / 'tickers.xlsx')

    # DEFINCION DE PARAMETROS & VARIABLES
    crawler = InvestingCrawler(headless=False)
    df = pd.DataFrame()
    
    current_datetime = datetime.now()
    current_date = current_datetime.date()
    print(current_date)

    # Accept cookies (a veces no llega a cargar, igual creo que no afecta)
    # crawler.accept_cookies()

    # Ingreso a pagina
    crawler.driver.get('https://www.investing.com/')
    progress_bar = tqdm(total=len(l_tickers), ncols=80)  # Inicializo barra de progreso

    l_statements = ['income-statement', 'balance-sheet']

    for ticker in l_tickers:
        print(f'TICKER: {ticker}')

        url_statement = tickers.loc[tickers['ticker'] == ticker, 'investing'].values
        crawler.driver.get(url_statement)

        # name = ...

        # Por estado financiero
        for statement in l_statements:

            # entro a pagina del sticker y al statement
            # url = f"https://www.investing.com/equities/{name}-{statement}"
            # crawler.driver.get(url)

            # Extraccion de campos        
            sleep(randint(2,5))
            d_data = crawler.extract_income_statement()
            print(d_data)
            
            
            crawler.driver.close()
            raise ValueError
            
            # Guardo datos del partido
            df = pd.concat([df, pd.DataFrame(d_data, index=[ticker])])
            progress_bar.update(1)

    # Finalizada la extraccion, cierro el web browser automático
    progress_bar.close()
    crawler.driver.close()

    # Guardo partidos de la season (por seguridad)
    df.to_excel(config.P2_DATA / 'investing' / f'{current_date}.xlsx', index=True)
    return df
    
# Código que se ejecuta solo cuando el archivo se ejecuta directamente
if __name__ == "__main__":
    # Parametros de corrida
    l_tickers = ["GOOG", "AMZN", "NFLX", "TSLA", "MELI", "UBER", "ABNB", "CRWD", "RYAAY", "DESP", "YPF", "IBKR", "NVDA", "BABA"]
    l_tickers = ["NVDA"]

    df = extract_data(l_tickers)
