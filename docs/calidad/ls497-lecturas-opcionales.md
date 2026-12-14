# LS497 · Una lectura opcional no tumba la pantalla

Se revisaron todos los `page.tsx` y `layout.tsx` de `app/` (menos `admin`, fuera de alcance) y el único componente de servidor asíncrono (`no-encontrada-por-rol`). Criterio: si la lectura falla, ¿la pantalla tiene sentido sin eso? ¿Falla abierta o cerrada?

| Pantalla | Lectura | ¿Opcional? | Qué se hizo |
|---|---|---|---|
| `(app)/layout` | `leerModalidad` | Sí | Ya estaba: la función atrapa y devuelve `null` (barra de siempre) |
| `(publica)/layout` | `leerModalidad` | Sí | Ya estaba (la misma función) |
| `(app)/teacher` | `planDelPanel` | Sí | Ya tenía `try/catch` con `captureRouteFailure`: el panel pide el plan desde el navegador |
| `(app)/aulas`, `practicar`, `history` | tiene materias, contexto del alumno, traspaso | Sí | Ya tenían `try/catch` |
| `(app)/teacher/alumnos/[userId]` y `invitacion/[id]` | `modalidadEInicioDelDocente` | Sí | Ya estaba: atrapa y devuelve `null` |
| `(app)/teacher/grupos/[id]` | `etiquetaDeMateriaDe` | Sí | Ya tenía `.catch` |
| `(app)/teacher/correcciones` | `cortasParaRevisar` | Sí | Ya tenía `try/catch` |
| `(app)/cuenta/avisos` | preferencias y verificación de mail | Sí | Ya tenía `try/catch` |
| `(publica)/precios` | `planDelDocente` y `pixelParaVisitante` | Sí | Ya atrapan (la primera con su `try/catch`; el pixel nunca lanza) |
| `(publica)/precios/gracias` | `leerPago` | Sí | Ya tenía `.catch(() => null)` |
| `(entrada)/page` | testimonios | Sí | Ya tenía `try/catch` |
| `(entrada)/sign-in` | `pixelParaVisitante` | Sí | Ya estaba (nunca lanza) |
| **`(app)/cuenta`** | `miInstitucion` (el renglón «Coordinación») | **Sí** | **`.catch` → `null` + `captureRouteFailure`.** Sin el renglón, la cuenta se ve entera. Falla cerrada: nunca aparece de más |
| **`(publica)/precios/pagar`** | `codigoSugerido` (código de referido que se escribe solo en el campo) | **Sí** | **`catch` → `null` + `captureRouteFailure`.** El resumen se ve con el campo vacío y se puede pagar. No toca el precio ni el descuento: el código se valida aparte al aplicarlo |
| **`(publica)/ayuda/[slug]`** | `leerGuias` («Otras guías» al pie) | **Sí** | **`.catch` → `[]` + `captureRouteFailure`.** Defensivo: hoy `leerGuia` ya atrapa sus errores, así que casi no puede pasar |
| `(app)/teacher/institucion` | `invitacionesPendientes`, `docentesDeLaInstitucion` | **No** | Se dejan. Son secciones de lo que la pantalla existe para mostrar: una lista vacía por un fallo diría «no hay docentes» y sería falso. Cae en `error.tsx` |
| `(app)/teacher/correcciones` | `ensayosParaCorregir` | No | Es el contenido principal |
| `(app)/reportes/[id]`, `teacher/grupos/[id]` (`cargarGrupo`), `teacher/alumnos` (ficha), `aula/[codigo]`, `informe/[token]`, `novedades`, `ayuda` | la lectura de la pantalla | No | Principal: se queda como está |
| `getViewer` / `getTeacherViewer` / `getSession` y los planes que deciden qué se puede hacer | sesión, rol, plan | No | Permisos: no se vuelven permisivos. Si fallan, la pantalla cae |

## Tests

Render del Server Component con la lectura mockeada rechazando:
- `app/(app)/cuenta/page.test.tsx` (+2): falla `miInstitucion` → «Mi cuenta» entera, sin el renglón de coordinación, 1 aviso; y con la institución leída el renglón sigue.
- `app/(publica)/precios/pagar/page.test.tsx` (nuevo, 3): código sugerido leído; el código falla → resumen con campo vacío y 1 aviso; la sesión de docente que falla sigue tumbando la página.
- `app/(publica)/ayuda/[slug]/page.test.tsx` (nuevo, 2): el listado falla → la guía se ve y 1 aviso; la guía misma que falla sigue tumbando la página.

Rojo contra el código anterior: los tres casos «se ve igual» fallan; con el cambio, verdes.
