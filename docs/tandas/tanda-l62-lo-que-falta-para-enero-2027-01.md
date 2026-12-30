# Tanda L62 · Lo que falta para enero (sale del relevamiento del roadmap, 30/12)

La armó el lead con el relevamiento de prog-l40c (trabajo-continuo §3.3). Va sobre `loop10/pre`, después de L60 y L61.

Reglas:
- Cada ítem lleva test, primero en rojo y después en verde, en `*.l62x.test.ts(x)`.
- Sin IA real.
- Sin migración, salvo que se avise antes (la próxima libre es la 094).
- Los textos de cara al público van «Borrador L62».

| Ítem | Qué | Dónde | Criterio de aceptación | Tamaño |
|---|---|---|---|---|
| L62-1 | El link del curso vence en plenas mesas | `lib/cursos-institucion.ts:8` | Un link armado a principios de enero vence a principios de febrero. Ahora vence en la más tardía de dos fechas: +30 días o el último día del piloto (`MAESTRIA_PILOTO_GRATIS_HASTA`). Sin la variable, +30 como hoy. **Tomada por el lead, se revierte con un commit.** | chico |
| L62-2 | «Tu pago está en revisión» con un cupón en efectivo sin pagar | `app/(publica)/precios/gracias`, `lib/pagos-server.ts` (para-equipo-a §31, L52 C628c) | Con un cupón en efectivo todavía sin pagar (`status_detail` pendiente de pago), la pantalla dice que falta pagar el cupón, no que está en revisión. Un pendiente de más de 5 días no dice «No hace falta que hagas nada»: dice el texto de K15. Desde el 11/1 hay pagos reales. | chico |
| L62-3 | O3: después de ampliar el plan, «mandar al grupo» da «ya se mandó a algunos» | `app/api/teacher/classrooms/[id]/assignments/route.ts:217` | El mensaje ofrece la salida: «Mandala a los que faltan» (suma a los que faltan, sin duplicar). | chico |
| L62-4 | El resumen de los lunes (N4, N5, N10) | `scripts/qa/resumen-del-lunes.ts` (nuevo, con `scripts/lib/db-target.ts`, solo lectura, staging por defecto) | Por semana: el embudo por público (con las funciones de L60-4), los pagos aprobados por plan y por día, y registros por `utm_content`. El gasto de Meta entra por un argumento (`--gasto a1=…`), porque la base no lo tiene. La salida va a la consola y no trae nombres ni emails. Contra producción lo corre Claude, solo leyendo, con el OK de Mauro. | mediano |
| L62-5 | El informe del instituto para directivos | `app/admin/instituciones/[id]/informe`, `lib/informe-del-instituto-server.ts` | Suma las docentes, los cursos abiertos y cerrados, y las tareas mandadas, solo con conteos. Se prueba la versión impresa (que la hoja entre en A4), con un test de la vista de impresión. Para el 28/2. | mediano |

**Esperan algo:**
- **Cuando EQE5 llegue a `main`** (para-equipo-a §29 y §30): `canjesAnteriores` mira `canjeado_antes`, `yaPago` usa `beneficiosDeAntes`, las materias usadas cuentan en el tope de 5, y la notación de programación en el banco.
- **Con migración, después:** el rótulo «¿Para quién es?» en las invitaciones de docente (L46).
- **Prioridad baja:** la dirección mal escrita que manda a `/sign-in` en lugar de la 404 (L45) y la carrera de K1.
