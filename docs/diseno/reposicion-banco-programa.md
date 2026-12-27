# Reposición del banco del programa (L12.4)

**Estado:** diseño y parte pura (`lib/programas-compartidos-banco-reposicion.ts`, con tests). Nada la llama: no hay ruta, cron ni botón. Prenderlo es decisión de Mauro.

## El problema

Las alumnas que practican desde el banco van gastando preguntas (`banco_programa_servidas`). Cuando a un tema no le quedan suficientes preguntas nuevas para una alumna, su práctica deja de salir del banco y se genera entera (C264), que es lo que el banco quería evitar.

Ya existe una reposición **reactiva**: esa práctica generada suma al banco lo verificado, con origen `reposicion` (`reponerAlBanco`), siempre que el pedido no traiga texto propio. Lo de acá es la reposición **anticipada**: reponer antes de que la mayoría se quede sin preguntas. Conviene mirar cuánto crece el banco solo con la reactiva antes de prender esta.

## Qué dispara

Por tema, sobre las alumnas que lo practicaron en la ventana:

1. Una alumna está sin preguntas nuevas si le quedan **menos de K** activas sin servir.
2. El tema se repone si la proporción de alumnas en esa situación **llega** a la configurada.
3. No se repone si: no hay alumnas, el tema no tiene ninguna activa (armarlo es del lote del admin), ya llegó al máximo de activas, o se intentó hace menos que el enfriamiento.

| Regla | Valor por defecto |
|---|---|
| K | 5 |
| Proporción | 0,6 |
| Preguntas por tema y reposición | 10 |
| Máximo de activas por tema | 60 |
| Enfriamiento por tema | 24 h |
| Ventana de alumnas activas (la aplica quien arme los datos) | 14 días |

Orden: primero el tema con más alumnas sin preguntas nuevas; a igualdad, mayor proporción y menos activas. Si un tope no alcanza, los que quedan afuera salen en `afuera` con el motivo del tope. Cada tema queda en `decisiones` con su motivo.

Límites de la cuenta:

- No mira los tipos. `elegirDelBanco` solo sirve los de la mezcla de la materia, así que lo que queda puede ser menos de lo que dice la cuenta.
- Las invitadas que recién entran no tienen nada servido y pesan en el total como alumnas con preguntas. Una tanda de invitadas nuevas puede frenar la reposición.
- Con una sola alumna activa, esa alumna es la mayoría.

## La llave

`reposicionActiva(env)` da `true` solo con `MAESTRIA_BANCO_REPOSICION=1` y todos los topes escritos bien. Un tope mal escrito (`0,5`, `abc`, `0`, vacío) la apaga. Quien la ejecute tiene que exigir además `MAESTRIA_BANCO_DEL_PROGRAMA=1` y la 080.

| Variable | Por defecto |
|---|---|
| `MAESTRIA_BANCO_REPOSICION` | apagada |
| `MAESTRIA_BANCO_REPOSICION_TOPE_USD_DIA` | 0,50 (se escribe `0.50`) |
| `MAESTRIA_BANCO_REPOSICION_TOPE_USD_CORRIDA` | 0,25 |
| `MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_DIA` | 60 |
| `MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_CORRIDA` | 30 |

Los topes son de toda la app, no por programa.

## Cuánto puede gastar

Pedir 10 preguntas se estima como 2 generaciones con sus verificaciones (`estimarCostoDelBanco`, p90). Con el p90 de CX4 (USD 0,0447, medido en staging) son unos **USD 0,09 por tema**. Los costos reales entran por parámetro, así que el número cambia con el modelo.

Con los valores por defecto:

- Por corrida: 2 temas, unos USD 0,18 (manda el tope de USD 0,25).
- Por día, con muchas corridas: 5 temas, unos USD 0,45 (manda el tope de USD 0,50).
- Con un cron diario: una corrida, unos USD 0,18.

**Peor caso por día: USD 0,50 más el exceso de la llamada que cruza el tope** (una generación y las verificaciones en vuelo, del orden de USD 0,05): unos **USD 0,55**, cerca de USD 16,5 por mes. Vale solo si el ejecutor cumple las tres condiciones de abajo; la función pura decide sobre estimados y no corta nada.

1. Le pasa como `gastadoHoyUsd` y `preguntasHoy` lo de las últimas 24 h.
2. Corta cada generación con lo que queda del tope (`maxUsd`, como `armarLote`).
3. No corre dos veces a la vez.

El gasto entra en el pozo global de IA (`AI_DAILY_BUDGET_USD`), no en el de invitados.

## Dónde correría

**Recomendado: un cron diario**, de madrugada. Junta los datos, llama a `decidirReposicion`, genera y suma con origen `reposicion`.

Al servir (dentro de `/api/generate-quiz`) se descarta: agrega latencia y gasto en el camino de la alumna, dispara muchas veces a la vez y para ese caso ya está la reposición reactiva.

## Qué ve el admin

En `/admin/programas/[clave]`, «Banco de preguntas»: por tema, cuántas alumnas quedaron sin preguntas nuevas sobre cuántas activas, el motivo de la decisión (`reponer`, `alcanza`, `enfriamiento`, `tope-usd-dia`, etcétera) y lo que quedó afuera por tope. Los textos se escriben en `lib/textos.ts` cuando se haga la pantalla. Puede salir antes de prender nada: es solo lectura y muestra qué haría.

## Qué falta para prenderlo

1. **Migración (la 085, sin escribir).** Un registro de reposiciones: programa, tema, preguntas pedidas, USD estimado y gastado, estado y fecha. Sin él no hay enfriamiento ni tope del día confiables:
   - `banco_programa_lotes` es por unidad, no por tema.
   - `creada_el` con origen `reposicion` mezcla la reactiva, y un intento que no dejó ninguna pregunta no deja rastro (se reintentaría en cada corrida).
   - `ai_usage_log` usa `banco_programa` tanto para los lotes del admin como para esto.
2. **El ejecutor.** `armarLote` no sirve como está: pide `15 - activas`, y un tema que hay que reponer suele tener 15 o más. Se reusan `generarTemaConIA` y `sumarAlBanco` (con `reposicion`), tomando los temas del temario del programa.
3. **A nombre de quién se anota el gasto** en `ai_usage_log`: un cron no tiene usuario.
4. **La consulta de los datos:** activas por tema, servidas activas por alumna y alumnas con algo servido del tema en la ventana.
5. **El cron** en `vercel.json`, con `CRON_SECRET`.
6. La vista del admin.

## Qué decide Mauro

- K (propuesta: 5).
- La proporción (propuesta: 0,6).
- Los topes por día y por corrida, en USD y en preguntas.
- El máximo de activas por tema y el enfriamiento.
- Si las preguntas repuestas pueden servirse sin que nadie las mire (como las de un lote, pasan por el verificador).
- Si se prende.
