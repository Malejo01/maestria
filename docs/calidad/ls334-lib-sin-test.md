# LS334 · Los archivos de `lib/` sin ningún test

Método: de los 414 `lib/**/*.ts(x)` que no son tests, se buscó los que ningún `*.test.ts(x)` del repo (lib, app, components, tests, scripts) importa, ni por `@/lib/...` ni por ruta relativa. Dio **35**. La búsqueda es por nombre de importación, no por cobertura de líneas: un archivo que un test ejercita sin importarlo (por ejemplo, vía otra función que lo llama) aparece igual en la lista.

## Con test nuevo en LS334 (los de más riesgo)

Los tests describen el comportamiento actual; no se cambió ningún código. **Ninguno destapó un bug.**

| Archivo | Por qué es de riesgo | Test nuevo | Tests |
|---|---|---|---|
| `lib/pagador-del-pedido.ts` | Plata y permisos: quién paga cada plan (docente, o alumno con cuenta dueño de la materia) | `lib/pagador-del-pedido.test.ts` | 6 |
| `lib/garantia-server.ts` | Plata: a quién se le puede devolver (pagos aprobados de 14 días sin práctica) | `lib/garantia-server.test.ts` | 5 |
| `lib/intento-idempotente-server.ts` | Evita duplicar intentos; la búsqueda es por id del cliente Y por alumno | `lib/intento-idempotente-server.test.ts` | 7 |
| `lib/mandar-a-alumno-server.ts` | Permisos y plan: solo grupos abiertos del docente; el plan Aula no manda tareas individuales | `lib/mandar-a-alumno-server.test.ts` | 6 |
| `lib/topes-por-plan-server.ts` | Cupos: sin la variable no consulta nada | `lib/topes-por-plan-server.test.ts` | 4 |
| `lib/puede-exportar.ts` | Plan: el plan gratis no exporta a Moodle; si no se puede saber, se deja exportar | `lib/puede-exportar.test.ts` | 5 |
| `lib/corregir-tipos-server.ts` | IA sobre las preguntas de la docente: regla antes que modelo, verificación y corte si la IA está caída | `lib/corregir-tipos-server.test.ts` | 8 |
| `lib/rol-elegido.ts` | Permisos: un valor guardado a mano no inventa un rol | `lib/rol-elegido.test.ts` | 5 |

46 tests en total, todos verdes.

## LS334b · Los 9 de riesgo medio, ahora con test

Mismo método (se mockea `@/lib/db`; se fija el comportamiento actual, sin tocar código). **Ninguno destapó un bug.** 59 tests, todos verdes.

| Archivo | Test | Tests | Qué fija |
|---|---|---|---|
| `lib/admin/docentes-server.ts` | `lib/admin/docentes-server.test.ts` | 6 | Solo docentes con cuenta (no invitados); el listado no selecciona columnas de alumnos; mapeo y fechas ISO; sin filas; ficha por el id pedido (otro id: null y sin más consultas) |
| `lib/admin/portada-server.ts` | `lib/admin/portada-server.test.ts` | 7 | «Hoy» en horario de Argentina; los alumnos de ejemplo no cuentan; si una consulta falla ese número es null y los demás siguen |
| `lib/embudo-server.ts` | `lib/embudo-server.test.ts` | 6 | Sin invitados ni ejemplos; los admins (ADMIN_EMAILS, sin importar mayúsculas) no cuentan; un paso del medio que falta no se saltea |
| `lib/embudo-mails-server.ts` | `lib/embudo-mails-server.test.ts` | 4 | Sin la tabla (42P01): null; otro error se propaga; admins fuera; acciones pedidas solo de los docentes con mails y desde el primer mail |
| `lib/criterio-de-verificacion-server.ts` | `lib/criterio-de-verificacion-server.test.ts` | 7 | «Pagando» exige nivel 1+ Y plan vigente; admins fuera; con `docenteId` todo va acotado a ese docente |
| `lib/origen-server.ts` | `lib/origen-server.test.ts` | 12 | Las cookies se leen sin lanzar; el canal se guarda solo si no había (no pisa); si la base falla no lanza; los admins fuera de las personas con origen |
| `lib/diagnostico-estado-server.ts` | `lib/diagnostico-estado-server.test.ts` | 5 | Sin la 027: no disponible; alumno ajeno: null; los temas difíciles solo si son de esa materia |
| `lib/navegacion-del-docente-server.ts` | `lib/navegacion-del-docente-server.test.ts` | 5 | Sin docente no lee modalidad; si algo falla, sin datos |
| `lib/area-para-generar-server.ts` | `lib/area-para-generar-server.test.ts` | 7 | El área explícita válida manda; una inválida se ignora; el programa se lee por su id; una falla de base cae a la inferida |

Observaciones (no son bugs): las dos lecturas de `criterio-de-verificacion-server` y `embudo-server` excluyen admins y ejemplos con reglas casi idénticas pero escritas por separado (cada una en su SQL); si algún día cambia el criterio de «ejemplo» hay que cambiarlo en las dos y en `docentes-server`.

**Quedan sin test** solo los de riesgo bajo, de abajo.

**Bajo (puros, constantes o de interfaz):**

`lib/construir-respuesta.ts` (86, arma la `Answer` tipada), `lib/question-types.ts` (98), `lib/question-migration.ts` (20, compatibilidad con datos viejos), `lib/fallo-del-proveedor.ts` (75, lo cubre `corregir-tipos-server.test.ts` de paso), `lib/viewer-cliente.ts` (55), `lib/docente-de-quizzes.ts` (13), `lib/banco-copia.ts` (12), `lib/ingreso-email-formato.ts` (22), `lib/consentimiento-hook.ts` (21), `lib/eventos.ts` (8), `lib/nivel-options.ts` (29), `lib/subject-icons.ts` (33), `lib/subject-slug.ts` (30), `lib/curriculum-config.ts` (14), `lib/legal-config.ts` (14), `lib/dev-login-id.ts` (7), `lib/utils.ts` (7).

## Para decidir

- Los de riesgo bajo son constantes o funciones triviales; no vale escribir tests por escribirlos.
