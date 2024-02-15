def calcular_rendimiento(valor_inicial, valor_final, depositos):
    """
    Calculo de rendimiento de tu cartera teniendo en cuenta depositos
    """
    suma_depositos = sum(depositos)
    valor_inicial_con_depositos = valor_inicial + suma_depositos
    rendimiento_porcentaje = ((valor_final - valor_inicial_con_depositos) / valor_inicial_con_depositos) * 100
    return rendimiento_porcentaje

# Ejemplo de uso:
valor_inicial = 1000
valor_final = 1500
depositos = [100, 200, 300]  # Ejemplo de depósitos realizados durante el período

rendimiento = calcular_rendimiento(valor_inicial, valor_final, depositos)
print("El rendimiento de la inversión es:", rendimiento, "%")