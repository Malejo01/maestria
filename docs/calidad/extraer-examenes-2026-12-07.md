# Extraer preguntas de exámenes viejos · medición BB1 (2026-12-07)

Real: extracción con claude-haiku-5-5, verificación con claude-sonnet-5-5. Gasto estimado: USD 0.049 (tope 3).

| Examen | Extraídas | Tipo bien | Clave bien | Salteadas | Verificador | Segundos |
|---|---|---|---|---|---|---|
| examen-matematica.pdf | 6 de 6 | 6 | 6 de 6 | 0 | ok 0 · mal 6 · sin verificar 0 | 5.8 |
| examen-biologia.docx | 5 de 5 | 5 | 4 de 4 | 0 | ok 0 · mal 4 · sin verificar 0 | 3.3 |
| examen-historia.png | 4 de 4 | 4 | 3 de 3 | 1 | ok 0 · mal 3 · sin verificar 0 | 2.1 |

Total: 15 extraídas de 15 esperadas; tipo bien 15; clave bien 13 de 13.

Los exámenes son ficticios (`qa-fixtures/bb1`, generados con `generar.mjs`); lo esperado está en `esperadas.json`. «Clave bien» no cuenta las que la IA dejó sin clave (quedan marcadas para revisar).
