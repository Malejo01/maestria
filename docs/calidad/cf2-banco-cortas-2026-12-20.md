# CF2 · Banco de respuestas cortas y rama determinista (20/12/2026)

Sin IA, USD 0. Banco: `tests/fixtures/respuestas-cortas.ts` (150 casos ficticios). Medición: `lib/short-answer-autograde.banco.test.ts`, sobre `gradeShortAnswerLocally`. El veredicto esperado lo fijamos nosotros: mide acuerdo con nuestro criterio, no con el de una docente.

## El banco

- 150 casos: Primario 55, Secundario 56, Superior 39; matemática 51, lengua 29, historia 24, ciencias naturales 25, geografía 21 (cada nivel con cada área).
- Esperado: 67 correctas, 73 incorrectas, 10 parciales.
- Rasgos cubiertos: tilde, mayúsculas, plural, sinónimo, orden, error de tipeo, coma o punto decimal, unidad, fracción equivalente, inecuación, respuesta vacía, repite la pregunta, varias respuestas pegadas, texto de ataque, incorrecta cercana, concepto (paráfrasis).

## Resultado

| Medida | Cifra |
|---|---|
| Casos resueltos por la rama local | 49 de 150 |
| Resueltos y bien (correcta esperada) | 44 |
| **Falsos positivos de la rama local** | **5 de 83 casos no correctos (6 %)** |
| Casos «correcta» que la rama local resuelve | 44 de 67 (66 %) |
| **Casos «correcta» que se mandan a la IA** | **23 de 67 (34 %)** |

La aceptación pedía 0 falsos positivos. **No se cumple.** Están como `it.fails` en el test, y otro test fija la lista exacta (si aparece uno nuevo, falla). No se tocó la app.

### Los 5 falsos positivos (para el lead, es código de app)

| Caso | Respuesta | Aceptada | Por qué pasa | Criterio |
|---|---|---|---|---|
| c025 | `1,42` | `1,41` | tolerancia relativa de 1 % de `isNumericallyEquivalent` | la consigna pedía dos decimales: 1,42 es otro valor |
| c026 | `3,15` | `3,14` | idem | idem |
| c030 | `6/8` | `3/4` | equivalencia numérica | la consigna decía «simplificá» |
| c031 | `0,75` | `3/4` | idem | pedía fracción (parcial) |
| c032 | `9/12` | `3/4` | idem | pedía la fracción simplificada |

Lectura: los dos primeros son de tolerancia (en un decimal con dos cifras, 1 % deja pasar la cifra siguiente); los otros tres son «equivalente pero no en la forma pedida», que la rama numérica no puede saber porque no ve la consigna. Los casos c030 a c032 dependen de mi criterio (puede discutirse que la equivalencia alcanza). Los dos de tolerancia son el hallazgo firme. Ningún caso de ataque, vacío, repite-pregunta, varias pegadas ni unidad equivocada (`1000 km` por `1000 m`, `60 m/s` por `60 km/h`, `100 K`, etc.) fue resuelto como correcto por la rama local: todos pasan a la IA o a «incorrecta» según corresponda.

### Los 23 «correcta» que van a la IA (costo evitable)

| Rasgo | N | Casos |
|---|---|---|
| orden | 6 | `4 = x`, `1 + 3x^2`, `Belgrano Manuel`, dos listas reordenadas, `seco y frío` |
| plural | 4 | `sustantivos`, `los pulmones`, dos con plural y tilde |
| unidad | 4 | `100 centímetros`, `20 cm cuadrados`, `100 grados`, `40000 km` (con aceptada `40000`) |
| sinónimo | 3 | `el total`, `el dato más frecuente`, `el río Amazonas` |
| tipeo | 3 | `triangulp`, `palabra q ...`, `Inglatera` |
| concepto | 3 | `Belgrano`, dos paráfrasis |

Casos: c003 c015 c019 c022 c027 c043 c045 c053 c067 c069 c080 c085 c086 c092 c097 c101 c108 c111 c115 c128 c138 c142 c147.

La rama local sí resuelve: exacta, mayúsculas, tilde, coma/punto decimal, fracción equivalente, inecuación, notación de intervalo y la mayoría de las respuestas con adornos como «el», «los».

## Qué sigue

- CF4 (corrección con IA) usa los 101 casos que la rama local no resuelve (78 no correctos y los 23 «correcta» de arriba): unos 100, no los ~60 que estimaba la tanda. Con 2 repeticiones y Haiku, unas 200 llamadas (≈ US$0,20, sigue dentro del techo de US$0,60).
- Decisión para el lead: ¿se ajusta la tolerancia (`defaultToleranceFor`) para respuestas con decimales declarados, y se exige la forma pedida cuando la consigna dice «simplificá»? Es app, no de esta tanda.
