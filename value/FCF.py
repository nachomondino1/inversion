

def calcular_valor_intrinseco(años, g, fcf_actual, shares_outstanding, wacc, crecimiento_anual):
    """
    Esta función calcula el valor intrínseco de una acción utilizando el método de flujo de caja descontado (DCF).
        Se basa en la proyección de los flujos de caja futuros y su descuento al valor presente.

    # Parameters:
        años:
            int: número de años a proyectar
        
        g: crecimiento a perpetuidad
            float: tasa de crecimiento a perpetuidad

            La tasa de crecimiento a perpetuidad (g) es el porcentaje al que se espera que una empresa crezca indefinidamente en el futuro. 
            Se usa en modelos financieros, especialmente en el método de Valor Terminal, para estimar el flujo de caja más allá del período de proyección explícita.
            
            ¿Cómo se elige?
            - Para empresas consolidada y madura, suele oscilar entre 1.5% y 3%, alineado con la inflación o el PIB.
            - Para empresas en crecimiento, podría estar entre 3% y 5%, pero debe justificarse con evidencia de expansión futura.

            Valores demasiado altos pueden sobreestimar el valor de la empresa, haciendo la inversión parecer más atractiva de lo que es.

        fcf_actual:
            Lo podes obtener del estado de flujo de caja en la cuenta "Free Cash Flow"
            float: flujo de caja libre actual
        
        shares_outstanding:
            Tambien se puede calcular como Total Equity / Book Value Per Share.
            int: número de acciones en circulación (values in Millions, USD)
        
        wacc:
            No se como se calcula, pero sino sacalo de GF.
            float: tasa de descuento (Weighted Average Cost of Capital)
        
        crecimiento_anual:
            Podes definirlo segun tus expectativas de crecimiento de la empresa.
            float: tasa de crecimiento anual esperada
        
    # Returns:
        float: valor intrínseco estimado por acción
    """
    # (1) Proyectar FCFs
    fcfs = [fcf_actual * ((1 + crecimiento_anual) ** i) for i in range(1, años + 1)]

    # (2) Calcular valor presente de FCFs
    vp_fcfs = [fcf / ((1 + wacc) ** (i + 1)) for i, fcf in enumerate(fcfs)]

    # (3) Calcular valor terminal y descontarlo
    fcf_último = fcfs[-1]
    valor_terminal = fcf_último * (1 + g) / (wacc - g)
    vp_valor_terminal = valor_terminal / ((1 + wacc) ** años)

    # (4) Sumarlo todo
    valor_empresa = sum(vp_fcfs) + vp_valor_terminal

    # (5) calcular el valor por acción
    valor_por_accion = valor_empresa / shares_outstanding
    return valor_por_accion

def data(ticker):
    """
    Esta función devuelve un diccionario con los datos necesarios para calcular el valor intrínseco de una acción.
    # Parameters:
        ticker:
            str: símbolo de la acción (ej. "AAPL", "GOOG", etc.)
    # Returns:
        dict: diccionario con los datos necesarios para el cálculo
    """
    d = {
        "GOOG": {
            'fcf_actual': 74_881, 
            'shares_outstanding': 12_220,
            'wacc': 0.09,
            'eps_past_5y': 0.2676,
            'eps_next_5y': 0.1343, # EPS next 5Y	
        },
        "META": {
            'fcf_actual': 54_072,  
            'shares_outstanding': 2_534, 
            'wacc': 0.1073,
            'eps_past_5y': 0.2999,
            'eps_next_5y': 0.1044,
        },
        "MSFT": {
            'fcf_actual': 70_031,  
            'shares_outstanding': 7_435, 
            'wacc': 0.0973,
            'eps_past_5y': 0.1845,
            'eps_next_5y': 0.1445,
        },
        "WISE": {
            'fcf_actual': 3_236,  
            'shares_outstanding': 1_005, 
            'wacc': 0.1018,
            'eps_past_5y': 1.21,
            'eps_next_5y': 1, # no tengo el dato
        },
        "AAPL": {
            'fcf_actual': 98_299,  
            'shares_outstanding': 15_040, 
            'wacc': 0.1095,
            'eps_past_5y': 0.1541,
            'eps_next_5y': 0.0869, # no tengo el dato
        },
        'IBKR': {
            'fcf_actual': 1_823,  
            'shares_outstanding': 108.98, 
            'wacc': 0.3154,
            'eps_past_5y': 0.2701,
            'eps_next_5y': 0.0656, # no tengo el dato
        },
        'AMZN': {
            'fcf_actual': 32_878,  
            'shares_outstanding': 10_593, 
            'wacc': 0.1232,
            'eps_past_5y': 0.3689,
            'eps_next_5y': 0.1752,
        },
        'ABNB': {
            'fcf_actual': 4_484,  
            'shares_outstanding': 623, 
            'wacc': 0.1245,
            'eps_past_5y': 0.1577,
            'eps_next_5y': 0.1192, 
        },
        'MELI':{
            'fcf_actual': 5_355.53,  
            'shares_outstanding': 50.70, 
            'wacc': 0.1326,
            'eps_past_5y': 0.9850,
            'eps_next_5y': 0.3149, 
        },
        'NVDA': {
            'fcf_actual': 60_853,  
            'shares_outstanding': 24_477, 
            'wacc': 0.096,
            'eps_past_5y': 0.9183,
            'eps_next_5y': 0.2964, 
        },
        'CRM': {
            'fcf_actual': 12_434,  
            'shares_outstanding': 962, 
            'wacc': 0.1245,
            'eps_past_5y': 1.1211,
            'eps_next_5y': 0.1255, 
        },
    }
    return d[ticker]

def main():
    # Selecciona la empresa
    l_tickers = ["GOOG", "META", "MSFT", "WISE", 'AAPL', 'IBKR', 'AMZN', 'ABNB', 'MELI', 'NVDA', 'CRM']

    for ticker in l_tickers:
        print(f"Calculando valor intrínseco para {ticker}...")

        # (1) Obtengo data de la empresa
        d = data(ticker)
        crecimiento_anual = d['eps_next_5y'] #  (d['eps_next_5y'] + d['eps_past_5y']) / 2
        print(d)

        # (2) Calcular el valor intrínseco
        valor_por_accion = calcular_valor_intrinseco(años=5, g=0.025, fcf_actual=d['fcf_actual'], shares_outstanding=d['shares_outstanding'], wacc=d['wacc'], crecimiento_anual=crecimiento_anual)
        print(f"Valor intrínseco estimado por acción: ${valor_por_accion:.2f}")


if __name__ == "__main__":
    main()

