# Claude principal: esfuerzo por uso (2026-12-03)

Sólo medición (tanda AM · AM0). Claude Haiku 5.5 con esfuerzo `ninguno` (pensamiento apagado), `bajo` y `medio` (pensamiento adaptativo), 5 casos por uso y variante, con los mismos casos y llamadas de la app que `scripts/qa/comparar-por-uso.ts`. Generado por `scripts/qa/medir-esfuerzo.ts`. Hasta AM0 la app no mandaba nada y Haiku corría en «medio» implícito.

Costo = tokens de entrada y salida (los de pensamiento van como salida) a los precios de `MODEL_PRICING_USD_PER_MTOK`. Calidad: pista y devolución con el juez de AJ a ciegas (buena = sin defectos del juez y sin tuteo); generación = preguntas válidas sobre pedidas; lectura = unidades exactas y al menos 80 % de los temas esperados. Gasto total medido (Haiku + juez): **US$0,2869** de un techo de US$1.50.

Regla de elección: gana la variante más rápida (p50), salvo que otra mejore la calidad en 5 puntos o más con 2 s o menos de p50 de más.

### Generación de cuestionarios

| Esfuerzo | Llamadas | Descartadas o con error | p50 | p90 | Costo por llamada | Tutean | Calidad | Detalle |
|---|---|---|---|---|---|---|---|---|
| ninguno | 5 | 1 | 11,0 s | 22,5 s | US$0,0024 | 0 | 100 % | 20 válidas de 20 pedidas; 1 repetidas; tipos obtenidos 8 de 8 pedidos |
| bajo | 5 | 0 | 9,4 s | 22,9 s | US$0,0031 | 0 | 100 % | 25 válidas de 25 pedidas; 1 repetidas; tipos obtenidos 11 de 11 pedidos |
| medio | 5 | 0 | 9,6 s | 20,8 s | US$0,0030 | 0 | 100 % | 25 válidas de 25 pedidas; 1 repetidas; tipos obtenidos 11 de 11 pedidos |

### Pista

| Esfuerzo | Llamadas | Descartadas o con error | p50 | p90 | Costo por llamada | Tutean | Calidad | Detalle |
|---|---|---|---|---|---|---|---|---|
| ninguno | 5 | 0 | 1,6 s | 2,3 s | US$0,0002 | 0 | 60 % | regala 40 %; contenido falso (inventa material) 0 %; orienta 100 %; sin pista 0 de 5; juzgadas 5 |
| bajo | 5 | 0 | 2,0 s | 4,3 s | US$0,0003 | 0 | 80 % | regala 20 %; contenido falso (inventa material) 0 %; orienta 100 %; sin pista 0 de 5; juzgadas 5 |
| medio | 5 | 1 | 3,6 s | 5,8 s | US$0,0005 | 0 | 80 % | regala 0 %; contenido falso (inventa material) 0 %; orienta 100 %; sin pista 1 de 5; juzgadas 4 |

### Devolución del error

| Esfuerzo | Llamadas | Descartadas o con error | p50 | p90 | Costo por llamada | Tutean | Calidad | Detalle |
|---|---|---|---|---|---|---|---|---|
| ninguno | 5 | 0 | 3,4 s | 3,7 s | US$0,0006 | 0 | 20 % | explica la confusión 20 %; contenido falso 20 %; nivel adecuado 100 %; juzgadas 5 |
| bajo | 5 | 0 | 5,2 s | 7,4 s | US$0,0009 | 0 | 100 % | explica la confusión 100 %; contenido falso 0 %; nivel adecuado 100 %; juzgadas 5 |
| medio | 5 | 0 | 7,9 s | 8,6 s | US$0,0011 | 0 | 100 % | explica la confusión 100 %; contenido falso 0 %; nivel adecuado 100 %; juzgadas 5 |

### Lectura de programa

| Esfuerzo | Llamadas | Descartadas o con error | p50 | p90 | Costo por llamada | Tutean | Calidad | Detalle |
|---|---|---|---|---|---|---|---|---|
| ninguno | 5 | 0 | 2,2 s | 3,6 s | US$0,0005 | 0 | 100 % | unidades 15 de 15 esperadas; temas leídos 96 % de los esperados |
| bajo | 5 | 0 | 4,1 s | 5,5 s | US$0,0007 | 0 | 100 % | unidades 15 de 15 esperadas; temas leídos 95 % de los esperados |
| medio | 5 | 0 | 4,0 s | 4,4 s | US$0,0007 | 0 | 100 % | unidades 15 de 15 esperadas; temas leídos 96 % de los esperados |

## Elección por uso

- **Generación de cuestionarios**: bajo — la más rápida; ninguna otra mejora la calidad en 5 puntos con 2 s o menos de p50 de más.
- **Pista**: bajo — mejora la calidad en 20 puntos sobre la más rápida (ninguno) con 0.3 s más de p50.
- **Devolución del error**: bajo — mejora la calidad en 80 puntos sobre la más rápida (ninguno) con 1.9 s más de p50.
- **Lectura de programa**: ninguno — la más rápida; ninguna otra mejora la calidad en 5 puntos con 2 s o menos de p50 de más.

## Variables para Vercel

```
MAESTRIA_MODELO_GENERAR_CUESTIONARIO=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_CORREGIR=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_REVANCHA=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_PISTA=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_LEER_PROGRAMA=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_EXTRAER_PROGRAMA=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_GUIA_PROGRAMA=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_ENSAYO=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_RUBRICA_ENSAYO=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_CORREGIR_TIPOS=anthropic/claude-haiku-5-5
MAESTRIA_MODELO_DIVIDIR_PARRAFO=anthropic/claude-haiku-5-5
MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO=bajo
MAESTRIA_ESFUERZO_CORREGIR=bajo   # sin medir: igual que «devolucion»
MAESTRIA_ESFUERZO_EXPLICAR_ERROR=bajo
MAESTRIA_ESFUERZO_REVANCHA=bajo   # sin medir: igual que «generacion»
MAESTRIA_ESFUERZO_PISTA=bajo
MAESTRIA_ESFUERZO_LEER_PROGRAMA=ninguno   # sin medir: igual que «lectura»
MAESTRIA_ESFUERZO_EXTRAER_PROGRAMA=ninguno
MAESTRIA_ESFUERZO_GUIA_PROGRAMA=ninguno   # sin medir: igual que «lectura»
MAESTRIA_ESFUERZO_ENSAYO=bajo   # sin medir: igual que «devolucion»
MAESTRIA_ESFUERZO_RUBRICA_ENSAYO=ninguno   # sin medir: igual que «lectura»
MAESTRIA_ESFUERZO_CORREGIR_TIPOS=ninguno   # sin medir: igual que «lectura»
MAESTRIA_ESFUERZO_DIVIDIR_PARRAFO=ninguno   # sin medir: igual que «lectura»
MAESTRIA_MODELO_RESPALDO=google/gemini-3.1-flash-lite
```

Los usos que no se midieron llevan la variante del uso medido más parecido (anotado al lado). `evaluar_calidad` (el juez) queda como está: sin `MAESTRIA_MODELO_EVALUAR_CALIDAD` (usa el evaluador por defecto) y con esfuerzo `ninguno` salvo que se decida otra cosa.
