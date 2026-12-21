# CX4 · ¿Cuántos alumnos aguanta un día del piloto? (21/12/2026)

Sin cambios en la app: no se tocó ningún tope. Esto es lo que Mauro necesita para decidir (C188). Los números salen de `lib/capacidad-del-piloto.ts` con los costos que leyó `scripts/qa/capacidad-del-piloto.ts` de staging; los topes se importan del código, no se copian.

## Respuesta corta

Con el pozo de invitados en USD 6 (el de producción):

| Escenario | Qué corta primero | A qué hora | Gasto del día (mediana / p90) |
|---|---|---|---|
| A · Un curso de 30, una práctica cada uno | nada | — | USD 0,80 / 1,34 |
| B · Tres cursos de 30 detrás de una IP, 2 prácticas cada uno | **la IP**: 30 de los 90 no entran en la primera hora | al entrar (8:00) | USD 4,81 / 8,04. El pozo de 6 se alcanza solo con el p90, a las 10:59 |
| C · Peor caso: los 90 agotan sus 8 | **la IP**, y detrás el **pozo**: se agota a las 9:15 (mediana) u 8:45 (p90) | 8:00 y 9:15 | USD 19,24 / 32,15 si nadie los frenara |

Un curso de 30 no corta nada. Tres cursos de 30 detrás del wifi del instituto chocan primero con las 60 altas por hora de la IP, no con el dinero. El pozo solo corta si los alumnos practican a fondo (el peor caso) o si los generaciones salen caras (p90).

## Costos medidos

Staging, últimos 30 días, 21/12/2026, filas de `ai_usage_log` con costo (agregados por endpoint y modelo; la consulta no lee `user_id`, nombres, mails ni prompts):

| Endpoint | Modelo | Llamadas | Mediana (USD) | p90 (USD) | Total (USD) |
|---|---|---|---|---|---|
| autodidacta | claude-haiku-5-5 | 33 | 0,005647 | 0,018163 | 0,284084 |
| quiz_generation | claude-haiku-5-5 | 14 | 0,003224 | 0,005953 | 0,048081 |
| quiz_generation | gemini-3.1-flash-lite | 22 | 0,001933 | 0,002442 | 0,037674 |
| verificar_pregunta | claude-sonnet-5-5 | 556 | 0,002616 | 0,003288 | 1,472926 |
| grading | claude-haiku-5-5 | 26 | 0,000315 | 0,000412 | 0,008827 |
| hint | claude-haiku-5-5 | 4 | 0,000500 | 0,000622 | 0,001917 |
| feedback | claude-haiku-5-5 | 2 | 0,001197 | 0,001211 | 0,002393 |
| ayuda | claude-haiku-5-5 | 2 | 0,000388 | 0,000437 | 0,000775 |
| program_extraction | gemini-3.1-flash-lite | 26 | 0,002075 | 0,002720 | 0,052762 |
| program_upload | claude-haiku-5-5 | 20 | 0,000535 | 0,000764 | 0,012502 |

**Costo de una generación** (la práctica del portal, cubo `autodidacta`), con su verificación:
- Generación: 0,005647 (mediana) y 0,018163 (p90).
- El verificador corre por pregunta: 556 llamadas para 69 generaciones (`autodidacta` más `quiz_generation`), es decir **8,06 verificaciones por generación**, a 0,002616 (p90: 0,003288).
- Total por generación: **USD 0,0267 (mediana) y USD 0,0447 (p90)**. El p90 suma los p90 de cada pieza, así que es una cota alta.

**BV7** (dos invitadas, 15 llamadas, USD 0,031575 en `docs/capturas/bv7/medidas.json`, hoy sin seguimiento en el repo): USD 0,0158 por invitada, del mismo orden que la mediana de acá, con menos generaciones por invitada que los escenarios.

Límites de esta medida: staging mezcla pruebas de QA y los usos son pocos (33 llamadas de `autodidacta`). Sirve para el orden de magnitud, no para el centavo. Las llamadas de `grading`, `hint` y `feedback` de un invitado suman al mismo pozo pero cuestan una fracción (menos de USD 0,0013 por llamada) y no se incluyen en los escenarios. Con el piloto real conviene repetir la medida (el script lee producción solo con la confirmación de siempre; no se corrió).

## Los topes, con archivo y línea

| Tope | Valor | Dónde |
|---|---|---|
| Pozo diario de invitados (D1) | 3 por defecto en el código; **6 en producción** (variable de Vercel `AI_GUEST_DAILY_BUDGET_USD`, dato de Mauro, no verificado desde acá) | `lib/ai-usage.ts:75-80`; se aplica en `lib/ai-guard.ts:206-221` |
| Pozo diario de todo el proyecto | 15 por defecto (`AI_DAILY_BUDGET_USD`); los invitados también suman acá | `lib/ai-usage.ts:53-58`; `lib/ai-guard.ts:185-198` |
| Invitado: generaciones por día y por hora (C5, BV5) | 8 por día, 6 por hora (cubo `autodidacta`) | `lib/ai-rate-limit.ts:99` |
| Altas por IP (C6) | 60 por hora, por IP | `lib/tope-de-escrituras.ts:101` (`/api/i/<slug>/entrar`) |

Detalles que importan:
- **Ventana móvil de 24 horas**, no día calendario: el pozo suma lo gastado en las últimas 24 h (`lib/ai-usage.ts:134-141`). Lo gastado hoy a la mañana sigue contando mañana a la mañana.
- **El pozo cuenta todo lo que gasta un invitado** (generación, verificador, corrección, pista), no solo las generaciones.
- **Demora de hasta un minuto**: el gasto se cachea 60 s (`lib/ai-guard.ts:112`), así que el corte llega un poco tarde.
- **La IP**: 60 altas por hora por IP. Un aula entera detrás del wifi del instituto comparte IP. Solo cuenta quien **entra** (crea el invitado); quien ya entró sigue.

## Qué ve el alumno cuando se corta

| Tope | Texto | Dónde |
|---|---|---|
| IP | «Hay muchas entradas desde esta conexión. Probá en unos minutos.» | `lib/textos.ts:3488` (`PORTAL.errores.tope`) |
| Pozo de invitados | «La práctica con IA para invitados llegó al límite de hoy. No hiciste nada mal: ingresá con tu cuenta de Google para seguir, o volvé a probar mañana.» (HTTP 429) | `lib/ai-guard.ts:212-213` |
| Pozo global | «La generación con IA está pausada por hoy porque se alcanzó el presupuesto diario. Volvé mañana…» (HTTP 503) | `lib/ai-guard.ts:192` |
| Por invitado | «Como invitado podés usar la IA 8 veces por día. Iniciá sesión con Google para tener mucho más margen…» | `lib/ai-rate-limit.ts:246` |

## Los tres escenarios

Supuestos: los invitados entran todos en la primera hora; la clase arranca a las 8:00; el uso se reparte parejo en las horas de clase; cada práctica es una generación con sus 8,06 verificaciones. Son supuestos míos, no medidas del piloto; el script los recalcula con otros números.

### A · Un curso de 30, una práctica cada uno (2 horas)
- Altas: 30 de 60. No corta.
- Gasto del día: USD 0,80 (mediana) y 1,34 (p90). El pozo de 6 alcanzaría para 224 invitados (mediana) o 134 (p90) con una práctica cada uno.
- Cada alumno conserva 7 de sus 8 generaciones.
- **No corta nada. El alumno no ve ningún mensaje.**

### B · Tres cursos de 30 en la misma mañana, detrás de una IP (90 invitados, 2 prácticas cada uno, 4 horas)
- Altas: 90 contra 60 por hora. **Corta la IP**: 30 alumnos leen «Hay muchas entradas desde esta conexión. Probá en unos minutos.» y entran en la hora siguiente.
- Gasto del día: USD 4,81 (mediana, no llega a 6) y 8,04 (p90, el pozo se agota a las 10:59).
- Con el pozo de 6, en la mediana nadie ve el mensaje del pozo; con el p90, los que practican después de las 11 leen «llegó al límite de hoy».
- Con el pozo en 3 (el valor del código): corta a las 10:30 (mediana) o 9:30 (p90).

### C · El peor caso: los 90 agotan sus 8 generaciones (4 horas)
- Corta primero la IP (30 afuera en la primera hora), y después el pozo.
- Gasto si nada cortara: USD 19,24 (mediana) y 32,15 (p90): supera el pozo de 6 y también el global de 15.
- **El pozo de 6 se agota a las 9:15 (mediana) u 8:45 (p90).** Alcanza para 28 invitados (mediana) o 16 (p90) que agoten sus 8. Después, todo invitado lee «llegó al límite de hoy».
- Peor todavía: como el pozo mira 24 horas móviles, ese mismo día no queda margen para la clase de la tarde, ni para otro curso.
- Con el pozo en 3 se agota a las 8:37 (mediana) u 8:22 (p90). Con 10, a las 10:05 (mediana) y 9:15 (p90).

Resumen con el pozo de 3 / 6 / 10, a qué hora se agota en el escenario C (mediana): 8:37 / 9:15 / 10:05. En B (mediana): 10:30 / no se agota / no se agota.

## Opciones para Mauro

No hay recomendación de precio. Cada opción con lo que cuesta; las cuentas son con la mediana de USD 0,0267 por generación.

| Opción | Qué cambia | Lo que cuesta |
|---|---|---|
| 1. Dejar todo igual (IP 60, 8 por invitado, pozo 6) | Un curso de 30 no ve cortes. Tres cursos detrás de una IP ven el corte de la IP; los que lleguen después, el del pozo solo si practican a fondo. | Gasto máximo de invitados: USD 6 por día más lo del minuto de demora del caché. |
| 2. Subir las altas por IP (por ejemplo, a 100) | Los tres cursos entran en la primera hora; en el peor caso el pozo corta en su lugar. | El techo por IP lo sigue poniendo el pozo, no la IP. Una IP podría crear 100 invitados por hora: mientras el pozo no se agote, cada uno tiene 8 generaciones (USD 0,21). Es un tope contra abuso (crear invitados es gratis), y sube la superficie de abuso. |
| 3. Subir el pozo de invitados (6 a 10, por ejemplo) | El peor caso aguanta hasta las 10:05 en vez de las 9:15. | Hasta USD 10 por día de invitados (USD 300 en 30 días si se agota todos los días), siempre dentro del global de 15, que compite con docentes y alumnos con cuenta. |
| 4. Bajar el tope por invitado (8 a 4) | El peor caso gasta menos por alumno: 90 invitados × 4 = USD 9,62 (mediana) en vez de 19,24. | Cada alumno pierde la mitad de la práctica del día: peor para el alumno del piloto, que es a quien hay que enganchar. |
| 5. No tocar topes y pedirle a las docentes que escalonen los cursos | Cada curso entra en una hora distinta: nunca más de 60 altas por hora. | Cuesta una instrucción a las docentes; no cuesta dinero. |

Lo que no se sabe y conviene medir con el piloto real: cuántas generaciones hace en un día un alumno de verdad (acá son supuestos de 1, 2 y 8), y si la IP del instituto es una sola o hay varias.

## La salida del script

Corrida única, 21/12/2026 15:04 UTC, `npx tsx scripts/qa/capacidad-del-piloto.ts --env=staging --pozo=6` (12,6 s en total). Entorno confirmado por el marcador de la base: `staging`. Filas de `ai_usage_log` antes y después: **1279 / 1279** (no cambió).

La tabla de costos es la de arriba (salida literal, con menos decimales). Para los escenarios, la primera corrida usaba una razón de verificaciones por generación de 16,85 (dividía las 556 por las 33 llamadas de `autodidacta` solamente). Eso contaba de más: el verificador también corre para las 36 de `quiz_generation`. Se corrigió en `costosDeFilas` (ahora 556 / 69 = 8,06) y los escenarios de este documento se recalcularon con esa función sobre las mismas filas de la corrida, sin volver a leer la base. El script, tal como queda, da estos números.

Escenarios, tal como los devuelve la función (USD y horas decimales):

| Escenario | Costo por generación (med. / p90) | Gasto del día (med. / p90) | Invitados que alcanza el pozo (med. / p90) | Hora de corte del pozo (med. / p90) | Corta primero |
|---|---|---|---|---|---|
| A · 30 × 1 | 0,026727 / 0,044657 | 0,8018 / 1,3397 | 224 / 134 | — / — | ninguno |
| B · 90 × 2 | 0,026727 / 0,044657 | 4,8108 / 8,0383 | 112 / 67 | — / 10,99 (10:59) | ip |
| C · 90 × 8 | 0,026727 / 0,044657 | 19,2432 / 32,1532 | 28 / 16 | 9,25 (9:15) / 8,75 (8:45) | ip |

Cómo reproducirlo: `npx tsx scripts/qa/capacidad-del-piloto.ts --env=staging --pozo=6` (opciones `--dias=30` y `--json`). El script lee `ai_usage_log` en una transacción de solo lectura y no escribe nada.
