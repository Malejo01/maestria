# Medición de la corrección del trabajo práctico (BI3)

Modelo de la corrección y de las consignas: `anthropic/claude-haiku-5-5`. Juez: Opus (`evaluar_calidad`). 20 respuestas ficticias de *Didáctica de la Matemática*, 5 trabajos de 4 consignas.

| Medida | Resultado |
|---|---|
| Corrección = nivel esperado | 90,0 % (18 de 20) |
| Corrección = nivel de Opus | 90,0 % (18 de 20) |
| Opus = nivel esperado (control del set) | 100,0 % |
| Desvíos graves vs. esperado (Logrado contra Inicial) | 0 |
| Costo de armar las consignas | US$0,0010 |
| Costo de corregir un trabajo (4 consignas) | US$0,0008 |
| **Costo por trabajo práctico (armar + corregir)** | **US$0,0018** |
| Costo del juez | US$0,0896 |
| Llamadas | 7 (1 armar, 5 corregir, 1 juez) |
| Gasto total de la corrida | US$0,0944 |

Corrección (columnas) contra lo esperado (filas):

| esperado \ corrección | Logrado | En proceso | Inicial |
|---|---|---|---|
| logrado | 7 | 1 | 0 |
| en_proceso | 0 | 8 | 0 |
| inicial | 0 | 1 | 3 |

Corrección (columnas) contra Opus (filas):

| Opus \ corrección | Logrado | En proceso | Inicial |
|---|---|---|---|
| logrado | 7 | 1 | 0 |
| en_proceso | 0 | 8 | 0 |
| inicial | 0 | 1 | 3 |

Gasto de la estimación: no cuenta el pensamiento del modelo (si lo hubiera): es una cota baja.