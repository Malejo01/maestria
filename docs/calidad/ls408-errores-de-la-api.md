# LS408 · Los mensajes de error de la API que ve la gente

Rama `ls/ls408-errores-de-la-api`. Se revisaron los `error: '…'` con texto literal de `app/api/**/route.ts` (142 rutas, unos 690 literales). Cambiaron **258 textos en 95 rutas**: solo el texto; los códigos de estado y las claves del JSON no se tocaron.

## Criterio

Voseo, sin tecnicismos («Id inválido», «Pedido inválido», «No autorizado», «Falta correr la migración 038») y diciendo qué hacer. Ya estaban bien (no se tocaron): los «Necesitás entrar con tu cuenta», «Solo docentes pueden…» puntuales, los «No pudimos… Probá de nuevo…» y los de campos concretos («Falta el título»).

## Antes / después (genéricos)

| Antes | Después | Veces |
|---|---|---|
| Solo docentes | Esto es solo para docentes. Entrá con tu cuenta de docente. | 49 |
| Pedido inválido | No pudimos entender el pedido. Recargá la pantalla y probá de nuevo. | 25 |
| No autorizado | No tenés permiso para hacer esto. | 22 |
| Materia inválida | No reconocemos esa materia. Elegí otra y probá de nuevo. | 8 |
| Id de aula inválido | No reconocemos ese grupo. Volvé a la lista y elegilo de nuevo. | 8 |
| Grupo inválido | No reconocemos ese grupo. Elegí otro y probá de nuevo. | 5 |
| Pedido inválido. | No pudimos entender el pedido. Recargá la pantalla y probá de nuevo. | 3 |
| Invitación inválida | No reconocemos esa invitación. Pedí un link nuevo. | 3 |
| Respuesta inválida | No pudimos entender esa respuesta. Revisala y probá de nuevo. | 3 |
| Id de cuestionario inválido | No reconocemos esa tarea. Volvé a la lista y elegila de nuevo. | 3 |
| Pregunta inválida | No reconocemos esa pregunta. Recargá la pantalla y probá de nuevo. | 2 |
| Tarea inválida | No reconocemos esa tarea. Elegí otra y probá de nuevo. | 2 |
| Asignación inválida | No reconocemos esa tarea del grupo. Elegí otra y probá de nuevo. | 2 |
| El pedido no es válido. | No pudimos entender el pedido. Recargá la pantalla y probá de nuevo. | 2 |
| Sólo docentes | Esto es solo para docentes. Entrá con tu cuenta de docente. | 2 |
| Faltan los ids | No pudimos entender el pedido. Recargá la pantalla y probá de nuevo. | 1 |
| Firma inválida | No pudimos confirmar el pedido. Recargá la pantalla y probá de nuevo. | 1 |
| Lista inválida | No pudimos entender eso. Revisá lo que cargaste y probá de nuevo. | 1 |
| Cambios inválidos. | No pudimos entender eso. Revisá lo que cargaste y probá de nuevo. | 1 |
| Pregunta inválida. | No reconocemos esa pregunta. Recargá la pantalla y probá de nuevo. | 1 |
| La materia no pertenece a este docente | Esa materia no es tuya. | 1 |
| Cuestionario inválido | No reconocemos esa tarea. Elegí otra y probá de nuevo. | 1 |
| El cuestionario no pertenece a este docente | Esa tarea no es tuya. | 1 |
| El aula de origen no pertenece a este docente | Ese grupo de origen no es tuyo. | 1 |
| El alumno no pertenece a esta aula | Ese alumno no está en este grupo. | 1 |
| Valoración inválida | No pudimos entender esa valoración. Probá de nuevo. | 1 |
| Corrección inválida | No pudimos entender esa corrección. Revisala y probá de nuevo. | 1 |
| Id inválido | No reconocemos lo que elegiste. Recargá la pantalla y probá de nuevo. | 1 |
| Link inválido | Ese link no es válido. Pedí uno nuevo. | 1 |
| Área inválida | No reconocemos esa área. Elegí otra y probá de nuevo. | 1 |
| Carácter inválido | No pudimos entender eso. Revisá lo que cargaste y probá de nuevo. | 1 |
| La materia no pertenece al docente autenticado | Esa materia no es tuya. | 1 |
| Valoración inválida: el pulgar abajo necesita un motivo | Si tocás el pulgar hacia abajo, contanos el motivo. | 1 |
| Índice inválido | No pudimos entender eso. Revisá lo que cargaste y probá de nuevo. | 1 |
| Campos inválidos | No pudimos entender eso. Revisá lo que cargaste y probá de nuevo. | 1 |

## «No se pudo…» → «No pudimos… Probá de nuevo en un momento.» (95 textos distintos)

Pasivo sin salida a voz de la app y sin decir qué hacer. Ejemplos: «No se pudo guardar el cambio» → «No pudimos guardar el cambio. Probá de nuevo en un momento.»; «No se pudieron leer los grupos» → «No pudimos leer los grupos. Probá de nuevo en un momento.»

## Quedó como estaba, a propósito

- `app/api/cron/**` (lo llama el programador): «No autorizado» y similares.
- `app/api/admin/**` y `diagnostic-report`: son para el equipo; su 404 «No encontrado» imita una ruta que no existe (lo exigen sus tests), y «Falta correr la migración N» le sirve a quien administra.
- Códigos de máquina (`sesion_vencida`, `no_disponible`, `ya_integra`, `limite`, `invalida`, `email_invalido`, `no_se_pudo_enviar`): los comparan los clientes.
- `lib/decidir-proxy.ts` («No encontrado» del proxy).
- Textos con plantilla (`${…}`) y los de frases ya largas y claras («Poné un nombre al aula…»).

## Qué no se hizo

Mover los textos a `lib/textos.ts`: son ~290 cambios en 107 archivos que no comparten módulo; los textos quedaron literales en las rutas, con la guardia como red. Si querés centralizarlos, los genéricos de arriba (permiso, pedido, no encontrado, solo docentes) son los primeros candidatos.
Los mensajes que arman los componentes del navegador no se revisaron (esto es solo la API).

## Tests

- `tests/errores-de-la-api.test.ts`: ninguna ruta (fuera de las exentas) devuelve un `error:` con tecnicismo, palabra en inglés, «No autorizado» pelado o «No se pudo…».
- Se actualizaron dos aserciones de rutas: `assignments/route.sin-aprobar.test.ts` y `members/[memberId]/route.test.ts`.
- `app/api` completo + `sesion-vencida-solo-del-proxy` + `admin-seguridad` + la guardia nueva: verdes (150 archivos). `tsc` y eslint sin hallazgos. Suite completa no corrida.

## Para Mauro

Los textos nuevos genéricos: «No tenés permiso para hacer esto.», «Esto es solo para docentes. Entrá con tu cuenta de docente.», «No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.», «No encontramos lo que buscás. Volvé atrás y probá de nuevo.», «Esta función todavía no está disponible. Probá de nuevo más tarde.» y los «No reconocemos esa materia/grupo/tarea/pregunta…». La lista completa está en la tabla de arriba.

## LS417 · Los genéricos, centralizados

Rama `ls/ls417-errores-centralizados`. `lib/textos.ts` tiene un bloque `ERRORES_API` con los 39 textos de `error:` que se repetían 3 veces o más en las rutas (el que más: «Esto es solo para docentes…», 51 veces; «Necesitás entrar con tu cuenta», 38; «No pudimos entender el pedido…», 31; «No tenés permiso…», 22; «No pudimos guardar el cambio…», 16). **339 literales en 100 rutas** pasaron a `error: ERRORES_API.<nombre>`; el texto y el estado no cambian.

- Quedaron literales los que se repiten menos de 3 veces y las rutas exentas (`cron/`, `admin/`, `diagnostic-report`).
- Guardia (`tests/errores-de-la-api.test.ts`): un literal idéntico a una constante de `ERRORES_API` en una ruta falla; las constantes no se repiten entre sí ni tienen tecnicismos.
- Verde: `app/api` completo, la guardia y `sesion-vencida-solo-del-proxy` (149 archivos); `tsc` y eslint sin hallazgos.

## LS430 · Vocabulario y «solo docentes»

Rama `ls/ls430-vocabulario-de-la-api`. 49 textos de error de las rutas y 4 constantes de `ERRORES_API` pasaron al vocabulario de la interfaz.

| Antes | Después |
|---|---|
| «aula» / «aulas» | «grupo» / «grupos» («Poné un nombre al grupo…», «No pudimos obtener tus grupos…», «Entrá al grupo con tu código para resolver la tarea.», «El grupo de origen y el de destino son el mismo»…) |
| «cuestionario» (tareas guardadas y mandadas) | «tarea» («Tarea no encontrada», «Esa tarea no es válida.», «Esta tarea es para otro alumno.», «No encontramos esa tarea en tus grupos.», «Falta aprobar la tarea antes de mandarla»…) |
| «programa» (la materia del docente) | «materia» («No pudimos crear la materia…», «Solo docentes pueden editar materias», «Ese reparto no corresponde a la materia») |

Claves de `ERRORES_API` que cambian de nombre: `cuestionarioNoEncontrado` → `tareaNoEncontrada`, `cuestionarioNoValido` → `tareaNoValida`, `preguntaDeOtroCuestionario` → `preguntaDeOtraTarea`, `entraAlAulaParaResolver` → `entraAlGrupoParaResolver`; `aulaNoEncontrada` y `programaNoEncontrado` se fueron (las rutas usan `grupoNoEncontrado` y `materiaNoEncontrada`, que ya existían).

**Excepciones, con motivo** (la guardia las conoce): `generate-quiz` (lo que se genera se llama «cuestionario», como el botón «Crear cuestionario»), `teacher/diagnosticos/` (el diagnóstico arma «cuestionarios» y la pantalla los llama así; ahí sí pasó «programa» → «materia»), `teacher/programs/extract` («programa» es el documento que se sube) y `autodidacta/` («programa compartido»). `admin/` y `cron/` no se tocaron.

**«Solo para docentes…»:** `getTeacherViewer` devuelve `null` tanto sin sesión como con sesión de alumno, y ninguna ruta mira por separado: distinguir exigiría leer la sesión de nuevo, **no se hizo** (anotado). Pero el **proxy sí sabe el rol** (`ALUMNO` en la sesión) y es el que corta a un alumno en `/api/teacher/*` con un 403 («Acceso denegado: Los alumnos no tienen permitido el acceso a endpoints de docente.», técnico y sin salida). Ahora responde `ERRORES_API.soloDocentesConSesionDeAlumno`: «Esta parte es para docentes. Volvé a tu inicio.» El genérico `soloDocentes` («Entrá con tu cuenta de docente.») queda para las rutas, donde ya hay un docente en juego o no hay sesión.

**«No se pudo exportar» → «No pudimos exportar»** (`PAGINA_DEL_GRUPO…noSePudoExportar` y el toast de `use-panel-docente.ts`).

Guardia (`tests/errores-de-la-api.test.ts`): ningún texto de error (ruta o constante) con «aula», «cuestionario» o «programa» fuera de las excepciones; y el texto del proxy. Se actualizaron tres aserciones (`mandar-tarea-al-grupo.test.tsx`, `diagnosticos/[id]/cuestionarios/route.test.ts`, `members/[memberId]/route.test.ts`).

Verde: `app/api`, `lib`, las guardias, `components/docente/grupo` y `use-panel-docente` (616 archivos, 6928 tests, con 4 rojos corregidos después; la corrida final de lo tocado: 42 archivos, 375 verdes). `tsc` y eslint sin hallazgos.
