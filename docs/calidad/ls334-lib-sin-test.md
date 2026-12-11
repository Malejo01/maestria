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

## Sin test todavía, por riesgo

**Alto o medio (datos, mails, admin):**

| Archivo | Líneas | Qué es |
|---|---|---|
| `lib/admin/docentes-server.ts` | 168 | Listado y ficha de docentes para `/admin` (emails, planes). Solo lectura; la ruta de admin ya tiene test |
| `lib/admin/portada-server.ts` | 148 | Los números de la portada de `/admin` |
| `lib/embudo-mails-server.ts` | 71 | Mails registrados y lo que hizo cada docente (embudo) |
| `lib/embudo-server.ts` | 74 | Fechas de cada paso del embudo por docente |
| `lib/criterio-de-verificacion-server.ts` | 81 | Datos del criterio de verificación de la docente |
| `lib/origen-server.ts` | 59 | Canal de la primera visita al registrarse (cookie de origen) |
| `lib/diagnostico-estado-server.ts` | 31 | Estado del diagnóstico para la ficha del alumno |
| `lib/area-para-generar-server.ts` | 76 | Área de la materia (guardada o inferida) para generar |
| `lib/navegacion-del-docente-server.ts` | 21 | Modalidad y perfil que nombran el destino de la barra |
| `lib/progreso-del-alumno-server.ts` | 35 | Temas de un alumno con la regla de su docente (lo cubre `lib/respuestas-juntas.test.ts`, de LS320b, todavía en otra rama) |

**Bajo (puros, constantes o de interfaz):**

`lib/construir-respuesta.ts` (86, arma la `Answer` tipada), `lib/question-types.ts` (98), `lib/question-migration.ts` (20, compatibilidad con datos viejos), `lib/fallo-del-proveedor.ts` (75, lo cubre `corregir-tipos-server.test.ts` de paso), `lib/viewer-cliente.ts` (55), `lib/docente-de-quizzes.ts` (13), `lib/banco-copia.ts` (12), `lib/ingreso-email-formato.ts` (22), `lib/consentimiento-hook.ts` (21), `lib/eventos.ts` (8), `lib/nivel-options.ts` (29), `lib/subject-icons.ts` (33), `lib/subject-slug.ts` (30), `lib/curriculum-config.ts` (14), `lib/legal-config.ts` (14), `lib/dev-login-id.ts` (7), `lib/utils.ts` (7).

## Para decidir

- Los de riesgo medio con SQL propio (`embudo-*`, `criterio-de-verificacion-server`, `origen-server`, `admin/*-server`) se prueban igual que `garantia-server`: se mockea `@/lib/db` y se fija el mapeo de filas y el texto de la consulta (filtros por docente). Es la próxima tanda razonable.
- Los de riesgo bajo son constantes o funciones triviales; no vale escribir tests por escribirlos.
