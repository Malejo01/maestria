# LS340 · Los textos nuevos o cambiados de `lib/textos.ts` (main → loop4)

Comparación de `lib/textos.ts` en `origin/main` contra `origin/loop4/integracion`, evaluando los dos módulos y comparando cada texto por su ruta (`SECCIÓN.clave`). Para que Mauro apruebe o corrija la redacción. Solo el documento: no se tocó ningún texto.

- **Nuevos:** 749 textos. **Cambiados:** 45. **Quitados:** 123 (no se listan uno por uno; ver el final).
- Marcas: **SR** = solo para lectores de pantalla (etiquetas accesibles, anuncios; por el nombre de la clave, revisar los dudosos). **MAIL** = va en un mail. **WA** = es un mensaje que se manda por WhatsApp. **ƒ** = texto con datos (función): se muestran sus trozos fijos. **adm** = sección de pantallas de admin (no las ve la docente ni el alumno).
- «Ítem» es el commit que primero metió el texto (`git log -S` sobre `lib/textos.ts`, de `main..loop4`); «—» es que no se pudo ubicar (texto armado por trozos o función).

## Resumen por pantalla o sección

| Sección | Nuevos | Cambiados | Se ve en | Tipo |
|---|---|---|---|---|
| `PROGRAMAS_ADMIN` | 110 | 0 | app/admin/programas/[clave]/page.tsx, app/admin/programas/page.tsx (+6) | adm |
| `AUTODIDACTA` | 70 | 2 | app/(app)/autodidacta/[id]/page.tsx, app/(app)/autodidacta/page.tsx (+16) |  |
| `INSTITUCION` | 42 | 3 | app/(app)/cuenta/page.tsx, app/(app)/teacher/institucion/page.tsx (+10) |  |
| `TRABAJO_PRACTICO` | 42 | 0 | app/api/autodidacta/[id]/trabajo-practico/route.ts, components/autodidacta/practicar-a-medida.tsx (+1) |  |
| `PREPARAR` | 33 | 0 | app/(publica)/preparar/empezar-con-el-programa.tsx, app/(publica)/preparar/entrar-con-google.tsx (+4) |  |
| `OPINIONES_ADMIN` | 30 | 0 | app/admin/opiniones/page.tsx | adm |
| `ALUMNOS_DEL_PROGRAMA` | 29 | 0 | app/admin/programas/[clave]/alumnos/page.tsx, components/admin/alumnos-del-programa.tsx | adm |
| `CORTAS_REVISADAS` | 29 | 0 | components/docente/cortas-para-revisar.tsx |  |
| `TITULOS` | 28 | 0 | app/(app)/aulas/page.tsx, app/(app)/autodidacta/layout.tsx (+28) |  |
| `BANCO` | 23 | 1 | app/(app)/teacher/banco/page.tsx, components/docente/banco-con-armado.tsx (+3) |  |
| `AUTODIDACTA_PROGRESO` | 19 | 0 | components/autodidacta/mensaje-de-progreso.tsx, components/autodidacta/progreso-por-unidad.tsx |  |
| `COMPARTIR_PROGRESO` | 17 | 0 | components/autodidacta/compartir-con-profe.tsx |  |
| `FICHA_ALUMNO` | 15 | 2 | components/docente/errores-del-alumno.tsx, components/docente/ficha-alumno.tsx (+3) |  |
| `MENSAJE_DE_PROGRESO` | 17 | 0 | app/(app)/autodidacta/[id]/page.tsx, components/autodidacta/mensaje-de-progreso.tsx |  |
| `ENCUESTA` | 16 | 0 | components/autodidacta/encuesta.tsx |  |
| `MI_PROGRESO` | 14 | 2 | app/(app)/history/historial-cliente.tsx, components/alumno/progreso/detalle-del-intento.tsx (+7) |  |
| `AREA_DE_LA_MATERIA` | 8 | 6 | components/docente/area-de-la-materia.tsx, components/docente/mis-materias.tsx (+1) |  |
| `INICIO_DOCENTE` | 14 | 0 | components/docente/inicio-del-docente.tsx, lib/inicio-docente.ts |  |
| `EMBUDO_FILTRO` | 13 | 0 | app/admin/embudo/page.tsx | adm |
| `RESULTADOS` | 13 | 0 | components/alumno/progreso/detalle-del-intento.tsx, components/alumno/progreso/intento-del-historial.tsx (+2) |  |
| `TOPES_POR_PLAN` | 12 | 0 | components/admin/topes-por-plan.tsx | adm |
| `MIS_TAREAS_ALUMNO` | 9 | 1 | components/alumno/aviso-de-armado.tsx, components/alumno/mis-aulas.tsx (+4) |  |
| `ETIQUETAS_ACCESIBLES` | 9 | 0 | app/(entrada)/sign-in/dev/page.tsx, app/(publica)/ayuda/page.tsx (+7) |  |
| `MENSAJES_WHATSAPP` | 9 | 0 | components/docente/boton-whatsapp.tsx, components/docente/contar-como-le-fue.tsx (+4) | WA |
| `ADMIN` | 6 | 1 | app/(app)/teacher/diagnostico/page.tsx, app/admin/docentes/[id]/page.tsx (+10) | adm |
| `LECTURA_DE_PROGRAMA` | 7 | 0 | app/api/curriculum/parse-program/route.ts, app/api/teacher/programs/extract/route.ts (+2) |  |
| `PAGAR` | 7 | 0 | app/(publica)/precios/gracias/page.tsx, app/(publica)/precios/pagar/page.tsx (+6) |  |
| `SESION_VENCIDA` | 7 | 0 | components/sistema/aviso-sesion-vencida.tsx, lib/pedir-json.ts |  |
| `REVISA_Y_APROBA` | 5 | 1 | app/api/teacher/classrooms/[id]/assignments/route.ts, components/docente/falta-aprobar.tsx (+3) |  |
| `TOPES_DOCENTE_TEXTOS` | 6 | 0 | lib/topes-docente.ts | adm |
| `WIZARD_TEMARIO` | 3 | 3 | components/teacher-subject-wizard.tsx, components/temario/panel-temario.tsx (+6) |  |
| `BUSCADOR_DE_LA_BARRA` | 4 | 1 | components/caparazon/buscador-de-la-barra.tsx, lib/buscador-de-la-barra.ts |  |
| `COMPARTIR` | 5 | 0 | app/(entrada)/profes/opengraph-image.tsx, app/(entrada)/profes/twitter-image.tsx (+3) |  |
| `INFORME_FAMILIA` | 4 | 1 | app/(entrada)/informe/[token]/imprimir-informe.tsx, app/(entrada)/informe/[token]/page.tsx (+1) |  |
| `PAGINA_DEL_GRUPO` | 1 | 4 | components/docente/grupo/aviso-de-invitados.tsx, components/docente/grupo/controles-de-planilla.tsx (+12) |  |
| `TITULOS_PESTANAS_DEL_GRUPO` | 5 | 0 | lib/titulos.ts |  |
| `ERRORES_DE_RUTA` | 4 | 0 | app/api/quiz/grade-short-answer/route.ts, app/api/quiz/revancha/route.ts (+1) |  |
| `ESTA_SEMANA` | 4 | 0 | components/docente/esta-semana.tsx, lib/esta-semana.ts |  |
| `MODALIDAD` | 4 | 0 | components/docente/como-das-clases.tsx, components/docente/grupo/crear-grupo.tsx (+1) |  |
| `NO_ENCONTRADA` | 4 | 0 | app/not-found.tsx, components/layout/pagina-no-encontrada.tsx |  |
| `REGIONES` | 4 | 0 | components/classroom-student-dialog.tsx, components/explicacion-markdown.tsx (+1) |  |
| `REVISAR_CUESTIONARIO` | 4 | 0 | components/docente/revisar-cuestionario.tsx, components/docente/revision-en-vivo.tsx (+3) |  |
| `CARGA_FALLIDA` | 3 | 0 | components/carga-fallida.tsx |  |
| `DIAGNOSTICO` | 2 | 1 | app/api/teacher/diagnosticos/route.ts, components/docente/armar-diagnostico.tsx (+4) |  |
| `DIAGNOSTICO_DEL_CURSO` | 3 | 0 | app/(app)/teacher/diagnostico/vista.tsx |  |
| `MIS_TAREAS` | 3 | 0 | components/docente/esqueletos.tsx, components/docente/mis-tareas.tsx |  |
| `PREGUNTAS_DE_LA_ENCUESTA` | 3 | 0 | (sin uso directo) |  |
| `PRIMERA_VEZ` | 3 | 0 | components/alumno/primera-vez.tsx |  |
| `SALUD` | 3 | 0 | app/admin/salud/page.tsx, lib/areas.ts (+1) |  |
| `TOPES` | 3 | 0 | lib/quiz-generation.ts, lib/tope-de-escrituras.ts |  |
| `MIS_ALUMNOS` | 0 | 3 | components/caparazon/caparazon.tsx, components/docente/esqueletos.tsx (+6) |  |
| `PROFES` | 0 | 3 | app/(entrada)/profes/page.tsx, components/profes/tarjeta-de-ejemplo.tsx |  |
| `AGREGAR_ALUMNO` | 2 | 0 | app/api/teacher/alumnos/route.ts, components/docente/agregar-alumno.tsx (+4) |  |
| `ARMAR_TAREA` | 2 | 0 | components/docente/mis-materias.tsx, components/subject-content.tsx |  |
| `BORRADOR` | 2 | 0 | app/api/teacher/quizzes/[id]/route.ts, components/docente/mis-tareas.tsx (+2) |  |
| `IMPORTAR_ALUMNOS` | 2 | 0 | app/api/teacher/grupos/[id]/importar/route.ts, components/docente/grupo/planilla-del-grupo.tsx (+1) |  |
| `IMPORTAR_MOODLE` | 1 | 1 | app/(app)/teacher/importar/page.tsx, app/api/teacher/banco/importar/route.ts (+3) |  |
| `MANDAR_A_ALUMNOS` | 2 | 0 | app/api/teacher/classrooms/[id]/assignments/route.ts, app/api/teacher/mandar-a-alumno/route.ts (+4) |  |
| `NAVEGACION` | 2 | 0 | components/caparazon/caparazon.tsx, components/docente/calendario-de-examenes.tsx (+3) |  |
| `PRACTICAR_DOCENTE` | 1 | 1 | app/(app)/practicar/practicar-cliente.tsx, components/curriculum-selector.tsx |  |
| `TRASPASO_DE_INVITADO` | 2 | 0 | components/alumno/mis-aulas.tsx |  |
| `COSTO_DE_IA_TABLAS` | 1 | 0 | app/admin/ai-usage/page.tsx |  |
| `GRUPO` | 1 | 0 | components/entrada/link-de-grupo.tsx, lib/diagnostico-grupo-server.ts (+1) |  |
| `PANEL_DOCENTE` | 1 | 0 | components/docente/esqueletos.tsx, components/docente/mis-tareas.tsx (+1) |  |
| `TECLADO_MATEMATICO` | 1 | 0 | components/quiz-answer-inputs/barra-matematica.tsx, components/quiz-answer-inputs/numeric-input.tsx (+2) |  |
| `TIPOS_MOODLE_TEXTOS` | 1 | 0 | components/question-type-selector.tsx, components/quiz-answer-inputs/gaps-input.tsx (+5) |  |
| `AVISOS_SEGUIMIENTO` | 0 | 1 | lib/avisos-ay.ts |  |
| `COMPARTIR_TAREA` | 0 | 1 | components/share-quiz-dialog.tsx |  |
| `EMBUDO_HITOS` | 0 | 1 | app/admin/embudo/page.tsx, app/api/admin/gasto-anuncios/route.ts (+1) | adm |
| `ENSAYO` | 0 | 1 | app/(app)/teacher/correcciones/page.tsx, components/alumno/ensayo-en-historial.tsx (+6) |  |
| `MIS_GRUPOS` | 0 | 1 | app/api/quiz/save-result/route.ts, components/caparazon/caparazon.tsx (+7) |  |
| `MI_INICIO` | 0 | 1 | components/caparazon/menu-usuario.tsx |  |
| `MODO_Y_CANTIDAD` | 0 | 1 | components/quiz-mode-dialog.tsx, lib/modo-y-cantidad.ts |  |
| `PRECIOS` | 0 | 1 | app/(publica)/precios/page.tsx, lib/distintivo-del-plan.ts |  |

## Los 10 más visibles

Las secciones con más texto nuevo en pantallas que usa la gente de todos los días (no admin), con un ejemplo de cada una:

1. `AUTODIDACTA` · 70 nuevos, 2 cambiados · app/(app)/autodidacta/[id]/page.tsx, app/(app)/autodidacta/page.tsx (+16) · «Programa de la materia (PDF, Word o imagen JPG, PNG o WEBP)» · «ƒ Ya usaste las dos prácticas gratis de esta materia. … Gratis: el diagnóstico y ${practicas===1?"1 práctica m»
2. `PREPARAR` · 33 nuevos, 0 cambiados · app/(publica)/preparar/empezar-con-el-programa.tsx, app/(publica)/preparar/entrar-con-google.tsx (+4) · «Preparate para tu examen» · «Subís el programa de tu materia y la fecha del examen.»
3. `TRABAJO_PRACTICO` · 42 nuevos, 0 cambiados · app/api/autodidacta/[id]/trabajo-practico/route.ts, components/autodidacta/practicar-a-medida.tsx (+1) · «Análisis de un caso didáctico» · «Te damos un caso de clase: lo describís, lo interpretás y proponés qué hacer.»
4. `INSTITUCION` · 42 nuevos, 3 cambiados · app/(app)/cuenta/page.tsx, app/(app)/teacher/institucion/page.tsx (+10) · «Esta pantalla es solo de lectura. Por privacidad, lo que viene de un curso con menos de 5 alumnos se muestra e» · «Cursos de la institución»
5. `CORTAS_REVISADAS` · 29 nuevos, 0 cambiados · components/docente/cortas-para-revisar.tsx · «Respuestas cortas para revisar» · «La IA corrige las respuestas cortas de tus alumnos. Acá ves lo que decidió y por qué. Si no estás de acuerdo, »
6. `BANCO` · 23 nuevos, 1 cambiados · app/(app)/teacher/banco/page.tsx, components/docente/banco-con-armado.tsx (+3) · «Tus preguntas, sin repetidas. Las que guardás con «Guardar en mi banco» las editás acá.» · «Para usarlas en una tarea, tildalas y tocá «Armar tarea con estas».»
7. `FICHA_ALUMNO` · 15 nuevos, 2 cambiados · components/docente/errores-del-alumno.tsx, components/docente/ficha-alumno.tsx (+3) · «ƒ Última actividad: ${cuando}» · «Todavía sin actividad»
8. `INICIO_DOCENTE` · 14 nuevos, 0 cambiados · components/docente/inicio-del-docente.tsx, lib/inicio-docente.ts · «ƒ ${a} entregó la tarea esta semana.» · «ƒ ${a} y ${b} entregaron la tarea esta semana.»
9. `MIS_TAREAS_ALUMNO` · 9 nuevos, 1 cambiados · components/alumno/aviso-de-armado.tsx, components/alumno/mis-aulas.tsx (+4) · «Elegí un tema para practicar. Un clic y empezás, sin nota.» · «Tus materias para el examen están en Mis materias»
10. `SESION_VENCIDA` · 7 nuevos, 0 cambiados · components/sistema/aviso-sesion-vencida.tsx, lib/pedir-json.ts · «Tu sesión venció» · «Volvé a entrar para seguir. Lo que ya guardaste no se pierde.»

## Detalle por sección

### `PROGRAMAS_ADMIN` (adm)

Se ve en: app/admin/programas/[clave]/page.tsx, app/admin/programas/page.tsx (+6). 110 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Programas | (nuevo) | BR1a (de81527d) |  |
| `detalle` | Subí el programa de una materia, revisalo y publicalo: te queda un link para pasar por WhatsApp. Cada alumno recibe su propia copia del temario. | (nuevo) | BR1a (de81527d) |  |
| `faltaMigracion` | Falta correr la migración 071 en esta base. | (nuevo) | BR1a (de81527d) |  |
| `noSePudo` | No se pudieron leer los programas. | (nuevo) | BR1a (de81527d) |  |
| `estados.borrador` | Borrador | (nuevo) | BR1a (de81527d) |  |
| `estados.publicado` | Publicado | (nuevo) | BR1a (de81527d) |  |
| `estados.archivado` | Archivado | (nuevo) | BR1a (de81527d) |  |
| `subir.titulo` | Subir programas | (nuevo) | BR1a (de81527d) |  |
| `subir.detalle` | PDF, Word o foto. Podés elegir varios: cada uno se lee una sola vez y queda como borrador. | (nuevo) | BR1a (de81527d) |  |
| `subir.etiqueta` | Archivos de programas | (nuevo) | BR1a (de81527d) | SR |
| `subir.boton` | Leer programas | (nuevo) | BR1a (de81527d) |  |
| `subir.leyendo` | ƒ Leyendo 1 programa… … Leyendo ${n} programas… | (nuevo) | — |  |
| `subir.sinArchivos` | Elegí al menos un archivo. | (nuevo) | BR1a (de81527d) |  |
| `subir.elegir` | Elegir archivos | (nuevo) | BR11 (e301bf3c) |  |
| `subir.ningunoElegido` | Todavía no elegiste ningún archivo. | (nuevo) | BR11 (e301bf3c) |  |
| `subir.fallo` | ƒ ${archivo}: ${motivo} | (nuevo) | BR1a (de81527d) |  |
| `subir.resumen` | ƒ Se leyó 1 programa. Revisalo antes de publicar. … Se leyeron ${ok} programas. Revisalos antes de publicar. … Se leyeron ${ok} y ${mal===1?"falló 1": … }. | (nuevo) | BR1a (de81527d) |  |
| `lista.titulo` | Programas cargados | (nuevo) | BR1a (de81527d) |  |
| `lista.vacia` | Todavía no cargaste ningún programa. | (nuevo) | BR1a (de81527d) |  |
| `lista.abrir` | Revisar | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `lista.alumnos` | ƒ 1 alumno entró … ${n} alumnos entraron | (nuevo) | BR11 (e301bf3c) |  |
| `lista.sinAlumnos` | Todavía no entró nadie | (nuevo) | BR11 (e301bf3c) |  |
| `lista.temas` | ƒ 1 tema … ${n} temas | (nuevo) | fix(bd8): Ar (8fae63e9) |  |
| `lista.unidades` | ƒ 1 unidad … ${n} unidades | (nuevo) | BR1a (de81527d) |  |
| `lista.sinCarrera` | Sin carrera | (nuevo) | BR1a (de81527d) |  |
| `lista.anio` | ƒ ${n}.º año | (nuevo) | — |  |
| `editor.volver` | Volver a Programas | (nuevo) | BR1a (de81527d) |  |
| `editor.alumnosYNumeros` | Ver cómo les va a los alumnos | (nuevo) | BR11 (e301bf3c) |  |
| `editor.datos` | Datos de la materia | (nuevo) | BR1a (de81527d) |  |
| `editor.nombre` | Nombre de la materia | (nuevo) | LS24 (844ee127) |  |
| `editor.carrera` | Carrera o profesorado | (nuevo) | BR1a (de81527d) |  |
| `editor.anio` | Año | (nuevo) | — |  |
| `editor.anioVacio` | Sin año | (nuevo) | BR1a (de81527d) |  |
| `editor.nivel` | Nivel | (nuevo) | BI3 (be093a42) |  |
| `editor.temario` | Unidades y temas | (nuevo) | BR1a (de81527d) |  |
| `editor.temarioDetalle` | Corregí lo que la lectura entendió mal. Lo que publiques es lo que copia cada alumno. | (nuevo) | BR1a (de81527d) |  |
| `editor.nombreDeUnidad` | ƒ Nombre de la unidad ${n} | (nuevo) | BR1a (de81527d) |  |
| `editor.nombreDeTema` | ƒ Tema ${t} de la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.sumarUnidad` | Sumar unidad | (nuevo) | BR1a (de81527d) |  |
| `editor.sumarTema` | ƒ Sumar tema a la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.borrarUnidad` | ƒ Borrar la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.borrarTema` | ƒ Borrar el tema ${t} de la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.subirUnidad` | ƒ Subir la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.bajarUnidad` | ƒ Bajar la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.subirTema` | ƒ Subir el tema ${t} de la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.bajarTema` | ƒ Bajar el tema ${t} de la unidad ${u} | (nuevo) | BR1a (de81527d) |  |
| `editor.unidadNueva` | Unidad nueva | (nuevo) | BR1a (de81527d) |  |
| `editor.temaNuevo` | Tema nuevo | (nuevo) | BR1a (de81527d) |  |
| `editor.guardar` | Guardar cambios | (nuevo) | BR1a (de81527d) |  |
| `editor.guardando` | Guardando… | (nuevo) | LS24 (2d963a28) |  |
| `editor.guardado` | Guardado. | (nuevo) | BR1a (de81527d) |  |
| `editor.archivoDeOrigen` | ƒ Leído de: ${nombre} | (nuevo) | — |  |
| `editor.unidadSubio` | ƒ La unidad ${u} subió a la posición ${pos}. | (nuevo) | — |  |
| `editor.unidadBajo` | ƒ La unidad ${u} bajó a la posición ${pos}. | (nuevo) | — |  |
| `editor.temaSubio` | ƒ El tema ${t} subió a la posición ${pos}. | (nuevo) | — |  |
| `editor.temaBajo` | ƒ El tema ${t} bajó a la posición ${pos}. | (nuevo) | — |  |
| `editor.unidadBorrada` | ƒ Unidad borrada: ${nombre}. | (nuevo) | BR1b (db76c0bf) |  |
| `editor.temaBorrado` | Tema borrado. | (nuevo) | BR1b (db76c0bf) |  |
| `editor.unidadSumada` | Unidad sumada. | (nuevo) | BR1b (db76c0bf) |  |
| `editor.temaSumado` | Tema sumado. | (nuevo) | BR1b (db76c0bf) |  |
| `editor.recargar` | Recargar | (nuevo) | BR1b (db76c0bf) |  |
| `estado.titulo` | Estado | (nuevo) | BR1a (de81527d) |  |
| `estado.publicar` | Publicar | (nuevo) | BR1a (de81527d) |  |
| `estado.publicarDeNuevo` | Publicar de nuevo | (nuevo) | BR1a (de81527d) |  |
| `estado.archivar` | Archivar | (nuevo) | BK3 (17b476d8) |  |
| `estado.guardarPublicado` | Los alumnos que ya entraron conservan su copia del temario. Los cambios valen para quienes entren desde ahora. | (nuevo) | BR9 (ed1d9833) |  |
| `estado.archivarTitulo` | ¿Archivar este programa? | (nuevo) | BR9 (ed1d9833) |  |
| `estado.archivarDetalle` | El link deja de funcionar: quien lo abra va a ver «Este link ya no está activo». Quienes ya entraron siguen con su materia y su propia copia del temario. Si lo publicás de nuevo, el link es el mismo. | (nuevo) | BR9 (ed1d9833) |  |
| `estado.archivarSinGuardar` | Tenés cambios sin guardar: se pierden si archivás. Guardalos antes. | (nuevo) | BR11b (4ed961e3) |  |
| `estado.archivarCancelar` | Cancelar | (nuevo) | BG2 (1f626e36) |  |
| `estado.archivarConfirmar` | Archivar | (nuevo) | BK3 (17b476d8) |  |
| `estado.publicado` | Publicado. Ya podés pasar el link. | (nuevo) | BR1a (de81527d) |  |
| `estado.archivado` | Archivado. El link muestra «Este link ya no está activo». | (nuevo) | BR1a (de81527d) |  |
| `compartir.titulo` | Link para compartir | (nuevo) | BR1a (de81527d) |  |
| `compartir.detalle` | Si le sumás un código, el alumno entra con su descuento ya aplicado. | (nuevo) | BR1a (de81527d) |  |
| `compartir.codigo` | Código de descuento (opcional) | (nuevo) | BR1a (de81527d) |  |
| `compartir.codigoAyuda` | Letras, números y guiones. Si el formato no es válido, no se suma al link. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoVer` | Ver los códigos | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.formato` | Ese código no tiene un formato válido: el link va sin descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.ok` | ƒ Código válido: ${porcentaje} % ${meses2===null?"sin límite de tiempo": … mes … meses … }. ${quedan===1?"Queda 1 uso": … }. | (nuevo) | — |  |
| `compartir.codigoEstado.no_existe` | Ese código no está entre los códigos de descuento: el alumno no tendría descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.inactivo` | Ese código está desactivado: el alumno no tendría descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.vencido` | Ese código venció: el alumno no tendría descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.agotado` | Ese código ya se usó todas las veces que se podía: el alumno no tendría descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.no_aplica` | Ese código no vale para el pase del alumno: no tendría descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.codigoEstado.se_termino` | Ese código ya no da descuento: el alumno no tendría descuento. | (nuevo) | BR11 (e301bf3c) |  |
| `compartir.link` | Link | (nuevo) | BR1a (de81527d) |  |
| `compartir.copiarLink` | Copiar link | (nuevo) | BR1a (de81527d) |  |
| `compartir.copiarMensaje` | Copiar mensaje para WhatsApp | (nuevo) | BR1a (de81527d) |  |
| `compartir.copiado` | Copiado. | (nuevo) | BR1a (de81527d) |  |
| `compartir.noSePudoCopiar` | No se pudo copiar. Seleccioná el texto y copialo a mano. | (nuevo) | BR1a (de81527d) |  |
| `compartir.sinPublicar` | El link aparece al publicar. | (nuevo) | BR1a (de81527d) |  |
| `errores.sinUnidades` | El programa necesita al menos una unidad. | (nuevo) | BR1a (de81527d) |  |
| `errores.demasiadasUnidades` | ƒ Hay demasiadas unidades (máximo ${tope}). | (nuevo) | — |  |
| `errores.unidadSinNombre` | ƒ La unidad ${n} no tiene nombre. | (nuevo) | BR1a (de81527d) |  |
| `errores.unidadSinTemas` | ƒ La unidad «${nombre}» no tiene temas. | (nuevo) | — |  |
| `errores.demasiadosTemas` | ƒ La unidad «${nombre}» tiene demasiados temas (máximo ${tope}). | (nuevo) | — |  |
| `errores.nombreLargo` | ƒ Un nombre es demasiado largo: «${nombre.slice(0,40)}…». | (nuevo) | — |  |
| `errores.sinNombre` | Poné el nombre de la materia. | (nuevo) | BR1a (de81527d) |  |
| `errores.anioInvalido` | El año tiene que ser un número entero entre 1 y 10, o quedar vacío. | (nuevo) | BR1a (de81527d) |  |
| `errores.nivelInvalido` | Elegí un nivel: Primario, Secundario o Superior. | (nuevo) | BR1a (de81527d) |  |
| `errores.estadoInvalido` | Ese cambio de estado no se puede hacer. | (nuevo) | BR1a (de81527d) |  |
| `errores.noExiste` | Ese programa no existe. | (nuevo) | BR1a (de81527d) |  |
| `errores.sinArchivos` | No llegó ningún archivo. | (nuevo) | BR1a (de81527d) |  |
| `errores.demasiadosArchivos` | ƒ Subí hasta ${tope} archivos por vez. | (nuevo) | — |  |
| `errores.noSePudoLeer` | No se pudo leer el archivo. | (nuevo) | BR1a (de81527d) |  |
| `errores.noSePudoGuardar` | No se pudo guardar. Probá de nuevo. | (nuevo) | BR1a (de81527d) |  |
| `errores.cambioAjeno` | Alguien cambió este programa. Recargá la página para ver lo último. | (nuevo) | BR1b (db76c0bf) |  |
| `errores.cuerpoGrande` | Los cambios son demasiado grandes. | (nuevo) | BR1b (db76c0bf) |  |
| `mensajeWhatsApp` | ƒ Hola. Armé el temario de ${nombre} en MaestrIA para que practiques: sin nota y a tu ritmo. Empezás gratis. Entrá con tu cuenta de Google desde acá: ${link} | (nuevo) | — |  |

### `AUTODIDACTA`

Se ve en: app/(app)/autodidacta/[id]/page.tsx, app/(app)/autodidacta/page.tsx (+16). 70 nuevos, 2 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `programa` | Programa de la materia (PDF, Word o imagen JPG, PNG o WEBP) | Programa de la materia (PDF o Word) | BK1 (963790e2) |  |
| `gratis` | ƒ Ya usaste las dos prácticas gratis de esta materia. … Gratis: el diagnóstico y ${practicas===1?"1 práctica más": … }. | ƒ Ya usaste las dos prácticas gratis de esta materia. … Gratis: el diagnóstico y ${practicas===1?"1 práctica más": … }. Con el pase, el plan completo y los simulacros hasta el examen. | — |  |
| `tengoCodigo` | Tengo un código de mi profe | (nuevo) | BK7 (27357367) |  |
| `elegirPrograma` | Elegir el programa | (nuevo) | LS34 (70cc797e) |  |
| `sinArchivo` | Todavía no elegiste ningún archivo | (nuevo) | LS34 (70cc797e) |  |
| `verLoLeido` | Ver lo que leímos | (nuevo) | BI7e (064bc1b7) |  |
| ~~`verLoLeidoAyuda`~~ | Revisá que estén todas tus unidades antes de seguir. | (nuevo) | BI7e (064bc1b7) | Sacado en CG2: lo reemplaza `AUTODIDACTA.loLeido` |
| `examenFue` | ƒ El examen fue el ${fecha} | (nuevo) | BK5c (463a97dc) |  |
| `sinBienAun` | Con una pregunta por tema todavía no podemos decir «Bien». Con un par de prácticas lo vas a ver. | (nuevo) | BK5c (463a97dc) |  |
| `paraHoy` | Para hoy | (nuevo) | LS5 (0ce6bcc2) |  |
| `esperaLarga` | Armando tus preguntas: puede tardar hasta medio minuto. No cierres esta pantalla. | (nuevo) | BI7d (507eaaed) |  |
| `verPlanCompleto` | Ver el plan completo | (nuevo) | BI7d (507eaaed) |  |
| `verPlanCorto` | Ver sólo los próximos días | (nuevo) | BI7d (507eaaed) |  |
| `sinDatosAviso` | ƒ El diagnóstico dejó ${sinEvaluar} ${sinEvaluar===1?"tema":"temas"} sin evaluar. … ;const cola='${pocas===1? … tienen … practicalo … practicalos … ;const pocasTxt=pocas>0?sinEvaluar>0?pocas===1? … Otros ${pocas} ${cola} … | (nuevo) | — |  |
| `topeDeIA.conEspera` | ƒ Por hoy ya armaste todas las prácticas que se pueden. Podés volver ${cuando}; mientras, repasá lo que ya tenés abajo. | (nuevo) | — |  |
| `topeDeIA.sinEspera` | Por hoy ya armaste todas las prácticas que se pueden. Podés volver a intentar más tarde; mientras, repasá lo que ya tenés abajo. | (nuevo) | LS22 (8c4ebc0f) |  |
| `aprobadasMasAbajo` | Tus materias aprobadas están más abajo. | (nuevo) | BK5c (463a97dc) |  |
| `armandoTuEspacio` | Armando tu espacio… | (nuevo) | LS22 (8c4ebc0f) |  |
| `separadorDelPlan` | Más cerca del examen | (nuevo) | LS22 (8c4ebc0f) |  |
| `verMiPlan` | Ver mi plan | (nuevo) | LS18 (8db6da4a) |  |
| `paseExplicado` | El pase habilita todo hasta tu examen: el plan completo y los simulacros. | (nuevo) | BI4 (c08e26bf) |  |
| `paseExplicadoExamenVencido` | El pase habilita todo: el plan completo y los simulacros. | (nuevo) | BR12 (fa7432df) |  |
| `codigoDelInstituto.regalado` | Tu instituto te regala el pase de esta materia. | (nuevo) | BI4 (c08e26bf) |  |
| `codigoDelInstituto.activar` | Activar mi pase | (nuevo) | BI4 (c08e26bf) |  |
| `codigoDelInstituto.activando` | Activando… | (nuevo) | BI4 (c08e26bf) |  |
| `codigoDelInstituto.cubre` | ƒ Tu código te cubre el ${porcentaje} % del pase. | (nuevo) | — |  |
| `codigoDelInstituto.verPago` | Ver el pago con mi código | (nuevo) | BI4 (c08e26bf) |  |
| `codigoDelInstituto.noSePudo` | No pudimos activar el pase. Probá de nuevo en un rato. | (nuevo) | BI4 (c08e26bf) |  |
| `semanaDelFinal.faltan` | ƒ Falta 1 día … Te faltan ${dias} días | (nuevo) | — |  |
| `semanaDelFinal.hoySimulacro` | ƒ hoy, simulacro de ${minutos} minutos | (nuevo) | BK3 (17b476d8) |  |
| `semanaDelFinal.hoyEsElExamen` | Hoy es el examen: repasá lo flojo | (nuevo) | BK3 (17b476d8) |  |
| `semanaDelFinal.hacerElSimulacro` | ƒ Hacer el simulacro de ${minutos} minutos | (nuevo) | BK3 (17b476d8) |  |
| `semanaDelFinal.repasarLoFlojo` | Repasar lo flojo | (nuevo) | BK3 (17b476d8) |  |
| `semanaDelFinal.sinPase` | El simulacro viene con el pase. Mientras, practicá lo flojo. | (nuevo) | BK3 (17b476d8) |  |
| `semanaDelFinal.simulacroCorto` | ƒ Simulacro corto · ${temas} | (nuevo) | — |  |
| `semanaDelFinal.temasDeHoy` | ƒ Temas de hoy: ${temas} | (nuevo) | BK5c (463a97dc) |  |
| `comoTeFue.titulo` | ¿Cómo te fue? | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.detalle` | Contanos cómo salió el examen y ordenamos tu materia. | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.aprobe` | Aprobé | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.noAprobe` | No aprobé | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.todaviaNoRendi` | Todavía no rendí | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.fechaNueva` | Elegí la fecha nueva del examen y te rehacemos el plan. | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.archivando` | Archivando… | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.felicitacion` | Muy bien. Tu materia quedó en «Archivadas». | (nuevo) | BK3 (17b476d8) |  |
| `comoTeFue.noSePudoArchivar` | No se pudo archivar la materia. Probá de nuevo. | (nuevo) | BK3 (17b476d8) |  |
| `archivadas.titulo` | Archivadas | (nuevo) | BK3 (17b476d8) |  |
| `archivadas.detalle` | Las materias que aprobaste. Podés volver a ponerlas en tu lista. | (nuevo) | BK3 (17b476d8) |  |
| `archivadas.volverALaLista` | Volver a mi lista | (nuevo) | BK3 (17b476d8) |  |
| `archivadas.noSePudo` | No se pudo cambiar. Probá de nuevo. | (nuevo) | BK3 (17b476d8) |  |
| `cambiarNombre` | Cambiar el nombre | (nuevo) | LS24 (844ee127) |  |
| `nombreDeLaMateria` | Nombre de la materia | (nuevo) | LS24 (844ee127) |  |
| `nombreMuyCorto` | Escribí un nombre de al menos 2 letras. | (nuevo) | LS28 (dc68a6ff) |  |
| `nombreInvalido` | El nombre tiene que tener entre 2 y 120 caracteres. | (nuevo) | LS24 (844ee127) |  |
| `guardarNombre` | Guardar | (nuevo) | LS24 (2d963a28) |  |
| `guardandoNombre` | Guardando… | (nuevo) | LS24 (2d963a28) |  |
| `nombreCambiado` | Listo, cambiamos el nombre. | (nuevo) | LS24 (844ee127) |  |
| `practicar.titulo` | Practicá lo que quieras | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.detalle` | Elegí qué unidades repasar, cuántas preguntas querés y de qué tipo. Empezamos por los temas que más te cuestan. | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.queLegend` | Qué querés practicar | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.todoElPrograma` | Todo el programa | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.unidad` | ƒ Unidad ${n} · ${nombre} | (nuevo) | — |  |
| `practicar.temasDeLaUnidad` | ƒ 1 tema … ${n} temas | (nuevo) | fix(bd8): Ar (8fae63e9) |  |
| `practicar.cuantasLegend` | Cuántas preguntas | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.cuantas` | ƒ ${n} preguntas | (nuevo) | BE6 (16c4e85d) |  |
| `practicar.tipoLegend` | De qué tipo | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.cuestionario` | Cuestionario | (nuevo) | fix(bd12): s (e5ad881f) |  |
| `practicar.trabajoPractico` | Trabajo práctico | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.elegiAlgo` | Marcá una o más unidades para empezar. | (nuevo) | LS22 (8c4ebc0f) |  |
| `practicar.empezar` | Empezar | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.empezarTP` | Empezar el trabajo práctico | (nuevo) | BI1 (8a1ad8c7) |  |
| `practicar.tipoDeTrabajoLegend` | Qué tipo de trabajo | (nuevo) | BK2 (238850b0) |  |
| `practicar.sugerido` | Sugerido para tu materia | (nuevo) | BK2 (238850b0) |  |

### `INSTITUCION`

Se ve en: app/(app)/cuenta/page.tsx, app/(app)/teacher/institucion/page.tsx (+10). 42 nuevos, 3 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `coordinacion.soloLectura` | Esta pantalla es solo de lectura. Por privacidad, lo que viene de un curso con menos de 5 alumnos se muestra en rangos, no en números exactos. | Esta pantalla es solo de lectura. | BJ8 (d82ecafe) |  |
| `coordinacion.cursosTitulo` | Cursos de la institución | Cursos | BG4 (4e27dee0) |  |
| `coordinacion.temasDetalle` | Del tema con menos aciertos al que más. Se calcula con los cursos de 5 alumnos o más, aunque su celda esté oculta arriba, y por eso no coincide con la tabla. Solo temas con al menos 5 alumnos. | Del tema con menos aciertos al que más. Solo temas con al menos 5 alumnos, y solo de los cursos que se muestran. | BG4 (4e27dee0) |  |
| `coordinacion.oculto` | Oculto | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.ocultoAccesible` | Oculto por privacidad | (nuevo) | BG2 (1f626e36) | SR |
| `coordinacion.sinTotal` | — | (nuevo) | — |  |
| `coordinacion.ocultosConteo` | ƒ ${ocultos} de ${total} datos ocultos | (nuevo) | BG4 (4e27dee0) |  |
| `coordinacion.enRangoConteo` | ƒ ${enRango} de ${total} datos en rango | (nuevo) | BJ8 (d82ecafe) |  |
| `coordinacion.rango` | ƒ ${desde} o más … menos de ${hasta+1} … de ${desde} a ${hasta} | (nuevo) | BJ8 (d82ecafe) |  |
| `coordinacion.rangoAccesible` | ƒ ${hasta===null? … :conTope? … Entre ${desde} y ${hasta} | (nuevo) | BJ8 (d82ecafe) | SR |
| `coordinacion.porQueOcultos.titulo` | ¿Por qué hay datos en rango? | (nuevo) | BJ8 (42006879) |  |
| `coordinacion.porQueOcultos.detalle` | Un curso con menos de 5 alumnos no muestra su número exacto: sus alumnos salen «de 0 a 9» y sus temas flojos, «menos de 10» o «10 o más». Con las entregas pasa lo mismo cuando entregaron menos de 5 alumnos, aunque el … | (nuevo) | BK7 (27357367) |  |
| `coordinacion.casiTodoOculto` | Casi todo está oculto. Los temas de toda la institución, más abajo, sí cuentan los cursos con 5 alumnos o más. | (nuevo) | BJ8 (d82ecafe) |  |
| `coordinacion.irATemas` | Ver los temas de toda la institución | (nuevo) | BG4 (4e27dee0) |  |
| `coordinacion.columnasAgregadas.curso` | Curso | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.columnasAgregadas.materia` | Materia | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.columnasAgregadas.docente` | Docente | (nuevo) | BG1 (d4efdcf6) |  |
| `coordinacion.columnasAgregadas.alumnos` | Alumnos activos | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.columnasAgregadas.entregas` | Entregas | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.columnasAgregadas.temasFlojos` | Temas flojos | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.temasFlojosDelCurso` | ƒ Ninguno … 1 tema … ${cantidad} temas | (nuevo) | BG2 (1f626e36) |  |
| `coordinacion.totalVisible` | Suma de los números exactos: no incluye los cursos que se muestran en rango ni es el total de la institución | (nuevo) | BJ8 (42006879) |  |
| `gestion.pendientes.titulo` | Invitaciones sin usar | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.detalle` | No se muestra el link (se vio una sola vez al generarlo). | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.revocarAviso` | Si alguien ya no tiene que sumarse, revocá su invitación. | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.vacio` | No hay invitaciones sin usar. | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.creada` | ƒ Creada el ${fecha} | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.vence` | ƒ vence el ${fecha} | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.vigente` | Vigente | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.vencida` | Vencida | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.revocar` | Revocar | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.revocando` | Revocando… | (nuevo) | BG2 (1f626e36) |  |
| `gestion.pendientes.error` | No pudimos revocarla. Probá de nuevo en un rato. | (nuevo) | BG2 (1f626e36) |  |
| `gestion.docentes.titulo` | Docentes de la institución | (nuevo) | BG2 (1f626e36) |  |
| `gestion.docentes.detalle` | Si quitás a un docente, conserva sus cursos y sus alumnos: deja de aparecer acá y de sumar a los totales. | (nuevo) | BG2 (1f626e36) |  |
| `gestion.docentes.coordinacion` | Coordinación | (nuevo) | BG2 (1f626e36) |  |
| `gestion.docentes.quitar` | Quitar | (nuevo) | BF3 (c68a0626) |  |
| `gestion.docentes.quitarA` | ƒ Quitar a ${nombre} | (nuevo) | BG2 (1f626e36) |  |
| `gestion.docentes.noSePuede` | No se puede quitar a la coordinación. | (nuevo) | BG2 (531577e1) |  |
| `gestion.docentes.error` | No pudimos quitarlo. Probá de nuevo en un rato. | (nuevo) | BG2 (1f626e36) |  |
| `gestion.confirmar.titulo` | ƒ ¿Quitar a ${nombre} de la institución? | (nuevo) | — |  |
| `gestion.confirmar.detalle` | Sigue teniendo sus cursos y sus alumnos: no se borra nada de lo suyo. Deja de aparecer en esta pantalla y de sumar a los totales, y ya no puede ver la página de la institución. Para volver, necesita una invitación nueva. | (nuevo) | BG2 (1f626e36) |  |
| `gestion.confirmar.cancelar` | Cancelar | (nuevo) | BG2 (1f626e36) |  |
| `gestion.confirmar.confirmar` | Sí, quitar | (nuevo) | BG2 (1f626e36) |  |
| `gestion.confirmar.quitando` | Quitando… | (nuevo) | BG2 (1f626e36) |  |

### `TRABAJO_PRACTICO`

Se ve en: app/api/autodidacta/[id]/trabajo-practico/route.ts, components/autodidacta/practicar-a-medida.tsx (+1). 42 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `tipos.variado.nombre` | Variado | (nuevo) | BK2 (238850b0) | SR |
| `tipos.variado.detalle` | Un poco de cada cosa: explicar, justificar, resolver y analizar. | (nuevo) | BK2 (238850b0) | SR |
| `tipos.caso.nombre` | Análisis de un caso didáctico | (nuevo) | BK2 (238850b0) |  |
| `tipos.caso.detalle` | Te damos un caso de clase: lo describís, lo interpretás y proponés qué hacer. | (nuevo) | BK2 (238850b0) |  |
| `tipos.planificacion.nombre` | Planificación de una actividad | (nuevo) | BK2 (238850b0) |  |
| `tipos.planificacion.detalle` | Planificás una actividad de enseñanza: propósito, momentos y cómo ver si aprendieron. | (nuevo) | BK2 (238850b0) |  |
| `tipos.procedimiento.nombre` | Resolución con procedimiento | (nuevo) | BK2 (238850b0) |  |
| `tipos.procedimiento.detalle` | Resolvés mostrando los pasos: se mira cómo llegaste, no solo el resultado. | (nuevo) | BK2 (238850b0) |  |
| `tipos.comentario.nombre` | Comentario de un texto o fuente | (nuevo) | BK2 (238850b0) |  |
| `tipos.comentario.detalle` | Te damos un fragmento breve y lo comentás: idea central, contexto y relación con el tema. | (nuevo) | BK2 (238850b0) |  |
| `fragmentoInventado` | El fragmento lo escribimos para este ejercicio: no es una cita de un autor ni de un documento real. | (nuevo) | BK2 (238850b0) |  |
| `armando` | Armando las consignas… | (nuevo) | BI3 (be093a42) |  |
| `titulo` | Trabajo práctico | (nuevo) | BI1 (8a1ad8c7) |  |
| `intro` | ƒ Una consigna para desarrollar. … ${n} consignas para desarrollar. Respondé cada una con tus palabras: no hay nota, hay una devolución para que sepas qué reforzar. | (nuevo) | — |  |
| `consigna` | ƒ Consigna ${n} de ${total} | (nuevo) | BI3 (be093a42) |  |
| `tema` | ƒ Tema: ${tema} | (nuevo) | BI3 (be093a42) |  |
| `entregar` | Entregar para corregir | (nuevo) | BI3 (be093a42) |  |
| `corrigiendo` | Corrigiendo tu trabajo… puede tardar un momento. | (nuevo) | BI3 (be093a42) |  |
| `faltaEscribir` | ƒ Te falta 1 respuesta por escribir … Te faltan ${n} respuestas por escribir | (nuevo) | BI3 (265ab1a0) |  |
| `respuestaCorta` | Una de tus respuestas es muy corta: desarrollala un poco más. | (nuevo) | BI3 (be093a42) |  |
| `respuestaLarga` | Una de tus respuestas es demasiado larga: acortala. | (nuevo) | BI3 (be093a42) |  |
| `tuRespuesta` | tu respuesta | (nuevo) | BI3 (265ab1a0) |  |
| `pedidoInvalido` | No pudimos procesar el pedido. Probá de nuevo. | (nuevo) | BI3 (265ab1a0) |  |
| `necesitasEntrar` | Necesitás entrar con tu cuenta. | (nuevo) | BI3 (265ab1a0) |  |
| `consignasInvalidas` | Estas consignas no son válidas. Armá un trabajo práctico nuevo. | (nuevo) | BI3 (265ab1a0) |  |
| `consignasVencidas` | Pasó más de un día desde que armaste este trabajo. Armá uno nuevo. | (nuevo) | BI3 (265ab1a0) |  |
| `faltanRespuestas` | Falta responder alguna consigna. | (nuevo) | BI3 (be093a42) |  |
| `noSePudoArmar` | No se pudieron armar las consignas. Probá de nuevo. | (nuevo) | BI3 (be093a42) |  |
| `noSePudoCorregir` | No se pudo corregir tu trabajo. Tus respuestas siguen acá: probá de nuevo. | (nuevo) | BI3 (be093a42) |  |
| `devolucionTitulo` | La devolución de tu trabajo | (nuevo) | BI3 (be093a42) |  |
| `devolucionDetalle` | No hay nota: cada consigna tiene un nivel y una devolución para que sepas qué reforzar. | (nuevo) | BI3 (be093a42) |  |
| `nivel.logrado` | Logrado | (nuevo) | BI3 (be093a42) |  |
| `nivel.en_proceso` | En proceso | (nuevo) | BI3 (be093a42) |  |
| `nivel.inicial` | Inicial | (nuevo) | BI3 (be093a42) |  |
| `nivelDe` | ƒ Nivel: ${nivel} | (nuevo) | BI3 (be093a42) |  |
| `resumen` | ƒ logrado … en_proceso … inicial … ${cuantas[n]} ${TRABAJO_PRACTICO_NIVELES[n]} …  ·  | (nuevo) | — |  |
| `verLaConsigna` | Ver la consigna | (nuevo) | BK5d (8bf7170e) |  |
| `bien` | Qué estuvo bien | (nuevo) | BI3 (be093a42) |  |
| `falto` | Qué faltó | (nuevo) | BI3 (be093a42) |  |
| `sugerencia` | Para mejorar | (nuevo) | BI3 (be093a42) |  |
| `volver` | Volver a mi materia | (nuevo) | BI3 (be093a42) |  |
| `guardado` | Tu progreso en estos temas se actualizó. | (nuevo) | BI3 (be093a42) |  |

### `PREPARAR`

Se ve en: app/(publica)/preparar/empezar-con-el-programa.tsx, app/(publica)/preparar/entrar-con-google.tsx (+4). 33 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Preparate para tu examen | (nuevo) | BI4 (c08e26bf) |  |
| `lineas[0]` | Subís el programa de tu materia y la fecha del examen. | (nuevo) | BI4 (c08e26bf) |  |
| `lineas[1]` | Practicás con preguntas armadas sólo con esos temas: una unidad, varias o todo el programa. | (nuevo) | BI4 (c08e26bf) |  |
| `lineas[2]` | Ves en qué temas estás bien y cuáles te falta reforzar, hasta el día del examen. | (nuevo) | BI4 (c08e26bf) |  |
| `mayores` | Para estudiantes de secundaria, terciario o universidad. | (nuevo) | BO2b (c5e4c313) |  |
| `entrar` | Entrá con Google | (nuevo) | BI4 (c08e26bf) |  |
| `conCodigo` | ƒ Tenés el código ${codigo}: se aplica solo cuando subas tu materia. | (nuevo) | — |  |
| `bienvenida.titulo` | Preparate para tu examen | (nuevo) | BI4 (c08e26bf) |  |
| `bienvenida.detalle` | Subí el programa de tu materia y practicá hasta el día del examen. | (nuevo) | BI7c (255f8bed) |  |
| `bienvenida.boton` | Seguir | (nuevo) | BI7c (255f8bed) |  |
| `programaLineas[0]` | Hacés un diagnóstico corto para ver en qué temas estás bien y cuáles te falta reforzar. | (nuevo) | BR2 (1df474b8) |  |
| `programaLineas[1]` | Practicás con preguntas armadas sólo con los temas de la materia, sin nota y a tu ritmo. | (nuevo) | BR2 (1df474b8) |  |
| `programaLineas[2]` | Ves tu avance tema por tema hasta el día del examen. | (nuevo) | BR2 (1df474b8) |  |
| `programa.linkInactivo` | Este link ya no está activo. Pedile uno nuevo a quien te lo pasó. | (nuevo) | BR12 (fa7432df) |  |
| `programa.prepararPorMiCuenta` | Preparar mi materia por mi cuenta | (nuevo) | BR12 (fa7432df) |  |
| `programa.carreraDe` | ƒ ${carrera} · ${anio}.º año | (nuevo) | — |  |
| `programa.entrar` | Entrá con Google | (nuevo) | BI4 (c08e26bf) |  |
| `programa.paraEstaMateria` | El temario ya está cargado: vos solo elegís cuándo rendís. | (nuevo) | BR12 (fa7432df) |  |
| `programa.conCodigo` | ƒ Tenés el código ${codigo}. Lo vas a ver aplicado cuando saques el pase. | (nuevo) | — |  |
| `programa.paraGuardar` | Para guardar tu avance. | (nuevo) | BR12 (fa7432df) |  |
| `programa.cuando.titulo` | ¿Cuándo rendís? | (nuevo) | BR2 (1df474b8) |  |
| `programa.cuando.fecha` | Fecha del examen | (nuevo) | BR2 (1df474b8) |  |
| `programa.cuando.noSe` | Todavía no sé | (nuevo) | BR2 (1df474b8) |  |
| `programa.compartir` | Compartir mi progreso con el profe que me pasó este link | (nuevo) | BR2 (1df474b8) |  |
| `programa.compartirDetalle` | MaestrIA le muestra tu nombre, la fecha de tu examen, cuántas prácticas hiciste, cuándo la usaste por última vez, en qué temas vas bien y en cuáles te cuesta (sin notas), y cómo te fue. No ve tus respuestas ni tus pre… | (nuevo) | BR2c (fa7868c0) |  |
| `programa.compartirAyuda` | Si no la marcás, entrás igual. Lo podés cambiar después desde tu materia. | (nuevo) | BR2 (1df474b8) |  |
| `programa.empezar` | Empezar con el diagnóstico | (nuevo) | BR2 (1df474b8) |  |
| `programa.empezando` | Armando tu materia… | (nuevo) | BR2 (1df474b8) |  |
| `programa.fechaInvalida` | Elegí una fecha de hoy en adelante, o «Todavía no sé». | (nuevo) | BR2 (1df474b8) |  |
| `programa.elegiUna` | Elegí la fecha de tu examen o «Todavía no sé». | (nuevo) | BR2 (1df474b8) |  |
| `programa.noSePudo` | No se pudo armar tu materia. Probá de nuevo. | (nuevo) | BR2 (1df474b8) |  |
| `programa.necesitaCuenta` | Necesitás entrar con tu cuenta. | (nuevo) | BI3 (265ab1a0) |  |
| `programa.noDisponible` | Todavía no está disponible. | (nuevo) | BR2b (091a9899) |  |

### `OPINIONES_ADMIN` (adm)

Se ve en: app/admin/opiniones/page.tsx. 30 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Opiniones | (nuevo) | BR4 (453941ce) |  |
| `detalle` | Lo que contestan los alumnos que se preparan por su cuenta. El nombre solo aparece si el alumno aceptó compartir. | (nuevo) | BR14b (69e3b390) |  |
| `faltaMigracion` | Falta correr la migración 072 para ver las opiniones. | (nuevo) | BR4 (453941ce) |  |
| `noSePudo` | No se pudieron leer las opiniones. | (nuevo) | BR4 (453941ce) |  |
| `ninguna` | Todavía no hay opiniones. | (nuevo) | BR4 (453941ce) |  |
| `exportar` | Exportar CSV | (nuevo) | BR4 (453941ce) |  |
| `csvSinNombre` | El archivo tampoco lleva nombre si la persona no aceptó compartir. | (nuevo) | BR10 (c1dd3f33) |  |
| `porPregunta` | Promedio por pregunta | (nuevo) | BR4 (453941ce) |  |
| `preguntaSirvio` | ¿Te sirvieron estas prácticas? (después de la 2.ª práctica) | (nuevo) | — |  |
| `preguntaAyudo` | ¿MaestrIA te ayudó a prepararte? (después del examen) | (nuevo) | BR4 (453941ce) |  |
| `sinDato` | — | (nuevo) | — |  |
| `recomendaria` | ¿Recomendarías MaestrIA a un compañero? | (nuevo) | BR12 (fa7432df) | SR |
| `recomendariaOpciones.si` | Sí | (nuevo) | — | SR |
| `recomendariaOpciones.tal_vez` | Tal vez | (nuevo) | BR4 (453941ce) | SR |
| `recomendariaOpciones.no` | No | (nuevo) | — | SR |
| `porMateria` | Promedio por materia | (nuevo) | BR4 (453941ce) |  |
| `columnas.materia` | Materia | (nuevo) | BG2 (1f626e36) |  |
| `columnas.sirvio` | ¿Te sirvió? | (nuevo) | BR4 (453941ce) |  |
| `columnas.ayudo` | ¿Te ayudó? | (nuevo) | BR4 (453941ce) |  |
| `columnas.respuestas` | Respuestas (en total) | (nuevo) | BR10 (c1dd3f33) |  |
| `pocasRespuestas` | Con menos de 3 respuestas no mostramos el promedio. | (nuevo) | BR3b (65c83be9) |  |
| `conRespuestas` | ƒ ${promedio} · ${n===1?"1 respuesta": | (nuevo) | — |  |
| `pocasPorPregunta` | ƒ Pocas respuestas (${n}) | (nuevo) | BR10 (c1dd3f33) |  |
| `totalRecomendaria` | ƒ En total: 1 respuesta … En total: ${n} respuestas | (nuevo) | BR10 (c1dd3f33) | SR |
| `comentarios` | Comentarios | (nuevo) | BR4 (453941ce) |  |
| `sinComentarios` | Nadie dejó comentarios todavía. | (nuevo) | BR4 (453941ce) |  |
| `anonimo` | Sin nombre | (nuevo) | BR4 (453941ce) |  |
| `cerradas` | ƒ 1 persona cerró la tarjeta sin contestar … ${n} personas cerraron la tarjeta sin contestar | (nuevo) | BR4 (453941ce) |  |
| `momento.segunda_practica` | Después de la 2.ª práctica | (nuevo) | BR4 (453941ce) |  |
| `momento.post_examen` | Después del examen | (nuevo) | BR4 (453941ce) |  |

### `ALUMNOS_DEL_PROGRAMA` (adm)

Se ve en: app/admin/programas/[clave]/alumnos/page.tsx, components/admin/alumnos-del-programa.tsx. 29 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Cómo les va a los alumnos | (nuevo) | BR3 (2269360c) |  |
| `numeros` | De todos, sin nombre | (nuevo) | BR3 (2269360c) |  |
| `entraron` | Entraron | (nuevo) | LS153 (03cf8481) |  |
| `diagnostico` | Hicieron el diagnóstico | (nuevo) | BR3 (2269360c) |  |
| `practicaron` | Practicaron 2 o más veces | (nuevo) | BR3 (2269360c) |  |
| `rindieron` | Rindieron | (nuevo) | BR3 (2269360c) |  |
| `embudo` | ƒ ${aceptaron} de ${entraron} aceptaron compartir su progreso; abajo ves solo a esas personas. | (nuevo) | BR3 (2269360c) |  |
| `soloAceptaron` | ƒ Nadie aceptó compartir todavía: no mostramos más números para no señalar a nadie. … Estos números cuentan solo a la persona que aceptó compartir. … Estos números cuentan solo a las ${aceptaron} personas que aceptaron com | (nuevo) | — |  |
| `soloAceptaronEtiqueta` |  (de los que aceptaron) | (nuevo) | BR3b (65c83be9) | SR |
| `aceptaronNumero` | Aceptaron compartir | (nuevo) | BR3b (65c83be9) |  |
| `detalle` | De los que aceptaron compartir | (nuevo) | BR3 (2269360c) |  |
| `ninguno` | Todavía nadie aceptó compartir su progreso. | (nuevo) | BR3 (2269360c) |  |
| `faltaMigracion` | Falta correr la migración 071 para ver a los alumnos. | (nuevo) | BR3 (2269360c) |  |
| `sinNombre` | Sin nombre | (nuevo) | BR4 (453941ce) |  |
| `columnas.examen` | Examen | (nuevo) | BK3 (17b476d8) |  |
| `columnas.practicas` | Prácticas y trabajos prácticos | (nuevo) | BR10 (c1dd3f33) |  |
| `columnas.progreso` | Progreso | (nuevo) | fix(bd5): «P (0cd290e6) |  |
| `columnas.ultimoUso` | Último uso | (nuevo) | BR3 (2269360c) |  |
| `columnas.resultado` | Resultado del examen | (nuevo) | BR10 (c1dd3f33) |  |
| `sinFecha` | Sin fecha | (nuevo) | BR3 (2269360c) |  |
| `nivel.bien` | Bien | (nuevo) | BI2 (ba55c8d2) |  |
| `nivel.regular` | Regular | (nuevo) | BI2 (ba55c8d2) |  |
| `nivel.flojo` | Flojo | (nuevo) | BG2 (1f626e36) |  |
| `nivel.sin_datos` | Sin datos | (nuevo) | BI2 (ba55c8d2) |  |
| `resultadoValor.aprobo` | Aprobó | (nuevo) | BR3 (2269360c) |  |
| `resultadoValor.sin_respuesta` | Sin respuesta | (nuevo) | LS124a (69956e8f) |  |
| `resultadoValor.todaviaNoRindio` | Todavía no rindió | (nuevo) | BR10 (c1dd3f33) |  |
| `rindieronAclaracion` | «Rindieron» cuenta a todos; el detalle de abajo solo muestra a quienes aceptaron compartir. | (nuevo) | BR10 (c1dd3f33) |  |
| `sinDato` | — | (nuevo) | — |  |

### `CORTAS_REVISADAS`

Se ve en: components/docente/cortas-para-revisar.tsx. 29 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Respuestas cortas para revisar | (nuevo) | BO3b (5d63cd2b) |  |
| `detalle` | La IA corrige las respuestas cortas de tus alumnos. Acá ves lo que decidió y por qué. Si no estás de acuerdo, la cambiás y el intento se recalcula: cuenta para el informe, el diagnóstico y «Cómo le va en cada tema». | (nuevo) | BO3b (5d63cd2b) |  |
| `cuenta` | ƒ 1 espera tu revisión … ${n} esperan tu revisión | (nuevo) | — |  |
| `vacio.titulo` | No hay respuestas cortas para revisar | (nuevo) | BO3b (5d63cd2b) |  |
| `vacio.detalle` | Acá aparecen las respuestas cortas que la IA dio por malas o no pudo corregir, en las tareas que mandaste. | (nuevo) | BO3b (5d63cd2b) |  |
| `noDisponible` | No se pudieron leer las respuestas cortas. Probá de nuevo en un rato. | (nuevo) | BO3b (5d63cd2b) |  |
| `tarea` | ƒ En «${t}» | (nuevo) | — |  |
| `consigna` | Pregunta | (nuevo) | LS85 (1666c73e) |  |
| `respuestaDelAlumno` | Lo que escribió | (nuevo) | BO3b (5d63cd2b) |  |
| `aceptadas` | Lo que se aceptaba | (nuevo) | BO3b (5d63cd2b) |  |
| `laIa` | Lo que dijo la IA | (nuevo) | BO3b (5d63cd2b) |  |
| `iaDijo.bien` | La dio por buena | (nuevo) | BO3b (5d63cd2b) |  |
| `iaDijo.mal` | La dio por mala | (nuevo) | BO3b (5d63cd2b) |  |
| `sinDatoDeLaIa` | No quedó guardado lo que dijo la IA. | (nuevo) | BO3d (89bb3a26) |  |
| `sinMotivo` | El motivo no quedó guardado. | (nuevo) | BO3b (5d63cd2b) |  |
| `sinCorreccionDeLaIa` | La IA no llegó a corregirla: hoy no suma ni resta en la nota. | (nuevo) | BO3b (5d63cd2b) |  |
| `tuCorreccion` | Tu corrección | (nuevo) | BO3b (5d63cd2b) |  |
| `valoraciones.bien` | Bien | (nuevo) | BI2 (ba55c8d2) |  |
| `valoraciones.mal` | Mal | (nuevo) | — |  |
| `valoraciones.parcial` | Parcial | (nuevo) | BO3b (5d63cd2b) |  |
| `parcialAclara` | Parcial cuenta como acierto en la nota. | (nuevo) | BO3b (5d63cd2b) |  |
| `nota` | Nota para el alumno (opcional) | (nuevo) | BO3b (5d63cd2b) |  |
| `notaAyuda` | La ve en su historial, junto a «Revisada por tu profe». | (nuevo) | BO3b (5d63cd2b) |  |
| `guardar` | Guardar revisión | (nuevo) | BO3b (5d63cd2b) |  |
| `guardando` | Guardando… | (nuevo) | LS24 (2d963a28) |  |
| `yaRevisada` | ƒ Revisada por vos: ${v} | (nuevo) | BO3b (5d63cd2b) |  |
| `guardada` | ƒ Listo: el intento de ${alumno} quedó en ${nota}. | (nuevo) | — |  |
| `noSePudo` | No se pudo guardar la revisión. Probá de nuevo. | (nuevo) | BO3b (5d63cd2b) |  |
| `elegiUna` | Elegí Bien, Mal o Parcial. | (nuevo) | BO3b (5d63cd2b) |  |

### `TITULOS`

Se ve en: app/(app)/aulas/page.tsx, app/(app)/autodidacta/layout.tsx (+28). 28 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `hoy` | Hoy | (nuevo) | — |  |
| `alumnos` | Mis alumnos | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `cursos` | Mis cursos | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `materias` | Mis materias | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `tareas` | Mis tareas | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `ficha` | Alumno | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `grupo` | Grupo | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `invitacion` | Invitación | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `progreso` | Mi progreso | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `progresoPorTema` | Mi progreso por tema | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `practicar` | Practicar | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `banco` | Banco | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `traerAlBanco` | Traer al banco | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `calendario` | Calendario | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `importar` | Importar | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `correcciones` | Correcciones | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `diagnostico` | Diagnóstico | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `cargarDiagnostico` | Cargar un diagnóstico | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `revisarTarea` | Revisar una tarea | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `imprimir` | Imprimir | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `consejos` | Consejos | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `reporte` | Tu reporte | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `autodidacta` | Me preparo solo para un examen | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `unirseAUnGrupo` | Unirte a un grupo | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `probar` | Probar sin cuenta | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `ingresar` | Ingresar | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `crearCuenta` | Crear cuenta | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `admin` | Administración | (nuevo) | feat(bd11):  (9c0953aa) |  |

### `BANCO`

Se ve en: app/(app)/teacher/banco/page.tsx, components/docente/banco-con-armado.tsx (+3). 23 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `detalle` | Tus preguntas, sin repetidas. Las que guardás con «Guardar en mi banco» las editás acá. | Todas las preguntas de tus cuestionarios, sin repetidas. Las que guardás con «Guardar en mi banco» aparecen acá y las editás acá. Buscalas y sumalas a una tarea nueva: MaestrIA completa el resto. | BM2c (915b75bc) |  |
| `paraUsarlas` | Para usarlas en una tarea, tildalas y tocá «Armar tarea con estas». | (nuevo) | LS164 (c0918ea3) |  |
| `armarConBanco` | ¿Querés usar preguntas de tu banco? | (nuevo) | BM2k (d4e610e6) |  |
| `elegidas` | ƒ 1 pregunta elegida … ${n} preguntas elegidas | (nuevo) | BO5 (5a90d3db) |  |
| `armarConEstas` | ƒ Armar tarea con estas (${n}) | (nuevo) | BO5 (5a90d3db) |  |
| `quitarSeleccion` | Quitar la selección | (nuevo) | BO5 (5a90d3db) |  |
| `barraAria` | Preguntas elegidas para armar una tarea | (nuevo) | BO5 (5a90d3db) | SR |
| `materiaTitulo` | ¿Para qué materia es la tarea? | (nuevo) | BO5 (5a90d3db) |  |
| `materiaDetalle` | Una tarea es de una sola materia. Elegí cuál y te llevamos a Armar con esas preguntas ya cargadas. | (nuevo) | BO5 (5a90d3db) |  |
| `materiaEtiqueta` | Materia de la tarea | (nuevo) | BO5 (5a90d3db) | SR |
| `materiaElegir` | Elegí una materia | (nuevo) | BO5 (5a90d3db) |  |
| `materiaConPreguntas` | ƒ ${nombre} (${n===1?"1 pregunta": … }) | (nuevo) | — |  |
| `materiaAfuera` | ƒ Una pregunta elegida es de otra materia y no va en esta tarea. … ${n} preguntas elegidas son de otras materias y no van en esta tarea. | (nuevo) | BO5 (5a90d3db) |  |
| `sinMateria` | Las preguntas elegidas no tienen una materia de tus temarios, así que no se pueden llevar a una tarea. | (nuevo) | BO5 (5a90d3db) |  |
| `materiaIr` | Armar la tarea | (nuevo) | BO5 (5a90d3db) |  |
| `materiaCancelar` | Cancelar | (nuevo) | BG2 (1f626e36) |  |
| `llegaron` | ƒ Cargamos ${n} preguntas de tu banco. Podés generar más o mandarlas así. | (nuevo) | — |  |
| `cargamos` | ƒ Cargamos ${n===1?"1 pregunta": … } de tu banco. | (nuevo) | — |  |
| `faltanIA` | ƒ Una tarea lleva al menos ${minimo}: MaestrIA arma las que faltan. | (nuevo) | BO5b (ed0a2eae) |  |
| `llegaronDeMas` | ƒ Elegiste ${pedidas} preguntas y una tarea lleva hasta ${tope}: cargamos las primeras ${tope}. | (nuevo) | BO5b (ed0a2eae) |  |
| `reintentarCarga` | Reintentar | (nuevo) | fix(bd13): « (3188c6a4) |  |
| `tope` | ƒ Una tarea lleva hasta ${n} preguntas. Sacá alguna para elegir otra. | (nuevo) | — |  |
| `llegaronMenos` | ƒ Cargamos ${n} de las ${de} preguntas que elegiste: las otras ya no están en tu banco. | (nuevo) | — |  |
| `noLlegaron` | No pudimos traer las preguntas de tu banco. Volvé al Banco y probá de nuevo. | (nuevo) | BO5 (5a90d3db) |  |

### `AUTODIDACTA_PROGRESO`

Se ve en: components/autodidacta/mensaje-de-progreso.tsx, components/autodidacta/progreso-por-unidad.tsx. 19 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Cómo vas en cada unidad | (nuevo) | BI2 (ba55c8d2) |  |
| `detalle` | Mirá en qué temas ya estás firme y en cuáles conviene practicar. No lleva nota. | (nuevo) | BI2 (ba55c8d2) |  |
| `niveles.bien` | Bien | (nuevo) | BI2 (ba55c8d2) |  |
| `niveles.regular` | Regular | (nuevo) | BI2 (ba55c8d2) |  |
| `niveles.flojo` | Flojo | (nuevo) | BG2 (1f626e36) |  |
| `niveles.sin_datos` | Sin datos | (nuevo) | BI2 (ba55c8d2) |  |
| `ningunoFlojo` | Ningún tema en Flojo por ahora. Seguí practicando desde tu unidad. | (nuevo) | BI7d (bc810e77) |  |
| `practicarTema` | Practicar este tema | (nuevo) | BI2 (ba55c8d2) |  |
| `verOtrosTemas` | ƒ Ver el otro tema … Ver los otros ${n} temas | (nuevo) | LS23 (bd543bfe) |  |
| `practicarTemaDe` | ƒ Practicar este tema: ${tema} | (nuevo) | BI2 (ba55c8d2) |  |
| `sinPracticaGratis` | Ya usaste las prácticas gratis. Con el pase seguís practicando. | (nuevo) | BI2 (ba55c8d2) |  |
| `faltan` | ƒ Te falta 1 respuesta para saber cómo vas … Te faltan ${n} respuestas para saber cómo vas | (nuevo) | — |  |
| `resumen` | ƒ Sin temas … ${bien} de ${total} ${total===1?"tema":"temas"} en Bien | (nuevo) | — |  |
| `resumenSinDatos` | ƒ 1 tema sin datos … ${n} temas sin datos | (nuevo) | BI2 (ba55c8d2) |  |
| `queCambioTitulo` | Qué cambió con tu práctica | (nuevo) | BI2 (ba55c8d2) |  |
| `cambioSube` | ƒ ${tema} pasó de ${de} a ${a} | (nuevo) | — |  |
| `cambioBaja` | ƒ ${tema} bajó de ${de} a ${a}. Con otra práctica lo recuperás. | (nuevo) | — |  |
| `cambioConDatos` | ƒ Ya sabemos cómo vas en ${tema}: ${a} | (nuevo) | — |  |
| `sinCambios` | Tus temas siguen igual. Con un poco más de práctica se nota el cambio. | (nuevo) | BI2 (ba55c8d2) |  |

### `COMPARTIR_PROGRESO`

Se ve en: components/autodidacta/compartir-con-profe.tsx. 17 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Compartir con tu profe | (nuevo) | BR3 (2269360c) |  |
| `estaCompartiendo` | Estás compartiendo tu progreso con el profe que te pasó este link. | (nuevo) | BR3 (2269360c) |  |
| `noEstaCompartiendo` | No estás compartiendo tu progreso. Solo contás en los números, sin tu nombre. | (nuevo) | BR3 (2269360c) |  |
| `queVe` | Le mostramos tu nombre, la fecha de tu examen, cuántas prácticas hiciste, en qué temas vas bien y en cuáles te cuesta (sin notas), cuándo lo usaste por última vez y cómo te fue. | (nuevo) | BR3 (2269360c) |  |
| `noVe` | No ve tus respuestas ni tus preguntas. | (nuevo) | BR3 (2269360c) |  |
| `si` | Sí | (nuevo) | — |  |
| `no` | No | (nuevo) | — |  |
| `grupo` | Compartir con tu profe: sí o no | (nuevo) | BR3 (2269360c) |  |
| `guardando` | Guardando… | (nuevo) | LS24 (2d963a28) |  |
| `avisoSi` | Listo: tu profe ve tu progreso. | (nuevo) | BR3 (2269360c) |  |
| `avisoNo` | Listo: dejaste de compartir. Tu profe ya no ve tu progreso. | (nuevo) | BR12 (fa7432df) |  |
| `programaYaNoEsta` | El programa ya no está; podés dejar de compartir. | (nuevo) | BR3c (0b627ba2) |  |
| `lineaSi` | Compartís tu progreso con tu profe. | (nuevo) | BR8 (dc23fc6e) |  |
| `lineaNo` | No compartís tu progreso con tu profe. | (nuevo) | BR8 (dc23fc6e) |  |
| `cambiar` | Cambiar | (nuevo) | LS24 (844ee127) |  |
| `dejarloAsi` | Dejarlo así | (nuevo) | BR12b (ff6821c5) |  |
| `noSePudo` | No se pudo guardar el cambio. Probá de nuevo. | (nuevo) | BR3 (2269360c) |  |

### `FICHA_ALUMNO`

Se ve en: components/docente/errores-del-alumno.tsx, components/docente/ficha-alumno.tsx (+3). 15 nuevos, 2 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `ultimaPractica` | ƒ Última actividad: ${cuando} | ƒ Última práctica: ${cuando} | — |  |
| `nuncaPractico` | Todavía sin actividad | Todavía no practicó | LS170 (61d9e574) |  |
| `nuncaPracticoCorto` | Nunca | (nuevo) | LS163b (465cd479) |  |
| `prepara` | ƒ Prepara: ${que} | (nuevo) | LS158 (e7dbfe93) |  |
| `preparaEn` | ƒ Prepara en ${materia}: ${que} | (nuevo) | LS158 (e7dbfe93) |  |
| `temas.resumen` | ƒ ${total} ${total===1?"tema":"temas"} … 1 flojo … ${flojos} flojos … 1 dominado … ${dominados} dominados …  ·  | (nuevo) | — |  |
| `temas.mostrarTemas` | Ver cómo le va en cada tema | (nuevo) | LS158 (e7dbfe93) |  |
| `temas.ocultarTemas` | Ocultar los temas | (nuevo) | LS158 (e7dbfe93) |  |
| `temas.verSinDatos` | ƒ Ver el tema sin datos … Ver los ${n} temas sin datos | (nuevo) | BM2e (600c1efa) |  |
| `temas.ocultarSinDatos` | ƒ Ocultar el tema sin datos … Ocultar los ${n} temas sin datos | (nuevo) | BM2e (600c1efa) |  |
| `temas.sinDatosTodos` | Todavía ningún tema tiene datos suficientes. | (nuevo) | BM2e (600c1efa) |  |
| `errores.veces` | ƒ ${n} veces | (nuevo) | BD15 (d3d2c112) |  |
| `planilla.detalleAgrupado` | Una fila por tarea, con su último intento. | (nuevo) | BM2e (600c1efa) |  |
| `planilla.intentos` | ƒ ${n} intentos | (nuevo) | BM2e (600c1efa) |  |
| `planilla.verTodo` | ƒ Ver todo (${n} intentos) | (nuevo) | BM2e (600c1efa) |  |
| `planilla.verAgrupado` | Ver una fila por tarea | (nuevo) | BM2e (600c1efa) |  |
| `planilla.cuantosTemas` | ƒ 1 tema … ${n} temas | (nuevo) | fix(bd8): Ar (8fae63e9) |  |

### `MENSAJE_DE_PROGRESO`

Se ve en: app/(app)/autodidacta/[id]/page.tsx, components/autodidacta/mensaje-de-progreso.tsx. 17 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Lo que se movió con tu práctica | (nuevo) | BK4 (e92f5067) |  |
| `primera` | Es tu primera práctica de esta materia, así que todavía no hay con qué comparar. Con las próximas vas a ver qué se mueve. | (nuevo) | BK4 (e92f5067) |  |
| `subio` | ƒ ${tema} subió a ${nivel}. | (nuevo) | — |  |
| `bajo` | ƒ ${tema} bajó un nivel. Pasa cuando un tema todavía no está firme: con otra práctica se recupera. | (nuevo) | — |  |
| `igual` | Todavía no se movió ningún tema. Es normal: el cambio aparece después de varias prácticas. | (nuevo) | BK4 (e92f5067) |  |
| `sigueCostando` | Lo que más te cuesta todavía: | (nuevo) | BK4 (e92f5067) |  |
| `yNMas` | ƒ y 1 tema más … y ${n} temas más | (nuevo) | — |  |
| `yNSubieronMas` | ƒ y 1 tema más subió de nivel. … y ${n} temas más subieron de nivel. | (nuevo) | — |  |
| `yNBajaronMas` | ƒ y 1 tema más bajó un nivel. … y ${n} temas más bajaron un nivel. | (nuevo) | — |  |
| `ningunoCuesta` | Ningún tema aparece como flojo por ahora. | (nuevo) | BK4 (e92f5067) |  |
| `queConviene` | Lo que conviene ahora | (nuevo) | BK4 (e92f5067) |  |
| `poco` | Falta poco para tu examen: un simulacro te muestra cómo venís. | (nuevo) | BK4 (e92f5067) |  |
| `practicar` | ƒ Practicar ${tema} | (nuevo) | BK4 (e92f5067) |  |
| `simulacro` | Hacer el simulacro | (nuevo) | BK3 (17b476d8) |  |
| `plan` | Volver a mi plan | (nuevo) | BK4 (e92f5067) |  |
| `temaNoEncontrado` | No encontramos ese tema en tu materia. Elegilo desde «Practicá lo que quieras». | (nuevo) | BK4 (5e766a67) |  |
| `sinPracticas` | ƒ Ya usaste las prácticas gratis, así que no pudimos armar la práctica de ${tema}. Con el pase seguís practicando. | (nuevo) | — |  |

### `ENCUESTA`

Se ve en: components/autodidacta/encuesta.tsx. 16 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `cerrar` | Ahora no | (nuevo) | BR4 (453941ce) |  |
| `enviar` | Enviar | (nuevo) | BR4 (453941ce) |  |
| `enviando` | Enviando… | (nuevo) | BR4 (453941ce) |  |
| `gracias` | Gracias por contarnos. | (nuevo) | BR4 (453941ce) |  |
| `cerrada` | Listo, no te lo volvemos a preguntar. | (nuevo) | BR4b (be873abc) |  |
| `noSePudo` | No se pudo guardar tu respuesta. Probá de nuevo. | (nuevo) | BR4 (453941ce) |  |
| `puntajeAyuda` | 1 = poco · 5 = mucho | (nuevo) | BR12 (fa7432df) |  |
| `puntaje` | ƒ 1 de 5 … ${n} de 5 | (nuevo) | BR4 (453941ce) |  |
| `comentarioEtiqueta` | Si querés, contanos más (opcional) | (nuevo) | BR4 (453941ce) | SR |
| `segundaPractica.titulo` | ¿Te sirvieron estas prácticas? | (nuevo) | BR12 (fa7432df) |  |
| `segundaPractica.cambiarias` | ¿Qué cambiarías? (opcional) | (nuevo) | BR4 (453941ce) | SR |
| `segundaPractica.recomendarias` | ¿Recomendarías MaestrIA a un compañero? | (nuevo) | BR12 (fa7432df) | SR |
| `segundaPractica.opciones.si` | Sí | (nuevo) | — |  |
| `segundaPractica.opciones.tal_vez` | Tal vez | (nuevo) | BR4 (453941ce) |  |
| `segundaPractica.opciones.no` | No | (nuevo) | — |  |
| `postExamen.titulo` | ¿MaestrIA te ayudó a prepararte? | (nuevo) | BR4 (453941ce) |  |

### `MI_PROGRESO`

Se ve en: app/(app)/history/historial-cliente.tsx, components/alumno/progreso/detalle-del-intento.tsx (+7). 14 nuevos, 2 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `cuestionarios` | Intentos con nota | Cuestionarios | LS37 (f7119185) |  |
| `filtroModo` | Tipo de ejercicio | Tipo de preguntas | LS15 (5c9d773a) |  |
| `revisadaPorTuProfe` | Revisada por tu profe | (nuevo) | BO3b (5d63cd2b) |  |
| `revisadaValoracion.bien` | Bien | (nuevo) | BI2 (ba55c8d2) |  |
| `revisadaValoracion.mal` | Mal | (nuevo) | — |  |
| `revisadaValoracion.parcial` | Parcial | (nuevo) | BO3b (5d63cd2b) |  |
| `practicasHechas` | Prácticas hechas | (nuevo) | BK7 (27357367) |  |
| `filtroActivo` | ƒ Materia: ${materia} | (nuevo) | BE6 (2e8c165b) |  |
| `quitarFiltro` | Quitar filtro | (nuevo) | BE6 (2e8c165b) |  |
| `vacio.detalleSoloMaterias` | Acá queda lo que vas resolviendo, con cuántas respondiste bien en cada práctica, para que veas qué te conviene reforzar. | (nuevo) | BK7 (27357367) |  |
| `verAnteriores` | Ver intentos anteriores | (nuevo) | LS58 (a24d695e) |  |
| `buscandoAnteriores` | Buscando… | (nuevo) | LS58 (a24d695e) |  |
| `noSePudieronTraer` | No pudimos traer los intentos anteriores. Probá de nuevo. | (nuevo) | LS58 (a24d695e) |  |
| `tips.tocarParaVer` | Tocá para ver el tip | (nuevo) | LS93 (2f2ce30b) |  |
| `tips.tocarParaVolver` | Tocá para volver | (nuevo) | LS93 (2f2ce30b) |  |
| `tips.materiaGeneral` | General | (nuevo) | LS93 (2f2ce30b) |  |

### `AREA_DE_LA_MATERIA`

Se ve en: components/docente/area-de-la-materia.tsx, components/docente/mis-materias.tsx (+1). 8 nuevos, 6 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `renglon` | ƒ ${queMateria}: las preguntas de práctica van a ${accion}. | ƒ Área: ${area} · las preguntas prácticas van a ser ${practicas} | — |  |
| `nosParece` | ƒ Nos parece que ${queMateria.charAt(0).toLowerCase()}${queMateria.slice(1)}: las preguntas de práctica van a ${accion}. | ƒ Nos parece que es ${area} · las preguntas prácticas van a ser ${practicas} | — |  |
| `cambiar` | Cambiar de materia | Cambiar | LS12 (9578bc47) |  |
| `cambiarArea` | Cambiar de materia (elegí el tipo) | Cambiar el área de la materia | LS217c (118613c9) |  |
| `elegirArea` | ¿De qué tipo es esta materia? | Área de la materia | LS12 (9578bc47) |  |
| `cambiarCaracter` | ƒ ${actual}: ${unidad}. Cambiar cómo se evalúa | ƒ ${unidad}: ${actual}. Cambiar cómo se evalúa | — |  |
| `esUnaMateriaDe` | ƒ Es una materia de ${area} | (nuevo) | LS2 (6e32e270) |  |
| `esUnaMateriaDeOtroTipo` | Es una materia de otro tipo | (nuevo) | LS2 (6e32e270) |  |
| `complejidad.basic` | Básica | (nuevo) | LS12 (9578bc47) |  |
| `complejidad.intermedi` | Intermedia | (nuevo) | LS12 (9578bc47) |  |
| `complejidad.avanzad` | Avanzada | (nuevo) | LS12 (9578bc47) |  |
| `complejidad.alt` | Avanzada | (nuevo) | LS12 (9578bc47) | SR |
| `complejidad.baj` | Básica | (nuevo) | LS12 (9578bc47) |  |
| `complejidad.medi` | Intermedia | (nuevo) | LS12 (9578bc47) |  |

### `INICIO_DOCENTE`

Se ve en: components/docente/inicio-del-docente.tsx, lib/inicio-docente.ts. 14 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `entregaron.uno` | ƒ ${a} entregó la tarea esta semana. | (nuevo) | — |  |
| `entregaron.dos` | ƒ ${a} y ${b} entregaron la tarea esta semana. | (nuevo) | BF5 (8981fd21) |  |
| `entregaron.varios` | ƒ ${a}, ${b} y ${mas} más entregaron la tarea esta semana. | (nuevo) | — |  |
| `entregaron.muchos` | ƒ ${n} alumnos entregaron la tarea esta semana. | (nuevo) | BF5 (8981fd21) |  |
| `entregaron.etiqueta` | Ver quién entregó la tarea esta semana | (nuevo) | BF5 (8981fd21) | SR |
| `corregir.texto` | ƒ 1 respuesta larga para corregir. … ${n} respuestas largas para corregir. | (nuevo) | BM2a (bcd7df61) |  |
| `corregir.boton` | Corregir | (nuevo) | BI3 (be093a42) |  |
| `corregir.etiqueta` | ƒ Corregir la respuesta larga que espera … Corregir las ${n} respuestas largas que esperan | (nuevo) | BM2a (bcd7df61) | SR |
| `revisarCortas.texto` | ƒ 1 respuesta corta para revisar. … ${n} respuestas cortas para revisar. | (nuevo) | BO3b (5d63cd2b) |  |
| `revisarCortas.boton` | Revisar | (nuevo) | feat(bd11):  (9c0953aa) |  |
| `revisarCortas.etiqueta` | ƒ Revisar la respuesta corta que corrigió la IA … Revisar las ${n} respuestas cortas que corrigió la IA | (nuevo) | — | SR |
| `rindiendo.texto` | ƒ 1 alumno rindiendo ahora. … ${n} alumnos rindiendo ahora. | (nuevo) | LS5 (0ce6bcc2) |  |
| `rindiendo.boton` | Ver en vivo | (nuevo) | LS5 (0ce6bcc2) |  |
| `rindiendo.etiqueta` | ƒ Ver en vivo al alumno que está rindiendo … Ver en vivo a los ${n} alumnos que están rindiendo | (nuevo) | — | SR |

### `EMBUDO_FILTRO` (adm)

Se ve en: app/admin/embudo/page.tsx. 13 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Filtrar por campaña y anuncio | (nuevo) | BF3 (c68a0626) |  |
| `detalle` | Muestra sólo a los docentes que llegaron con esa campaña (utm_campaign) y ese anuncio (utm_content). Los datos de «Criterio de verificación» y de «Anuncios de Meta» no se filtran. | (nuevo) | BF3 (c68a0626) |  |
| `campana` | Campaña | (nuevo) | BF3 (c68a0626) |  |
| `anuncio` | Anuncio | (nuevo) | BF3 (c68a0626) | SR |
| `todas` | Todas | (nuevo) | BF3 (c68a0626) |  |
| `todos` | Todos | (nuevo) | BF3 (c68a0626) |  |
| `aplicar` | Filtrar | (nuevo) | BF3 (c68a0626) |  |
| `quitar` | Quitar el filtro | (nuevo) | BF3 (c68a0626) |  |
| `activo` | ƒ Mostrando sólo ${[campana? … :null,anuncio? … :null].filter(Boolean).join(" y ")}. | (nuevo) | — |  |
| `sinLa064` | Todavía no hay hitos guardados (falta la migración 064): no se puede filtrar. | (nuevo) | BF3 (c68a0626) |  |
| `sinLa067` | Falta la migración 067: por ahora sólo se filtra por campaña, no por anuncio. | (nuevo) | BF3 (c68a0626) |  |
| `sinCampanas` | Todavía no se registró nadie con una campaña. | (nuevo) | BF3 (c68a0626) |  |
| `sinResultados` | Nadie que se haya registrado con ese filtro. | (nuevo) | BF3 (c68a0626) |  |

### `RESULTADOS`

Se ve en: components/alumno/progreso/detalle-del-intento.tsx, components/alumno/progreso/intento-del-historial.tsx (+2). 13 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `practica.insignia` | Práctica terminada | (nuevo) | BE2 (4a143513) |  |
| `practica.enRevision` | Tus respuestas van a revisión | (nuevo) | BE2 (b090a3b4) |  |
| `practica.bien` | ƒ ${correctas} de ${corregidas} bien | (nuevo) | BE2 (4a143513) |  |
| `practica.titulo` | ƒ Muy bien hecho … Buen trabajo … Seguís aprendiendo … Seguí practicando | (nuevo) | — |  |
| `practica.subtitulo` | ƒ Estás aprendiendo muchísimo. Mirá los detalles para seguir mejorando. … Mirá los detalles para afianzar lo que ya sabés. … Cada error te enseña algo. Mirá las pistas de abajo y probá de nuevo. … Repasá lo que te costó y  | (nuevo) | — |  |
| `autodidacta.diagnostico.insignia` | Diagnóstico terminado | (nuevo) | BK5a (fbdcf900) |  |
| `autodidacta.diagnostico.titulo` | Ya armamos tu plan | (nuevo) | BK5a (fbdcf900) |  |
| `autodidacta.diagnostico.subtitulo` | Mirá en qué temas ya estás firme y cuáles conviene reforzar. | (nuevo) | BK5a (fbdcf900) |  |
| `autodidacta.simulacro.insignia` | Simulacro terminado | (nuevo) | BK5a (fbdcf900) |  |
| `autodidacta.simulacro.titulo` | Así venís | (nuevo) | BK5a (fbdcf900) |  |
| `autodidacta.simulacro.subtitulo` | Repasá lo que te costó antes del examen: ahí vas a ganar más. | (nuevo) | BK5a (fbdcf900) |  |
| `tituloIncorrectas` | Respuestas incorrectas | (nuevo) | BE6 (16c4e85d) |  |
| `tituloParaRepasar` | Para repasar | (nuevo) | BE6 (16c4e85d) |  |

### `TOPES_POR_PLAN` (adm)

Se ve en: components/admin/topes-por-plan.tsx. 12 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Topes por plan (observación) | (nuevo) | BG1 (d4efdcf6) |  |
| `detalle` | Cuántos docentes pasarían cada tope propuesto. Sólo se mide: no se bloquea a nadie. Los números de los topes son provisorios. | (nuevo) | BG1 (d4efdcf6) |  |
| `vacio` | Todavía no hay consumo en este período. | (nuevo) | BG1 (d4efdcf6) |  |
| `ventanas.dias7` | Últimos 7 días | (nuevo) | BG1 (d4efdcf6) |  |
| `ventanas.dias28` | Últimos 28 días | (nuevo) | BG1 (d4efdcf6) |  |
| `columnas.plan` | Plan | (nuevo) | BG1 (d4efdcf6) |  |
| `columnas.uso` | Uso | (nuevo) | — |  |
| `columnas.activos` | Docentes activos | (nuevo) | BG1 (d4efdcf6) |  |
| `columnas.pasarian` | Pasarían el tope | (nuevo) | BG1 (d4efdcf6) | SR |
| `plan.gratis` | Gratis | (nuevo) | BG1 (d4efdcf6) |  |
| `plan.pago` | Pago | (nuevo) | BG1 (d4efdcf6) |  |
| `usoTotal` | Todos los usos | (nuevo) | BG1 (d4efdcf6) |  |

### `MIS_TAREAS_ALUMNO`

Se ve en: components/alumno/aviso-de-armado.tsx, components/alumno/mis-aulas.tsx (+4). 9 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `secciones.practicarDetalle` | Elegí un tema para practicar. Un clic y empezás, sin nota. | Temas que abrió tu profe. Entrá cuando quieras: cada vez hay preguntas nuevas y no cuenta para tu nota. | LS4 (bb63d671) |  |
| `conMaterias.titulo` | Tus materias para el examen están en Mis materias | (nuevo) | LS25 (4eaaea0a) |  |
| `conMaterias.detalle` | Ahí tenés el plan y la práctica de cada una. Esta pantalla es para las tareas de un profe. | (nuevo) | LS25 (4eaaea0a) |  |
| `conMaterias.accion` | Ir a Mis materias | (nuevo) | LS25 (4eaaea0a) |  |
| `seCerro` | ƒ Se cerró el ${fecha} | (nuevo) | — |  |
| `hechaAntesDeCerrar` | ƒ la hiciste ${veces} ${veces===1?"vez":"veces"} | (nuevo) | — |  |
| `secciones.practicarTemaSolo` | ƒ ${tema}: practicar | (nuevo) | LS217b (95986fdc) |  |
| `secciones.armandoAviso` | ƒ Armando tus ${n} preguntas y revisando que las respuestas estén bien. Tarda unos segundos. | (nuevo) | — |  |
| `secciones.llegaronMenos` | ƒ Te armamos ${n} preguntas de ${pedidas}: las demás no pasaron la revisión. | (nuevo) | — |  |
| `secciones.ningunaBuena` | No pudimos armar preguntas buenas para este tema. Probá con otro o de nuevo en un rato. | (nuevo) | BE6 (16c4e85d) |  |

### `ETIQUETAS_ACCESIBLES`

Se ve en: app/(entrada)/sign-in/dev/page.tsx, app/(publica)/ayuda/page.tsx (+7). 9 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `irAlInicio` | MaestrIA, ir al inicio | (nuevo) | LS201 (ab1355f2) | SR |
| `logo` | MaestrIA | (nuevo) | feat(bd11):  (9c0953aa) | SR |
| `cuentaVerificada` | Cuenta verificada | (nuevo) | LS201 (ab1355f2) | SR |
| `descripcionDelProblema` | Descripción del problema | (nuevo) | LS201 (ab1355f2) | SR |
| `legales` | Legales | (nuevo) | LS201 (ab1355f2) | SR |
| `filtrarPorRol` | Filtrar por rol | (nuevo) | LS201 (ab1355f2) | SR |
| `aciertos` | ƒ ${porcentaje}% de aciertos | (nuevo) | — | SR |
| `opcion.marcarCorrecta` | ƒ Marcar la opción ${letra} como correcta | (nuevo) | — | SR |
| `opcion.texto` | ƒ Texto de la opción ${letra} | (nuevo) | — | SR |

### `MENSAJES_WHATSAPP`

Se ve en: components/docente/boton-whatsapp.tsx, components/docente/contar-como-le-fue.tsx (+4). 9 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `acertaste` | ƒ hiciste la tarea de ${materia}: acertaste ${correctas} de ${total}. | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.titulo` | Contarle cómo le fue | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.detalle` | Lo podés editar antes de mandarlo. Nada se manda solo. | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.mensaje` | Mensaje para WhatsApp | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.copiar` | Copiar | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.copiado` | Copiado | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.abrir` | Abrir WhatsApp | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.noSeCopio` | No pudimos copiarlo. Seleccioná el texto y copialo a mano. | (nuevo) | BM2b (b01bca40) | WA |
| `dialogo.cerrar` | Cerrar | (nuevo) | BM2b (b01bca40) | WA |

### `ADMIN` (adm)

Se ve en: app/(app)/teacher/diagnostico/page.tsx, app/admin/docentes/[id]/page.tsx (+10). 6 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `botonEtiqueta` | Admin: panel de administrador | Panel de administrador | LS195 (acabffd3) | SR |
| `logoEtiqueta` | MaestrIA: panel de administrador | (nuevo) | LS215 (ce0a3a46) | SR |
| `hayMasSecciones` | Hay más secciones a la derecha | (nuevo) | BR11c (a19c73d6) |  |
| `secciones.programas` | Programas | (nuevo) | BR1a (de81527d) |  |
| `secciones.opiniones` | Opiniones | (nuevo) | BR4 (453941ce) |  |
| `tarjetas.programas` | Cargar, revisar y publicar programas para compartir | (nuevo) | BR1a (de81527d) |  |
| `tarjetas.opiniones` | Lo que opinan los alumnos que se preparan por su cuenta | (nuevo) | BR14b (69e3b390) |  |

### `LECTURA_DE_PROGRAMA`

Se ve en: app/api/curriculum/parse-program/route.ts, app/api/teacher/programs/extract/route.ts (+2). 7 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `noSePudoLeer` | No pudimos leer este archivo. Probá con un PDF con texto o pegá los temas. | (nuevo) | BK1 (adbad40a) |  |
| `indicacionSuperior` | Ingresá la carrera y subí el programa de la materia: PDF, Word o una imagen (JPG, PNG o WEBP). | (nuevo) | BK1 (963790e2) |  |
| `etiquetaSuperior` | Programa de la materia (PDF, Word o imagen JPG, PNG o WEBP) | (nuevo) | BK1 (963790e2) | SR |
| `botonSuperior` | Subir programa (PDF, Word o imagen) | (nuevo) | BK1 (963790e2) |  |
| `tipoNoAceptado` | Solo se aceptan PDF, Word (DOCX y DOC) o imágenes JPG, PNG o WEBP. | (nuevo) | BK1 (963790e2) |  |
| `fotoDeIphone` | Si es una foto de iPhone, sacala en JPG o mandá una captura. | (nuevo) | BK1 (963790e2) |  |
| `archivoNoCoincide` | El archivo no parece ser del tipo que dice su nombre. Probá con el original o con otro archivo. | (nuevo) | BK1 (963790e2) |  |

### `PAGAR`

Se ve en: app/(publica)/precios/gracias/page.tsx, app/(publica)/precios/pagar/page.tsx (+6). 7 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `declaracionAdulto` | Soy mayor de 18 o un adulto responsable paga. | (nuevo) | BO2 (2bb5b5c5) |  |
| `declaracionFalta` | Tildá la declaración para poder pagar. | (nuevo) | BO2 (2bb5b5c5) |  |
| `canje.regalado` | Tu código cubre todo el pase: no hay nada que pagar. | (nuevo) | BI4 (c08e26bf) |  |
| `canje.activar` | Activar mi pase | (nuevo) | BI4 (c08e26bf) |  |
| `canje.activando` | Activando… | (nuevo) | BI4 (c08e26bf) |  |
| `canje.otraMateria` | Ya usaste este código para otra materia. Con el pase seguís en esta. | (nuevo) | BI4 (98961e20) |  |
| `canje.noSePuedeCanjear` | Por ahora no podemos activar el pase con este código. Escribinos y lo resolvemos. | (nuevo) | BI7b (7f73591e) |  |

### `SESION_VENCIDA`

Se ve en: components/sistema/aviso-sesion-vencida.tsx, lib/pedir-json.ts. 7 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `etiqueta` | Sesión | (nuevo) | BJ5 (f7fdb582) | SR |
| `titulo` | Tu sesión venció | (nuevo) | BJ5 (f7fdb582) |  |
| `detalle` | Volvé a entrar para seguir. Lo que ya guardaste no se pierde. | (nuevo) | BJ5 (f7fdb582) |  |
| `accion` | Volver a entrar | (nuevo) | BJ5 (f7fdb582) |  |
| `tituloInvitado` | Tu sesión venció | (nuevo) | BJ5 (f7fdb582) |  |
| `detalleInvitado` | Volvé a entrar con tu nombre para seguir. | (nuevo) | BJ5 (f7fdb582) |  |
| `accionInvitado` | Entrar con mi nombre | (nuevo) | BJ5 (f7fdb582) |  |

### `REVISA_Y_APROBA`

Se ve en: app/api/teacher/classrooms/[id]/assignments/route.ts, components/docente/falta-aprobar.tsx (+3). 5 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `aprobarEtiqueta` | ƒ Aprobada: pregunta ${n} … Aprobar la pregunta ${n} | ƒ Aprobar la pregunta ${n} | — | SR |
| `quitarEtiqueta` | ƒ Quitar la pregunta ${n} | (nuevo) | LS195 (acabffd3) | SR |
| `terminarEdicionEtiqueta` | Listo: terminar edición | (nuevo) | LS195 (acabffd3) | SR |
| `editarEtiqueta` | Editar pregunta | (nuevo) | LS201 (ab1355f2) | SR |
| `regenerarEtiqueta` | Regenerar pregunta | (nuevo) | LS201 (ab1355f2) | SR |
| `noSeManda` | Antes de mandarla, revisala y aprobala. | (nuevo) | LS229c (788aa48f) |  |

### `TOPES_DOCENTE_TEXTOS` (adm)

Se ve en: lib/topes-docente.ts. 6 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `preguntas` | ƒ Un cuestionario lleva hasta ${max} preguntas. | (nuevo) | LS273 (289a1644) |  |
| `titulo` | ƒ El título puede tener hasta ${max} caracteres. | (nuevo) | — |  |
| `temas` | ƒ Elegí hasta ${max} temas. | (nuevo) | — |  |
| `nombreDeMateria` | ƒ El nombre de la materia puede tener hasta ${max} caracteres. | (nuevo) | LS273 (289a1644) |  |
| `unidades` | ƒ Una materia lleva hasta ${max} unidades. | (nuevo) | LS273 (289a1644) |  |
| `peso` | Lo que querés guardar pesa demasiado. Probá con menos contenido. | (nuevo) | LS273 (289a1644) |  |

### `WIZARD_TEMARIO`

Se ve en: components/teacher-subject-wizard.tsx, components/temario/panel-temario.tsx (+6). 3 nuevos, 3 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `plan.todoElEje` | Sumar toda la unidad | Todo el eje | BM2f (c9e6e687) |  |
| `plan.elegiste` | ƒ Elegiste ${materia}: tocá "Sumar toda la unidad" para sumar sus temas. | ƒ Elegiste ${materia}: tocá "Todo el eje" para sumar sus temas. | — |  |
| `plan.unidadDelEje` | ƒ Sumar toda la unidad: ${eje} | ƒ Crear una unidad con todos los temas de ${eje} | BM2f (a6c7dc25) |  |
| `pasoDe` | ƒ Paso ${actual} de ${total} · ${nombre} | (nuevo) | — |  |
| `tuTemario` | ƒ Tu temario: ${unidades} ${unidades===1?"unidad":"unidades"} · ${temas} ${temas===1?"tema":"temas"} | (nuevo) | — |  |
| `panel.vacioConPlanAbierto` | Todavía no armaste unidades. Elegí temas del plan oficial o agregá temas personalizados. | (nuevo) | BM2j (8f3bace5) |  |

### `BUSCADOR_DE_LA_BARRA`

Se ve en: components/caparazon/buscador-de-la-barra.tsx, lib/buscador-de-la-barra.ts. 4 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | ¿Qué querés hacer? | Buscar | BD15 (d3d2c112) |  |
| `detalle.leerGuia` | Leer la guía | (nuevo) | fix(bd12): s (e5ad881f) |  |
| `buscandoLaRespuesta` | Buscando la respuesta… | (nuevo) | LS124a (f7152b33) |  |
| `respuestaLista` | Ya tenés la respuesta, justo debajo del campo. | (nuevo) | LS124a (f7152b33) |  |
| `sinRespuestaLista` | Te dejé un mensaje justo debajo del campo. | (nuevo) | LS124a (69956e8f) |  |

### `COMPARTIR`

Se ve en: app/(entrada)/profes/opengraph-image.tsx, app/(entrada)/profes/twitter-image.tsx (+3). 5 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `lema` | Tareas y práctica para cualquier materia | (nuevo) | BF1 (1d58f344) |  |
| `profes.titular` | ƒ Empezá gratis con ${cupoGratis} alumnos | (nuevo) | — |  |
| `profes.bajada` | Subís tu programa, MaestrIA arma la práctica y nada le llega a tu alumno sin tu OK. | (nuevo) | BF1 (1d58f344) |  |
| `precios.titular` | Precios de MaestrIA | (nuevo) | BF1 (1d58f344) |  |
| `precios.bajada` | Empezás gratis y pagás por bloques de alumnos. | (nuevo) | BF1 (1d58f344) |  |

### `INFORME_FAMILIA`

Se ve en: app/(entrada)/informe/[token]/imprimir-informe.tsx, app/(entrada)/informe/[token]/page.tsx (+1). 4 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `creadoEl` | ƒ creado el ${fecha}${hora? … :""} | ƒ creado el ${fecha} | — |  |
| `recienArmado` | recién armado | (nuevo) | BM2k (d4e610e6) |  |
| `confirmarCierre.pregunta` | Todavía no copiaste el link. Si cerrás, vas a tener que armar otro. | (nuevo) | BM2b (b01bca40) |  |
| `confirmarCierre.copiar` | Copiar el link | (nuevo) | BM2b (b01bca40) |  |
| `confirmarCierre.cerrarIgual` | Cerrar igual | (nuevo) | BM2b (b01bca40) |  |

### `PAGINA_DEL_GRUPO`

Se ve en: components/docente/grupo/aviso-de-invitados.tsx, components/docente/grupo/controles-de-planilla.tsx (+12). 1 nuevos, 4 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `planilla.promedio` | Nota de tareas (de 10) | Nota de tareas | fix(bd1): «L (a4ce5f04) |  |
| `planilla.mejor` | Mejor nota (de 10) | Mejor nota | fix(bd1): «L (a4ce5f04) |  |
| `planilla.ordenarPor` | ƒ ${columna}: ordenar | ƒ Ordenar por ${columna} | LS217b (95986fdc) |  |
| `tareas.planilla.nota` | Mejor nota (de 10) | Mejor nota | fix(bd1): «L (a4ce5f04) |  |
| `tareas.enVivo.buscandoAlumno` | Buscando al alumno que está rindiendo… | (nuevo) | LS13 (dbe28583) |  |

### `TITULOS_PESTANAS_DEL_GRUPO`

Se ve en: lib/titulos.ts. 5 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `alumnos` | Alumnos | (nuevo) | BG2 (1f626e36) |  |
| `tareas` | Tareas | (nuevo) | BF1 (1d58f344) |  |
| `temas` | Temas | (nuevo) | BG2 (1f626e36) |  |
| `diagnosticos` | Diagnósticos | (nuevo) | BD15 (d3d2c112) |  |
| `practica` | Práctica | (nuevo) | BE2 (4a143513) |  |

### `ERRORES_DE_RUTA`

Se ve en: app/api/quiz/grade-short-answer/route.ts, app/api/quiz/revancha/route.ts (+1). 4 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `generico` | Algo salió mal de nuestro lado. Probá de nuevo en un momento. | (nuevo) | BL2 (38ccff4a) |  |
| `corregir` | No se pudo corregir la respuesta | (nuevo) | BL2 (38ccff4a) |  |
| `revancha` | Error al generar pregunta de revancha | (nuevo) | BL2 (38ccff4a) |  |
| `apunte` | Error al guardar apunte | (nuevo) | BL2 (38ccff4a) |  |

### `ESTA_SEMANA`

Se ve en: components/docente/esta-semana.tsx, lib/esta-semana.ts. 4 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `nadiePractico.entraron.uno` | Tu alumno ya entró, pero todavía no practicó. ¿Se lo recordás? | (nuevo) | LS153 (03cf8481) |  |
| `nadiePractico.entraron.varios` | ƒ Tus ${n} alumnos ya entraron, pero nadie practicó todavía. ¿Se lo recordás? | (nuevo) | — |  |
| `nadiePractico.algunosSinEntrar` | ƒ Nadie practicó todavía: ${sinEntrar===1?"1 de tus": … } ${total} alumnos todavía no ${sinEntrar===1?"entró":"entraron"}. | (nuevo) | — |  |
| `recordar` | Copiar el recordatorio para WhatsApp | (nuevo) | LS153 (03cf8481) |  |

### `MODALIDAD`

Se ve en: components/docente/como-das-clases.tsx, components/docente/grupo/crear-grupo.tsx (+1). 4 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `lasDos.titulo` | Las dos | (nuevo) | BJ1 (7672a3c1) |  |
| `lasDos.detalle` | Algunos alumnos particulares y también un curso. | (nuevo) | BJ1 (7672a3c1) |  |
| `dialogo.queCambia.lasDos` | Las dos: el plan gratis es 2 alumnos particulares y 1 curso de hasta 35. Vas a ver alumnos y cursos en “Hoy”. | (nuevo) | BJ9 (5cdd523f) |  |
| `dialogo.seGuardaEnEsteDispositivo` | La vista de alumnos y cursos juntos se guarda en este dispositivo. | (nuevo) | BJ9 (5cdd523f) |  |

### `NO_ENCONTRADA`

Se ve en: app/not-found.tsx, components/layout/pagina-no-encontrada.tsx. 4 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | No encontramos esta página | (nuevo) | feat(bd10):  (e11692d6) |  |
| `detalle` | Puede que el enlace esté mal escrito o que la página ya no exista. Volvé al inicio y seguí desde ahí. | (nuevo) | feat(bd10):  (e11692d6) |  |
| `irAlInicio` | Ir al inicio | (nuevo) | feat(bd10):  (e11692d6) |  |
| `tituloPestana` | Página no encontrada | (nuevo) | feat(bd10):  (e11692d6) |  |

### `REGIONES`

Se ve en: components/classroom-student-dialog.tsx, components/explicacion-markdown.tsx (+1). 4 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `intentosDelAlumno` | Cuestionarios que resolvió | (nuevo) | LS202 (687873d1) |  |
| `cursosDeLaInstitucion` | Cursos de la institución | (nuevo) | BG4 (4e27dee0) |  |
| `codigoDeLaExplicacion` | Código | (nuevo) | LS85d (e39e2423) |  |
| `formulaDeLaExplicacion` | Fórmula | (nuevo) | LS202 (687873d1) |  |

### `REVISAR_CUESTIONARIO`

Se ve en: components/docente/revisar-cuestionario.tsx, components/docente/revision-en-vivo.tsx (+3). 4 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `abriendo` | Abriendo la revisión… | (nuevo) | LS87b (fd97fa3e) |  |
| `nombreDeLaTarea` | Nombre de la tarea (opcional) | (nuevo) | BM2f (c9e6e687) |  |
| `nombreDeLaTareaAyuda` | Si lo dejás vacío, usamos el sugerido. | (nuevo) | BM2f (c9e6e687) |  |
| `tipoPrincipalGenerico` | preguntas | (nuevo) | BE6 (16c4e85d) |  |

### `CARGA_FALLIDA`

Se ve en: components/carga-fallida.tsx. 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | ƒ No pudimos cargar ${que}. | (nuevo) | LS89 (ebd9470c) |  |
| `detalle` | No es que no haya nada cargado: falló la consulta. Probá de nuevo en unos instantes; si sigue igual, avisá con este detalle. | (nuevo) | LS89 (ebd9470c) |  |
| `reintentar` | Reintentar | (nuevo) | fix(bd13): « (3188c6a4) |  |

### `DIAGNOSTICO`

Se ve en: app/api/teacher/diagnosticos/route.ts, components/docente/armar-diagnostico.tsx (+4). 2 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `dialogo.hastaEsteTemaAria` | ƒ Hasta este tema: ${tema}. Tildar lo anterior y destildar lo que sigue | ƒ Hasta ${tema}: tildar lo anterior y destildar lo que sigue | LS217 (dcdeb21d) | SR |
| `queCargamos` | el diagnóstico | (nuevo) | LS22 (8c4ebc0f) |  |
| `dialogo.tardaHasta` | Suele tardar hasta 1 minuto | (nuevo) | BM2h (8d5f1d2a) |  |

### `DIAGNOSTICO_DEL_CURSO`

Se ve en: app/(app)/teacher/diagnostico/vista.tsx. 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `queReporte` | el reporte | (nuevo) | LS76b (291017e4) |  |
| `noSePudoCargar` | No se pudo cargar el reporte. | (nuevo) | LS76b (291017e4) |  |
| `sinDatos` | Sin datos. | (nuevo) | LS76b (291017e4) |  |

### `MIS_TAREAS`

Se ve en: components/docente/esqueletos.tsx, components/docente/mis-tareas.tsx. 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `mandarSegun` | ƒ Mandar la tarea … curso … Mandar a mi curso … Mandar a mi alumno … Mandar a mis alumnos … Mandar la tarea | (nuevo) | BM2b (b01bca40) |  |
| `mas` | Más | (nuevo) | — |  |
| `masAria` | ƒ Más acciones de ${titulo} | (nuevo) | — | SR |

### `PREGUNTAS_DE_LA_ENCUESTA`

Se ve en: (sin uso directo). 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `sirvio` | ¿Te sirvieron estas prácticas? | (nuevo) | BR12 (fa7432df) |  |
| `recomendaria` | ¿Recomendarías MaestrIA a un compañero? | (nuevo) | BR12 (fa7432df) | SR |
| `ayudo` | ¿MaestrIA te ayudó a prepararte? | (nuevo) | BR4 (453941ce) |  |

### `PRIMERA_VEZ`

Se ve en: components/alumno/primera-vez.tsx. 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `pasos[0].textoSinGrupo` | Acá armás tu plan para el examen y practicás solo. Cada pregunta te dice si está bien. | (nuevo) | BK7 (27357367) |  |
| `pasos[0].textoInvitado` | Acá hacés las tareas que te manda tu profe. También podés practicar los temas de tu profe. Cada pregunta te dice si está bien. | (nuevo) | LS10 (35f0e420) |  |
| `pasos[1].soloConGrupo` | true | (nuevo) | BK7 (27357367) |  |

### `SALUD`

Se ve en: app/admin/salud/page.tsx, lib/areas.ts (+1). 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `pagos.motivo.monedaDistinta` | Mercado Pago cobró en otra moneda | (nuevo) | BQ2b (452c1286) |  |
| `pagos.motivo.montoDesconocido` | Mercado Pago no informó el monto o la moneda | (nuevo) | BQ2b (452c1286) |  |
| `pagos.motivo.falloAlAcreditar` | Mercado Pago cobró pero no se pudo acreditar; el próximo aviso lo reintenta | (nuevo) | LS277 (7cf86f16) |  |

### `TOPES`

Se ve en: lib/quiz-generation.ts, lib/tope-de-escrituras.ts. 3 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `vasMuyRapido` | Vas muy rápido: probá de nuevo en un rato. | (nuevo) | BL3 (6d612580) |  |
| `codigos` | Se probaron muchos códigos desde esta conexión. Probá de nuevo en un rato. | (nuevo) | BL3 (6d612580) |  |
| `pedidoGrande` | El pedido es demasiado grande. Elegí menos temas o acortá el texto y probá de nuevo. | (nuevo) | LS289 (bea8e53e) |  |

### `MIS_ALUMNOS`

Se ve en: components/caparazon/caparazon.tsx, components/docente/esqueletos.tsx (+6). 0 nuevos, 3 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `vacio.detalle` | Cuando sumes al primero, acá vas a ver cómo le va: qué temas domina, cuáles le cuestan y cuándo tuvo su última actividad. | Cuando sumes al primero, acá vas a ver cómo le va: qué temas domina, cuáles le cuestan y cuándo practicó por última vez. | — |  |
| `orden.completo.reciente` | Reciente, por última actividad | Reciente, por última práctica | LS170b (38234926) |  |
| `planilla.ultima` | Última actividad | Última práctica | LS170 (61d9e574) |  |

### `PROFES`

Se ve en: app/(entrada)/profes/page.tsx, components/profes/tarjeta-de-ejemplo.tsx. 0 nuevos, 3 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `puntos[0]` | Subís tu programa en PDF, Word o una foto desde tu cuenta, y MaestrIA arma la práctica por tema. | Subís el programa (o te lo cargo yo en una videollamada de 15 minutos) y MaestrIA arma la práctica por tema. | BF1 (1d58f344) |  |
| `puntos[2]` | Cada lunes ves en MaestrIA quién practicó y qué tema le falta a cada uno. | Cada lunes ves quién practicó y qué tema le falta a cada uno. | BF1 (1d58f344) |  |
| `descripcion` | Empezá gratis con 2 alumnos. Subís tu programa, MaestrIA arma la práctica y nada le llega a tu alumno sin tu OK. Cada lunes ves en MaestrIA quién practicó y qué le falta. | Empezá gratis con 2 alumnos. Subís tu programa, MaestrIA arma la práctica y nada le llega a tu alumno sin tu OK. Cada lunes ves quién practicó y qué le falta. | — |  |

### `AGREGAR_ALUMNO`

Se ve en: app/api/teacher/alumnos/route.ts, components/docente/agregar-alumno.tsx (+4). 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `masDatos` | Más datos (opcional) | (nuevo) | LS2 (6e32e270) |  |
| `masDatosCompletados` | ƒ Más datos (${n} ${n===1?"completado":"completados"}) | (nuevo) | — |  |

### `ARMAR_TAREA`

Se ve en: components/docente/mis-materias.tsx, components/subject-content.tsx. 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `pasoTemas` | Armar el cuestionario | (nuevo) | BD15 (d3d2c112) |  |
| `temasElegidos` | ƒ Elegí al menos un tema … tema elegido … temas elegidos | (nuevo) | — |  |

### `BORRADOR`

Se ve en: app/api/teacher/quizzes/[id]/route.ts, components/docente/mis-tareas.tsx (+2). 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `tituloInvalido` | El nombre de la tarea tiene que ser un texto de hasta 120 caracteres. | (nuevo) | BM2f (b2386381) |  |
| `tituloVacio` | La tarea necesita un nombre. | (nuevo) | BM2f (b2386381) |  |

### `IMPORTAR_ALUMNOS`

Se ve en: app/api/teacher/grupos/[id]/importar/route.ts, components/docente/grupo/planilla-del-grupo.tsx (+1). 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `cupo.cursoLleno` | ƒ Este curso llegó a ${n} alumnos, el máximo del plan Aula. | (nuevo) | — |  |
| `cupo.cursoQuedan` | ƒ Un curso del plan Aula admite hasta ${tope} alumnos: a este le ${libres===1?"queda 1 lugar": … }. | (nuevo) | — |  |

### `IMPORTAR_MOODLE`

Se ve en: app/(app)/teacher/importar/page.tsx, app/api/teacher/banco/importar/route.ts (+3). 1 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `tipoDeMoodle.essay` | Respuesta larga | Ensayo | BM2d (6f46a6a7) |  |
| `demasiadas` | ƒ Tu archivo trae ${n} preguntas; una tarea lleva hasta ${max}. | (nuevo) | LS273b (37e08a75) |  |

### `MANDAR_A_ALUMNOS`

Se ve en: app/api/teacher/classrooms/[id]/assignments/route.ts, app/api/teacher/mandar-a-alumno/route.ts (+4). 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `quien.todoElGrupoConN` | ƒ Todo el grupo (${n}) | (nuevo) | BM2b (b01bca40) |  |
| `quien.todosMisAlumnos` | Todos mis alumnos | (nuevo) | BM2b (b01bca40) |  |

### `NAVEGACION`

Se ve en: components/caparazon/caparazon.tsx, components/docente/calendario-de-examenes.tsx (+3). 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `etiquetaNavInferior` | Principal, barra de abajo | (nuevo) | LS5 (2f15843f) | SR |
| `alumno.materias` | Mis materias | (nuevo) | feat(bd11):  (9c0953aa) |  |

### `PRACTICAR_DOCENTE`

Se ve en: app/(app)/practicar/practicar-cliente.tsx, components/curriculum-selector.tsx. 1 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `aviso` | Lo que practiques acá no se guarda. | Estás viendo la vista de alumno. Lo que practiques acá no se guarda y no cuenta para nadie. | LS19 (e51d8970) |  |
| `volverAMisMaterias` | Volver a Mis materias | (nuevo) | BK7 (27357367) |  |

### `TRASPASO_DE_INVITADO`

Se ve en: components/alumno/mis-aulas.tsx. 2 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `titulo` | Progreso recuperado | (nuevo) | fix(bd5): «P (0cd290e6) |  |
| `detalle` | Lo que practicaste como invitado quedó en tu cuenta. | (nuevo) | fix(bd5): «P (0cd290e6) |  |

### `COSTO_DE_IA_TABLAS`

Se ve en: app/admin/ai-usage/page.tsx. 1 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `region` | ƒ Tabla: ${titulo} | (nuevo) | LS195 (acabffd3) |  |

### `GRUPO`

Se ve en: components/entrada/link-de-grupo.tsx, lib/diagnostico-grupo-server.ts (+1). 1 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `queRevisar` | Fijate que el código esté bien escrito o pedile el link de nuevo a tu profe. | (nuevo) | LS35 (82320b82) |  |

### `PANEL_DOCENTE`

Se ve en: components/docente/esqueletos.tsx, components/docente/mis-tareas.tsx (+1). 1 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `cargando.hoy` | Cargando tu inicio… | (nuevo) | fix(bd4): «H (a04fd790) |  |

### `TECLADO_MATEMATICO`

Se ve en: components/quiz-answer-inputs/barra-matematica.tsx, components/quiz-answer-inputs/numeric-input.tsx (+2). 1 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `mostrar` | Insertar símbolos matemáticos | (nuevo) | LS17 (d3990632) |  |

### `TIPOS_MOODLE_TEXTOS`

Se ve en: components/question-type-selector.tsx, components/quiz-answer-inputs/gaps-input.tsx (+5). 1 nuevos, 0 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `reemplazo` | ƒ Elegiste ${nuevo}. Sacamos ${anterior}, que venía marcado. Podés sumar más tipos. | (nuevo) | — |  |

### `AVISOS_SEGUIMIENTO`

Se ve en: lib/avisos-ay.ts. 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `examen.titulo` | ƒ ${nombre} rinde ${cuando}${tema? … :""} | ƒ ${nombre} rinde ${cuando}${tema? … :""} | — |  |

### `COMPARTIR_TAREA`

Se ve en: components/share-quiz-dialog.tsx. 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `mandar.detalle` | ƒ curso … particular … Va para ${soloAlumno}. Después te damos el link y un mensaje para pasarle. … Va para ${modalidad===null?"":modalidad==="particular"?"tu materia ":"tu grupo de "}${materia}. Después te damos el link y | ƒ curso … Va para ${modalidad===null?"":modalidad==="particular"?"tu materia ":"tu grupo de "}${materia}. Después te damos el link y un mensaje para pasarles. | — |  |

### `EMBUDO_HITOS` (adm)

Se ve en: app/admin/embudo/page.tsx, app/api/admin/gasto-anuncios/route.ts (+1). 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `gasto.cargados.confirmarEtiqueta` | ƒ Sí, quitar: el gasto de ${canal}, semana del ${semana} | ƒ Confirmar: quitar el gasto de ${canal}, semana del ${semana} | — | SR |

### `ENSAYO`

Se ve en: app/(app)/teacher/correcciones/page.tsx, components/alumno/ensayo-en-historial.tsx (+6). 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `correcciones.vacio.detalle` | Acá llegan las respuestas largas que entregan tus alumnos, para que confirmes la nota que sugiere MaestrIA. Aparecen cuando alguien responde una respuesta larga en una tarea que mandaste. | Acá llegan las respuestas largas que entregan tus alumnos, para que confirmes la nota que sugiere MaestrIA. Aparecen cuando alguien responde una consigna de desarrollo en una tarea que mandaste. | — |  |

### `MIS_GRUPOS`

Se ve en: app/api/quiz/save-result/route.ts, components/caparazon/caparazon.tsx (+7). 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `abrir` | ƒ ${grupo}: abrir el grupo | ƒ Abrir el grupo ${grupo} | LS217b (95986fdc) |  |

### `MI_INICIO`

Se ve en: components/caparazon/menu-usuario.tsx. 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `opciones.ambos` | Las dos | Los dos | BJ1 (7672a3c1) |  |

### `MODO_Y_CANTIDAD`

Se ve en: components/quiz-mode-dialog.tsx, lib/modo-y-cantidad.ts. 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `motivoSinModo` | Elegí un enfoque para seguir | Elegí qué tipo de preguntas querés | BM2k (d4e610e6) |  |

### `PRECIOS`

Se ve en: app/(publica)/precios/page.tsx, lib/distintivo-del-plan.ts. 0 nuevos, 1 cambiados.

| Clave | Texto | Antes | Ítem | Marca |
|---|---|---|---|---|
| `pagar` | ƒ Pagar ${tipo==="mensual"?"el mes":"el pase de 90 días"} de ${nivel}, ${monto} | ƒ Pagar ${tipo==="mensual"?"un mes":"el pase de 90 días"} de ${nivel}, ${monto} | — |  |

## Quitados

Hay 123 textos de main que ya no están. Por sección: `PRECIOS` 14, `AUTODIDACTA` 5, `EMBUDO` 5, `MIS_ALUMNOS` 5, `MIS_TAREAS_ALUMNO` 5, `MODALIDAD` 5, `REVISAR_CUESTIONARIO` 5, `CUENTA` 4, `DEMO` 4, `INICIO_DOCENTE` 4, `MIS_GRUPOS` 4, `ACCESOS_GRANDES` 3, `COMO_HAGO` 3, `EXPORTAR_MOODLE` 3, `IA_NO_DISPONIBLE` 3, `PROFES` 3, `ADMIN` 2, `BANCO` 2, `BUZON` 2, `DOS_POBLACIONES` 2, `EMBUDO_HITOS` 2, `ESTA_SEMANA` 2, `GASTO_IA` 2, `IMPORTAR_ALUMNOS` 2, `IMPORTAR_MOODLE` 2, `INSTITUCION` 2, `ORIGEN_DEL_TEMA` 2, `AYUDA` 1, `BANCO_GUARDADAS` 1, `BORRADOR` 1, `BUSCADOR_DE_LA_BARRA` 1, `DISTINTIVO_DEL_PLAN` 1, `ENSAYO` 1, `EXAMEN_IMPRESO` 1, `EXAMEN_VIEJO` 1, `FICHA_ALUMNO` 1, `FICHA_PREPARACION` 1, `INFORME_FAMILIA` 1, `INFORME_IMPRESO` 1, `MANDAR_A_ALUMNOS` 1, `MARCA` 1, `MATERIA_DE_EJEMPLO` 1, `MIS_MATERIAS` 1, `MIS_TAREAS` 1, `NOVEDADES` 1, `PAGAR` 1, `PAGINA_DEL_GRUPO` 1, `PRACTICAR_DOCENTE` 1, `RACHA` 1, `REVISA_Y_APROBA` 1, `SEPARAR_EN_TEMAS` 1, `TECLADO_MATEMATICO` 1, `VALORACIONES` 1. Casi todos son textos reemplazados por otros de la misma sección (aparecen arriba como nuevos o cambiados) o secciones enteras que se retiraron.

## Revisión de voz (LS342)

Se revisaron los 794 textos nuevos o cambiados (749 + 45) buscando tuteo, vocabulario viejo y errores de tipeo o signos.

### Corregido

| Clave | Antes | Después | Motivo |
|---|---|---|---|
| `COMPARTIR_PROGRESO.noEstaCompartiendo` | No estás compartiendo tu progreso. Solo cuentas en los números, sin tu nombre. | No estás compartiendo tu progreso. Solo contás en los números, sin tu nombre. | (a) tuteo: «cuentas» es de tú; en la app es «contás». |

Ningún test dependía de ese texto (solo `components/autodidacta/compartir-con-profe.tsx` lo usa, vía la clave).

### Sin hallazgos

- (a) Tuteo: el resto de los verbos en segunda persona (ves, vas, estás, tenés, podés, quieras, sepas, veas, «no cierres») son voseo correcto o formas iguales en voseo y tuteo. Imperativos: todos en voseo (tildalas, copialo, seleccioná, poné, guardalos).
- (b) Vocabulario viejo: ninguna aparición de «aula» por grupo ni de «cuestionario» donde es tarea en lo nuevo, salvo lo listado abajo.
- (c) Signos y ortografía: todas las preguntas y exclamaciones llevan apertura (¿ ¡); las coincidencias del chequeo automático eran condicionales de plantillas. Sin tildes faltantes ni espacios o puntuación dobles.

### Para revisar (no se tocaron)

| Clave | Texto | Qué | Por qué se dejó |
|---|---|---|---|
| `TOPES_DOCENTE_TEXTOS.preguntas` | Un cuestionario lleva hasta ${max} preguntas. | (b) «cuestionario» donde la app dice «tarea» | Puede ser a propósito (el tope es del cuestionario como objeto); decide el lead. |
| `PREPARAR.*` («todo el programa», «programa de la materia») y `PROFES.*` («Subís tu programa») | programa | (b) «programa» | Es el programa de la materia que sube el docente o alumno: correcto. |
| `EMBUDO_FILTRO.activo`, `EMBUDO_FILTRO.detalle`, `PREPARAR.lineas` | «sólo» con tilde | (c) ortografía | La RAE desaconseja la tilde en «solo»; en lo nuevo conviven «solo» y «sólo». Es una unificación, no un error; no se tocó. |
| `MENSAJE_DE_PROGRESO.poco`, `RESULTADOS.autodidacta.simulacro.titulo` | «cómo venís», «Así venís» | (a) | Voseo correcto; se anota solo por si se prefiere «cómo andás». |
