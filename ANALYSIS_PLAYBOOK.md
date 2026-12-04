# Playbook de análisis: cómo mostrar un ratio

Cuándo usarlo: antes de agregar un ratio nuevo (A / B) al sitio, o de cambiar cómo se muestra uno existente.

## La regla

Un **ratio** (nivel, percentil, desvíos «z», balanza contra la media) solo tiene sentido si el ratio **vuelve a su media**: lejos de ella, lo esperable es que regrese. Si no vuelve, el nivel y el z no dicen nada y se usa la **caída relativa** (drawdown del ratio: cuánto está debajo de su propio máximo).

No se decide a mano ni por intuición: lo decide `reverts_to_mean()` en `P3_data_preparation/construct_indicators.py` para cada ratio, en cada corrida. La watchlist no tiene flags (`trending`): un ratio nuevo solo necesita `num`, `den` y los nombres.

## Cómo se mide

1. Se toma el ratio mensual en logaritmo.
2. Cada mes se calcula su desvío (z) con la media y el desvío **hasta ese mes** (sin mirar el futuro).
3. Se correlaciona ese z con el **cambio del ratio en los 12 meses siguientes**. Correlación negativa = tendió a volver; cerca de 0 = el desvío no predice nada; positiva = momentum (se aleja).
4. Se compara contra **500 caminos al azar** (sin reversión) de la misma longitud y volatilidad: `p` = proporción de caminos al azar con una correlación igual o más negativa.
5. **Revierte** si `p ≤ 10%` y hay **15+ años** de datos. Si no: caída relativa.

## Por qué la simulación y no un umbral fijo

Con pocos años, hasta un camino al azar da correlaciones negativas por casualidad. Simulado: la media es −0,25 a 12 años, −0,21 a 16 y −0,15 a 26, y en 1 de cada 20 casos llega a −0,53, −0,53 y −0,41. Un umbral de −0,25 habría clasificado como «vuelve a la media» al 45% de los caminos al azar de 16 años y al 28% de los de 26. Cualquier test de este tipo se calibra contra el azar, nunca contra un número que «se ve razonable».

Menos de 15 años: no se puede decir que revierte (aunque la correlación se vea fuerte, como IHAK o CIBR). Se muestra como caída relativa.

## Lo que salió (diciembre 2026)

| Ratio | Correlación z → cambio 12m | p | Se muestra como |
|---|---|---|---|
| Oro / Plata | −0,40 | 0,08 | **Ratio** |
| US / Ex-US | −0,45 | 0,06 | **Ratio** |
| S&P 500 / Oro | +0,06 | 0,87 | Caída relativa |
| S&P 500 / Plata | +0,04 | 0,85 | Caída relativa |
| Acciones / Bonos largos | −0,01 | 0,75 | Caída relativa |
| Tecnología, Semiconductores | +0,36 / +0,30 | ~1 | Caída relativa (momentum) |
| Salud, Financiero, Energía | −0,07 / 0,00 / +0,04 | 0,66–0,85 | Caída relativa |
| Medianas, Chicas vs. grandes | +0,22 / +0,12 | ~0,95 | Caída relativa |
| Bitcoin / Oro, Letras, IHAK, CIBR | — | — | Caída relativa (menos de 15 años) |

Consecuencia: casi nada revierte con la historia disponible. Las alertas por desvíos sobre un ratio que no revierte (hoy `sp500-caro-vs-oro`, `oro-caro-vs-sp500`) no tienen respaldo estadístico: tomalas como orientativas.

## Reglas para futuros gráficos

- **Un solo criterio por familia.** No mezclar ratios y caídas relativas dentro de una misma sección sin que lo decida la regla de arriba (confunde). Si una sección tiene ambos, la página lo explica en una línea.
- **Números legibles.** Un ratio de 0,01 no se entiende: o se invierte (B / A) o se usa caída relativa (en %).
- **Percentiles, no desvíos,** cuando la distribución no es normal (CAPE).
- **Poca historia = conclusión débil.** Decirlo en la página, no esconderlo.
- **Verificar con datos antes de afirmar un patrón.** Calcular, comparar contra el azar, y recién ahí decidir el gráfico.
- Los tests (`tests/test_indicators.py`, clase `ReversionAMedia`) cubren que distinga reversión de tendencia y que poca historia no alcance.
