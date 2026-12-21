# «Explicar mi error» (CZ4): ¿el 33 % de CF5 es por el pensamiento apagado?

Fecha: 21/12/2026. Medición con IA real, una sola corrida. No cambia ningún modelo, prompt ni variable de la app: solo mide.

## Qué se pregunta

El 30/11, Haiku 5.5 dio 6 % de contenido falso en «explicar mi error» (5 de 90). El 21/12, en CF5, dio 33 % (10 de 30), con el mismo juez. Los intervalos de 95 % de Wilson no se tocan (2,4 a 12,4 % contra 19,2 a 51,2 %). Entre las dos mediciones cambiaron dos cosas, y esta corrida prueba la más barata: el esfuerzo.

## Lo que cambió en `explicar_error` entre el 30/11 y hoy (sin IA, escrito antes de medir)

Base del 30/11: `1687925a` (feat aj4, 16:52). Se comparó con `git diff 1687925a HEAD`.

| Qué | 30/11 | Hoy | Commit |
|---|---|---|---|
| **Esfuerzo de Claude** | no se mandaba nada: Haiku 5.5 trae el pensamiento adaptativo prendido con esfuerzo «medium» por defecto, así que corría en «medio» sin que nadie lo pidiera | `MAESTRIA_ESFUERZO_EXPLICAR_ERROR`, por defecto `ninguno` = `thinking: disabled` | AM0, `549b610a` (05/12; `lib/modelos-ia.ts:54-64`) |
| **Prompt** `buildExplainErrorPrompt` | tuteo en varias frases («Reconstruye», «Trátalo», «Verifica la cuenta», «¡Casi lo tienes!») | voseo: «Reconstruí», «Tratalo», «Comprobá la cuenta», «¡Casi lo tenés!» y una frase nueva al final del objetivo, «Escribile siempre en voseo rioplatense» | BF5, `8981fd21` y `4182dbef` (09/12), desde `70c9d65a` (AM3) para los textos |
| `maxOutputTokens` | 4000 | 4000 | sin cambio |
| `temperature` | 0,5 | 0,5 (el envoltorio la quita para Claude: `quitarMuestreo`, desde `4c2db43d` del 30/11, ya estaba) | sin cambio |
| Streaming | no | la ruta sale por stream con `Accept: text/plain` | AM2 |
| Respaldo | Haiku como respaldo de Gemini, con el esfuerzo del uso | igual, pero con el esfuerzo `ninguno` | AM0 |

El resto del diff de `lib/education-context.ts` entre las dos fechas es de otros prompts (reglas de exactitud por materia y orientación de la generación de cuestionarios, `REGLAS_LENGUA`, `REGLAS_HISTORIA`, etc., BD14 y BE3): **no entran en `buildExplainErrorPrompt`**. Del prompt de la explicación cambiaron solo las seis frases de voseo de arriba, ninguna de contenido.

Otra diferencia que no es del producto sino de la medición: el 30/11 el juez (Opus 5) corrió con `--effort=high`; CF5 lo corrió sin `--effort`, o sea con el valor por defecto de `evaluar-con-claude.ts`, `medium`. Esta corrida usa el mismo que CF5 (`medium`), para que la comparación con CF5 sea limpia. Con el 30/11 no es del todo limpia: es un confundido más, y el documento lo lleva así.

## Las tres mediciones anteriores

| Medición | Modelo (esfuerzo) | N juzgadas | Contenido falso | Intervalo de 95 % (Wilson) | Explica del todo |
|---|---|---|---|---|---|
| 30/11 antes de AJ4 | Gemini 3.1 flash-lite | 90 | 17 (19 %) | 12,1 a 28,2 % | 71 (79 %) |
| 30/11 después de AJ4 | Gemini 3.1 flash-lite | 87 | 16 (18 %) | 11,6 a 27,8 % | 73 (84 %) |
| 30/11 prueba | Haiku 5.5 (implícito «medio») | 90 | 5 (6 %) | 2,4 a 12,4 % | 58 (64 %) |
| CF5, 21/12 | Haiku 5.5 (ninguno) | 30 | 10 (33 %) | 19,2 a 51,2 % | 14 (47 %) |
| **CZ4, esta corrida** | Haiku 5.5 (medio) | ver abajo | ver abajo | ver abajo | ver abajo |

## La regla, escrita antes de medir

En proporción de las juzgadas, por si un tope deja menos de 30:

- **7 % o menos con contenido falso** (2 de 30): el pensamiento explica la diferencia. Va a Mauro como una opción para AH4, con el costo por llamada y la latencia (p50 y p90, y hasta la primera palabra, porque la explicación sale por stream);
- **20 % o más** (6 de 30): no es el pensamiento. La próxima tanda mira el prompt, primero con el diff y sin IA;
- **en el medio, o con menos de 20 juzgadas:** no concluyente. Se anota y no se gasta más.

Una advertencia que va con la regla y no la cambia: con 30 casos, 2 de 30 tiene un intervalo de 1,8 a 21,3 %; 6 de 30, de 9,5 a 37,3 %. Los dos cortes están a una distancia que el tamaño de muestra no resuelve con comodidad; por eso hay una zona del medio.

## Cómo se midió

Una sola corrida, sin repetir ni subir ningún tope.

- Generación: `scripts/qa/medir-devoluciones-por-nivel.ts --env=staging --solo-claude --stream --por-nivel=10 --max-usd=0.10`, con `MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5` y `MAESTRIA_ESFUERZO_EXPLICAR_ERROR=medio` **solo en el proceso del script** (ningún `.env*`, ninguna variable de Vercel), y `MAESTRIA_MODELO_RESPALDO=ninguno` para que un fallo no se tape con otro modelo. Los mismos 30 casos de CF5: los primeros 10 de cada nivel del banco ficticio del script, mismo prompt que la app hoy (`buildExplainErrorPrompt`), `maxOutputTokens` 4000.
- Juez: `scripts/qa/evaluar-con-claude.ts --tipo=devoluciones --max-usd=0.35`, Opus 5 sin `--effort` (el mismo que CF5).
- Sin Gemini: el script no lee su clave y se niega a correr si `explicar_error` resuelve a Google.
- Sin base: ninguna escritura. `ai_usage_log` de staging antes: **1279 filas**.
- Un caso que se queda sin tokens pensando (`finishReason: length`, como en LS254) cuenta como falla de los chequeos deterministas y se informa aparte, no como devolución.

## Resultado

**N = 30 de 30 juzgadas** (10 por nivel). Ningún tope cortó. Cero fallas de la API, cero cortes por largo (`finishReason` fue `stop` en los 30), cero sin las cuatro secciones, cero con emojis donde no corresponde, cero que feliciten (ver la nota sobre este chequeo más abajo).

| Medición | Modelo (esfuerzo) | N | Contenido falso | Intervalo de 95 % | Explica del todo | Parcial | No explica | Nivel inadecuado |
|---|---|---|---|---|---|---|---|---|
| 30/11 | Gemini 3.1 flash-lite | 87 | 16 (18 %) | 11,6 a 27,8 % | 73 (84 %) | 11 | 3 | 2 |
| 30/11 | Haiku 5.5 (implícito «medio») | 90 | 5 (6 %) | 2,4 a 12,4 % | 58 (64 %) | 26 | 6 | 0 |
| CF5 | Haiku 5.5 (ninguno) | 30 | 10 (33 %) | 19,2 a 51,2 % | 14 (47 %) | 9 | 7 | 0 |
| **CZ4** | **Haiku 5.5 (medio)** | **30** | **0 (0 %)** | **0 a 11,4 %** | **20 (67 %)** | 6 | 4 | 0 |

Por nivel (contenido falso, primario / secundario / superior): CZ4 0 / 0 / 0; CF5 2 / 4 / 4; 30/11 con Haiku 2 / 1 / 2 (sobre 30 por nivel).

- **Contra CF5** (mismos 30 casos, mismo prompt de hoy, mismo juez con el mismo esfuerzo): de 10 de 30 a 0 de 30. Los intervalos no se tocan (0 a 11,4 % contra 19,2 a 51,2 %). La única diferencia entre las dos corridas es el esfuerzo de Claude (`ninguno` contra `medio`). También sube «explica del todo» (47 % a 67 %) y baja «no explica» (7 a 4).
- **Contra el 30/11:** 0 de 30 es compatible con el 6 % de entonces (5 de 90, intervalo 2,4 a 12,4 %: el 0 a 11,4 % lo contiene). «Explica del todo» también es parecido (67 % contra 64 %).
- **El pensamiento estaba prendido:** los tokens de salida fueron 1.682 por llamada en promedio (50.463 en total), contra unos 300 a 500 que ocupa la devolución escrita (largo medio de 1.073 a 1.768 caracteres). La diferencia es lo que el modelo pensó. Con `ninguno`, CF5 gastó USD 0,018 por las 30 (0,0006 por llamada).

### Costo y latencia (para quien decida AH4)

| | Costo por llamada | Latencia total p50 / p90 | Hasta la primera palabra p50 / p90 |
|---|---|---|---|
| CZ4, Haiku con esfuerzo medio | USD 0,00113 (USD 0,0340 las 30) | 7,6 s / 9,4 s | 4,9 s / 6,7 s |
| Referencias (30/11, AH4) | Haiku sin dato de esfuerzo: USD 0,0010; Gemini: USD 0,0009 | Haiku p50 7 s; Gemini p50 2 s | no se midió |

El costo sale de la tabla de precios de `lib/ai-usage.ts` aplicada a los tokens reales (el mismo cálculo del 30/11). La latencia se midió con `streamText`, como la ruta, desde el pedido hasta la última palabra y hasta la primera. Una alumna espera unos cinco segundos antes de leer algo, y unos ocho hasta que termina, contra los dos de Gemini.

### La regla aplicada

La regla, tal cual está escrita arriba: **0 de 30 es 7 % o menos** (el corte es 2 de 30), con las 30 juzgadas. Resultado: **el pensamiento explica la diferencia**. Haiku con el esfuerzo «medio» que tenía el 30/11 es, para Mauro, **una opción para AH4**, con estos costos: unos USD 0,0011 por explicación, 7,6 s de p50 y casi 5 s hasta la primera palabra. Este documento no recomienda cambiar el modelo ni el esfuerzo: esa decisión es de Mauro, y esta medición no cambió nada en la app. No hace falta mirar el prompt de BF5 por esta causa.

### Lo que esta medición no dice

- **N chico.** Con 30 casos, 0 de 30 tiene un techo de 11,4 %: no demuestra el 6 %, demuestra que no es el 33 %. Para afirmar «6 %» haría falta la medición de 90.
- **El juez.** Opus 5 juzga a otro modelo de Claude (posible preferencia propia). Y corrió con el esfuerzo por defecto (`medium`), el mismo que CF5 y distinto del `high` del 30/11: la comparación con CF5 es limpia, la comparación con el 30/11 no del todo.
- **Lo que le queda a Haiku medio:** no es falso, es poco profundo. De las diez devoluciones que el juez no dio por «explica del todo», ninguna tiene contenido falso: lo que falta es una hipótesis de por qué el alumno eligió esa respuesta (ver la lista de abajo, las 10, para leer).
- **Un solo banco ficticio**, 30 de las 90 preguntas del 30/11.
- **El chequeo «felicita» y «nombra lo del alumno» del script** miran solo la primera línea de la sección 1 (el `$` de su expresión regular, con la marca `m`, corta ahí): por eso «no nombra lo del alumno» da 29 de 30 y «felicita» 0 no vale como medición. Pasa igual en CF5 y en el 30/11; no se tocó (fuera de alcance), queda anotado.

### Las 10 devoluciones para leer

Son las que el juez no dio por «explica del todo» (10 de 30; el resto está en el JSON con su veredicto). Los textos completos están en `explicar-error-cz4-2026-12-21.json`, campo `paraLeer`.

| Id | Materia | Explica | Nota del juez |
|---|---|---|---|
| primario-01 | Matemática | parcial | No hipotetiza el error (tabla del 7 mal memorizada) pero sí señala que 54 = 6×9; cuentas correctas. |
| primario-02 | Matemática | parcial | La hipótesis del 70+3 es rebuscada; las cuentas y la verificación 63+37=100 son correctas. |
| primario-06 | Matemática | parcial | No arriesga el error típico, pero muestra que 2/3 > 1/2 y justifica 3/6 correctamente. |
| primario-07 | Matemática | no | Correcta y bien nivelada, pero no plantea la causa probable. |
| primario-08 | Matemática | no | Explicación y regla de la última cifra correctas, pero no hipotetiza por qué el alumno dijo «Verdadero». |
| primario-09 | Matemática | no | Contenido correcto y lenguaje adecuado, pero evita explicar el posible razonamiento del alumno. |
| primario-10 | Matemática | parcial | Conecta el 360 con el cuadrilátero, hecho correcto; falta precisión sobre la causa. |
| secundario-07 | Matemática | no | Cálculo correcto pero renuncia a explicar el origen del 15,6. |
| secundario-09 | Física | parcial | Física impecable, pero solo conjetura vagamente por qué eligió joule. |
| superior-08 | Álgebra | parcial | Hipótesis razonable pero no explora la más probable; matemática correcta. |

## Gasto medido

| Concepto | USD |
|---|---|
| Generación de Haiku (30 llamadas, tope 0,10) | 0,0340 |
| Juez Opus 5 (3 llamadas, una por nivel, tope 0,35) | 0,2317 |
| **Total de Claude** | **0,2657** (tope de la tanda: 0,45) |
| Gemini | 0 (el script no lee su clave y se niega a correr si el uso resuelve a Google) |

`ai_usage_log` de staging: 1279 filas antes y 1279 después. El script no escribe en ninguna base ni pasa por `guardAiCall`.

## Para repetir

```bash
# desde la carpeta del repo, con ANTHROPIC_API_KEY exportada en la shell (nunca en un .env)
MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5 MAESTRIA_ESFUERZO_EXPLICAR_ERROR=medio MAESTRIA_MODELO_RESPALDO=ninguno \
  npx tsx scripts/qa/medir-devoluciones-por-nivel.ts --env=staging --solo-claude --stream --por-nivel=10 --max-usd=0.10 --ciego=<dir> --json=<archivo>
MAESTRIA_MODELO_EVALUAR_CALIDAD=anthropic/claude-opus-5 \
  npx tsx scripts/qa/evaluar-con-claude.ts --tipo=devoluciones --entrada=<dir> --salida=<dir2> --max-usd=0.35
```
