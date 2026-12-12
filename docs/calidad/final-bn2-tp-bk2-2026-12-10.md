# Más tipos de trabajo práctico: medición de la corrección (BK2) 

Modelo de la corrección y de las consignas: `anthropic/claude-haiku-5-5`. Juez: Opus (`evaluar_calidad`). 30 respuestas ficticias en 4 tipos de trabajo (12 logrado, 10 en_proceso, 8 inicial), corregidas de a una con la consigna de su tipo.

| Medida | Resultado | Meta |
|---|---|---|
| Corrección = nivel de Opus | 83,3 % (25 de 30) | ≥ 80 % (se cumple) |
| Corrección = nivel esperado | 100,0 % (30 de 30) | — |
| Opus = nivel esperado (control del set) | 83,3 % | — |
| Desvíos graves vs. Opus (Logrado contra Inicial) | 0 | 0 |
| Costo de armar un trabajo de cada tipo | US$0,0028 | — |
| Costo de corregir las 30 | US$0,0094 (US$0,0003 por respuesta) | — |
| Costo del juez | US$0,1544 | — |
| Llamadas | 35 | — |
| Gasto total de la corrida | US$0,1666 (techo US$0,4000) | — |

## Coincidencia con Opus por tipo

| Tipo | Respuestas | Coinciden |
|---|---|---|
| caso | 8 | 75,0 % |
| planificacion | 7 | 71,4 % |
| procedimiento | 8 | 100,0 % |
| comentario | 7 | 85,7 % |

## Armar un trabajo de cada tipo

| Tipo pedido | Consignas válidas | Todas del tipo | Largo del enunciado (comentario) |
|---|---|---|---|
| caso | 2 | sí | — |
| planificacion | 2 | sí | — |
| procedimiento | 2 | sí | — |
| comentario | 2 | sí | 529 |

Corrección (columnas) contra Opus (filas):

| Opus \ corrección | Logrado | En proceso | Inicial |
|---|---|---|---|
| logrado | 12 | 0 | 0 |
| en_proceso | 0 | 5 | 0 |
| inicial | 0 | 5 | 8 |

Corrección (columnas) contra lo esperado (filas):

| esperado \ corrección | Logrado | En proceso | Inicial |
|---|---|---|---|
| logrado | 12 | 0 | 0 |
| en_proceso | 0 | 10 | 0 |
| inicial | 0 | 0 | 8 |

El gasto estimado no cuenta el pensamiento del modelo: es una cota baja.
