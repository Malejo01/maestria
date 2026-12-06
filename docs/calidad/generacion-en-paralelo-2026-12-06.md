# Medición de «generar en paralelo y a la vista» (AM1)

Modelo real: anthropic/claude-haiku-5-5, contra staging. Gasto estimado: US$0,2567 (tope US$2,0000).

Meta: primera pregunta < 6 s y 10 preguntas < 14 s (mediana) con Haiku.

| Forma | Preguntas | Casos | Funcionaron | Primera (mediana / prom.) | Total (mediana / prom.) | Entregadas | Repetidas | Tipos | Costo |
|---|---|---|---|---|---|---|---|---|---|
| Antes (sin stream) | todas | 20 | 18 de 20 | 31,1 s / 30,9 s | 31,1 s / 30,9 s | 225 de 250 | 0 | 32 de 38 | US$0,1041 |
| Antes (sin stream) | 10 | 10 | 9 de 10 | 17,6 s / 25,7 s | 17,6 s / 25,7 s | 90 de 100 | 0 | 16 de 19 | US$0,0430 |
| Antes (sin stream) | 15 | 10 | 9 de 10 | 32,4 s / 36,2 s | 32,4 s / 36,2 s | 135 de 150 | 0 | 16 de 19 | US$0,0611 |
| Después (en paralelo) | todas | 20 | 20 de 20 | 4,5 s / 5,2 s | 12,9 s / 13,5 s | 250 de 250 | 0 | 38 de 38 | US$0,1526 |
| Después (en paralelo) | 10 | 10 | 10 de 10 | 3,9 s / 5,0 s | 10,7 s / 12,5 s | 100 de 100 | 0 | 19 de 19 | US$0,0673 |
| Después (en paralelo) | 15 | 10 | 10 de 10 | 4,7 s / 5,5 s | 13,8 s / 14,5 s | 150 de 150 | 0 | 19 de 19 | US$0,0854 |
