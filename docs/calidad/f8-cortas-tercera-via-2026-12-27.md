# Las cortas con un revisor al armar, medido en staging (L22-a, C419 y C420) · 27/12/2026

La pregunta es si un revisor que corre al armar el banco y retira o completa las respuestas cortas ataca lo que encontró F8 ([informe](f8-staging-2026-12-27.md)): consignas ambiguas o con más de una respuesta correcta, y aceptadas incompletas.

## Cómo se midió
- **Muestra:** las mismas 20 cortas de F8, con semilla «f8» y n = 80 sobre 259 servibles en staging. Los ids coinciden con los de F8, incluidas las cinco que F8 había marcado.
- **Revisor:** `claude-sonnet-5-5`. Su salida marca `ambigua`, `falta_informacion` y `faltan_aceptadas`, y la acción la decide el código, no el modelo: retirar si es ambigua o le falta información, completar si faltan aceptadas, y si no, dejar.
- **Juez:** `claude-opus-5` con esfuerzo bajo, el de F8. Juzga la original en la misma corrida y, si la corta quedó completada, también la versión revisada, armada en memoria.
- **Sin escritura:** no se escribió nada en la base ni en `ai_usage_log`. El armado del banco no cambió. El script corre solo en staging.
- **Criterio:** la lectura de C420 quedó escrita antes de medir, con un ajuste de la revisión, también antes de medir: una completada que vuelve con cualquier otro error también frena.

## Resultado (agregados, sin enunciados)

| Qué | Resultado |
|---|---|
| Acción del revisor | 6 retiradas, 13 completadas, 1 dejada |
| Retiradas | 6/20 = 30 % (IC 95 % 14,5 %–51,9 %) |
| Marcadas por el juez en la original | 5; el revisor ataca **5 de 5** (IC 56,6 %–100 %) |
| Sanas retiradas | **1/15 = 6,7 %** (IC 1,2 %–29,8 %) |
| Completadas re-juzgadas con «más de una correcta» | **0/13** (IC 0 %–22,8 %) |
| Completadas re-juzgadas con otro error | **0/13** (IC 0 %–22,8 %) |
| Completadas que frenan las reglas del banco | 0 |
| Lectura de C420 | **se recomienda**: ataca, cuida las sanas y completa bien. Con n = 20, orienta |
| Costo del revisor | **USD 0,0034 por corta** |
| Gasto total de la corrida, juez incluido | USD 0,37 (estimado: 1,01; tope: 1,5) |

## Cómo se lee
- **Cortas con problema:** el revisor retira o completa todas las que el juez encuentra mal. Las cuatro ambiguas se retiran y las de aceptadas incompletas se completan.
- **Cortas sanas:** se pierde 1 de cada 15. Las otras se completan con más aceptadas y, después de completarlas, el juez no encuentra errores nuevos.
- **Costo:** USD 0,0034 por corta revisada. Revisar un banco de 60 cortas cuesta unos USD 0,20 en total.
- **Volumen:** la tasa de retiro (30 %) es alta. Un banco que hoy tiene 58 cortas en staging quedaría en unas 40. Para medirlo sobre todas las cortas, en lugar de esta muestra, sin juez: `--correr --todas`.
- **Alcance:** el banco de staging sale de lotes de prueba de tres programas de staging. Es el mismo pipeline, pero no son los programas reales.

## Para la decisión de Mauro (L13.3)
| Opción | Qué ataca | Costo | Qué se pierde |
|---|---|---|---|
| (a) No servir cortas desde el banco | todo, porque saca el tipo | 0 | el 25 % del banco |
| (b) Verificar las numéricas al armar | no ataca lo que se vio: las claves numéricas salieron bien | ≈ USD 0,0055 por pregunta | nada |
| (c) Revisor de cortas al armar | 5 de 5 problemas, sin errores nuevos | ≈ USD 0,0034 por corta | ~30 % de las cortas (1 de 15 sanas) |

Prender (c) en el armado es un cambio de código que lleva su propia tanda, con un tope en el lote y una variable para prenderlo. Mientras Mauro no decida, producción sigue igual.
