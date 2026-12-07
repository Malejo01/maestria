# Qué ve una docente recién registrada (AU5) · 07/12/2026

**Resultado: coincide con la oferta. No hubo que cambiar ningún texto, plan ni cupo.**
La cuenta de staging que decía «prueba, quedan 10 días · 0 de 10 alumnos» en el recorrido del 06/12 no era una docente nueva: es una cuenta anterior a AA1 que ya había arrancado la prueba.

## Qué plan recibe y quién lo decide

1. **El alta no escribe el plan.** `auth.ts:126` (`signIn`, el mismo para Google y para email/código de AH1) hace `INSERT INTO users (id, email, name, image, created_at, updated_at)`. Ninguna columna de plan.
2. **El valor lo pone la base:** `scripts/026-planes-docente.sql:32`, `plan_nivel SMALLINT NOT NULL DEFAULT 0`; `plan_vence_el` y `prueba_iniciada_el` quedan en NULL.
3. **AA1 apagó la prueba para los que llegan ahora:**
   - `lib/planes.ts:184` `diasDePrueba()` devuelve 0 salvo que exista `MAESTRIA_PRUEBA_DIAS`.
   - `lib/planes.ts:293` `pruebaSinArrancar`: nivel 0 sin ninguna fecha.
   - `lib/planes.ts:284` `terminoElPeriodo`: con 0 días, la prueba que nunca arrancó cuenta como terminada.
   - `lib/planes.ts:301` `estadoDelPlan`: de ahí cae al gratis (`cabeEnElGratis` o `alumnosActuales <= cupoGratis`).
4. **El aviso «Empezar los 30 días» no sale:** `lib/planes-server.ts:170`, `avisoDePruebaPendiente` exige `diasDePrueba() > 0`. `components/docente/aviso-de-prueba.tsx` no se dibuja.
5. La lectura es `leerPlan` (`lib/planes-server.ts:92`, consulta en la línea 71). Con la válvula, sin la 026 el docente es `exento`.

## Verificado en staging (docente ficticia, borrada al terminar)

Creada con `seed-staging-docente-nuevo.ts --env=staging` y recorrida por el ingreso de desarrollo (modalidad «particulares»).

- **Base:** `plan_nivel 0`, `plan_vence_el NULL`, `prueba_iniciada_el NULL`, `plan_tipo particular`.
- **`GET /api/teacher/plan`** (`docs/capturas/au5/api-plan.json`): `estado "gratis"`, `cupo 2`, `cupoGratis 2`, `diasDePrueba 0`, `avisoDePruebaPendiente false`, `topeCuestionarios 10`, `permiteImprimirYMoodle false`, `diasRestantes null`, `venceEl null`.

| Lugar | Qué dice | Captura |
|---|---|---|
| Barra (`contador-del-plan.tsx`) | «0 de 2 alumnos · plan gratis» | `panel.png` |
| Menú del avatar (`distintivo-del-plan.ts`) | «Plan gratis», «Te quedan 10 de 10 cuestionarios este mes», acción «Pasate a un plan» | `menu-avatar.png` |
| Primer panel | Sin aviso de prueba; «Tus primeros pasos · 0 de 5» | `panel.png` |
| Antes del panel | «¿Cómo das clases?» (particulares / curso) | `modalidad.png`, `tras-modalidad.png` |
| `/profes` | «Empezá gratis con 2 alumnos.» | `profes.png` |
| `/precios` | «Gratis con 2 alumnos particulares y 1 curso, para siempre» | `precios.png` |

El muro del tercer alumno ya lo cubre `e2e/aa4-registro.spec.ts` (paso 10): «Tu plan gratis llega hasta 2 alumnos».

## De dónde salía «prueba, quedan 10 días · 0 de 10»

Staging tiene 7 docentes con `plan_nivel 0` y `prueba_iniciada_el` escrito (cuentas del 16 al 23/11, antes de AA1). `stg-docente-qa2-1611` y `stg-docente-onboarding-1611` vencen el 16/12, a 10 días del 06/12. Con la fecha escrita, `lib/planes.ts:274` calcula el vencimiento y el estado es `prueba` (cupo 10). Es el comportamiento previsto de AA1: «quien ya la arrancó la termina como estaba prevista». Otras 5 cuentas de staging con nivel 0 sin fechas están en gratis, como una nueva.

## Diferencia con la oferta y qué se cambió

- Para una docente nueva, ninguna. Plan, barra, menú y avisos dicen gratis con 2 alumnos.
- **Sin cambios de código, de textos ni de tests.** Solo se agregan `docs/capturas/au5/` y este informe.
- Una imprecisión menor, no tocada: el menú dice «este mes» y el muro «cada 30 días» (la ventana es de 30 días corridos, `DIAS_VENTANA_GRATIS`); `/precios` dice «por mes». Alinear a «cada 30 días» es un cambio de textos de una línea si Mauro lo quiere.

## Para Mauro

1. **Producción:** confirmar que `MAESTRIA_PRUEBA_DIAS` no está cargada en Vercel (o vale 0). Si tuviera un valor, las docentes nuevas verían «Empezar los N días» en vez del gratis. No se leyeron variables de Vercel ni de producción.
2. Las docentes de producción que arrancaron la prueba antes de AA1 siguen viendo «prueba, quedan N días» hasta que venza; después pasan al gratis. Si prefieren verlo ya como gratis, sería cambiar su estado: no se hizo.
