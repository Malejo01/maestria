# Extraer preguntas de exámenes viejos · medición BB1 (2026-12-07)

Real: extracción con claude-haiku-5-5, verificación con claude-sonnet-5-5. Gasto estimado: USD 0.025 (tope 1).

| Examen | Extraídas | Tipo bien | Clave bien | Salteadas | Verificador | Segundos |
|---|---|---|---|---|---|---|
| examen-matematica.pdf | 6 de 6 | 6 | 6 de 6 | 0 | ok 6 · mal 0 · sin verificar 0 | 5.3 |
| examen-biologia.docx | 5 de 5 | 5 | 4 de 4 | 0 | ok 4 · mal 0 · sin verificar 0 | 3.2 |
| examen-historia.png | 4 de 4 | 4 | 3 de 3 | 1 | ok 3 · mal 0 · sin verificar 0 | 2.6 |

Total: 15 extraídas de 15 esperadas; tipo bien 15; clave bien 13 de 13.

Los exámenes son ficticios (`qa-fixtures/bb1`, generados con `generar.mjs`); lo esperado está en `esperadas.json`. «Clave bien» no cuenta las que la IA dejó sin clave (quedan marcadas para revisar).
