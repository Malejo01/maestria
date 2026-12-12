# Textos para aprobar · LS344 a LS421 (12/12/2026)

Todos los textos de interfaz nuevos o cambiados desde LS344. Fuentes: los informes `docs/calidad/ls3[4-9]*.md` y `ls4*.md`, y el `git log -p` de `lib/textos.ts` en `loop4/integracion` y en las ramas `origin/ls/ls3*` y `origin/ls/ls4*`, cotejado contra `loop4`. «En loop4» dice si el texto ya está en la rama de integración; los que no, viven solo en su rama hasta el próximo lote.

## Para mirar primero (resumen)

1. **Textos legales: ninguno.** En este rango no cambió nada de Términos, Privacidad, planes ni cobros.
2. **Los 258 textos de error de la API (LS408/LS417)** son el cambio de tono más grande: «Pedido inválido», «No autorizado», «Solo docentes» y 95 «No se pudo…» pasaron a voseo con qué hacer. Mirá los 5 genéricos de la tabla de abajo; el resto sale de ahí.
3. **Alumno, en las dos pantallas que ve a diario:** el veredicto de cada pregunta («Tu respuesta es correcta / incorrecta», solo lector de pantalla, LS388) y «Armando tus preguntas…» (LS368/LS396), que avisa «puede tardar hasta medio minuto» recién a los 4 segundos.
4. **Alumno menor (Primario/Secundario):** «Armando tu pregunta…» (singular, LS367), «Tu materia todavía no tiene unidades cargadas…» (LS353) y los anuncios de «Tomaste «X»…» al arrastrar palabras (LS355). Conviene que alguien con criterio de edad los lea.
5. **Pantalla de error nueva (LS390):** «Algo se rompió de nuestro lado». Es el texto que ve cualquiera cuando algo se rompe; vale leerlo completo.
6. **Solo para lector de pantalla** (no se ven en la pantalla; no hacen falta para el diseño, sí para la accesibilidad): `VEREDICTO`, `ETIQUETAS_ACCESIBLES` (LS348, LS352, LS373), los anuncios de arrastrar (LS355) y los «Cargando X…» de los esqueletos (LS368/LS391).
7. **Cambian el tono, sin cambiar el sentido:** «No se pudo exportar» sigue en pasivo (LS385), a diferencia de todos los demás errores nuevos («No pudimos…»). Decidí si querés igualarlo.
8. **Voseo y tildes:** todo lo nuevo está en voseo; «solo» va sin tilde (LS342b, de antes del rango, quedó como norma).
9. **Nombres accesibles con contexto (LS373):** el formato «Acción: de qué» («Cerrar tarea: Fracciones») lo oye un lector de pantalla; el texto visible no cambia.
10. **Nada de esto toca la base ni los planes:** son solo textos; aprobar o cambiar un texto no requiere migración.

## 1. Errores de la API (LS408, LS417)

Rama `ls/ls408-errores-de-la-api` y `ls/ls417-errores-centralizados`; **no están en loop4**. Cambió solo el texto de `error:` en 95 rutas (258 literales); los códigos de estado y las claves no cambiaron. Los 39 que se repiten 3 veces o más viven en `ERRORES_API` (`lib/textos.ts`); el resto, literales en las rutas. Quedaron igual a propósito: `cron/`, `admin/` y `diagnostic-report` (para el equipo), los códigos de máquina y los que ya estaban bien.

| Genérico | Antes | Después | Veces | Clave (`ERRORES_API.`) |
|---|---|---|---|---|
| Solo docentes | «Solo docentes» / «Sólo docentes» | «Esto es solo para docentes. Entrá con tu cuenta de docente.» | 51 | `soloDocentes` |
| Pedido ilegible | «Pedido inválido» / «El pedido no es válido.» / «Faltan los ids» | «No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.» | 31 | `pedidoIlegible` |
| Sin permiso | «No autorizado» | «No tenés permiso para hacer esto.» | 22 | `sinPermiso` |
| No encontrado | «No encontrado» | «No encontramos lo que buscás. Volvé atrás y probá de nuevo.» | 16 (solo fuera de admin) | (literal) |
| Guardar | «No se pudo guardar el cambio» | «No pudimos guardar el cambio. Probá de nuevo en un momento.» | 16 | `noPudimosGuardarElCambio` |
| «No reconocemos X» | «Materia inválida», «Id de aula inválido», «Grupo inválido», «Tarea inválida», «Pregunta inválida», «Invitación inválida», «Asignación inválida» | «No reconocemos esa materia / ese grupo / esa tarea / esa pregunta / esa invitación… Elegí otra / Volvé a la lista y probá de nuevo.» | ~40 | `noReconocemosLa…` |
| Entender el dato | «Respuesta inválida», «Campos inválidos», «Lista inválida», «Cambios inválidos», «Índice inválido», «Carácter inválido» | «No pudimos entender eso. Revisá lo que cargaste y probá de nuevo.» (o «…esa respuesta / esa corrección. Revisala…») | ~12 | `noEntendimosEso`, `noEntendimosLaRespuesta` |
| Función no disponible | «Falta correr la migración 037/038/072.» | «Esta función todavía no está disponible. Probá de nuevo más tarde.» | 3 | (literal) |
| Ajeno | «La materia no pertenece al docente…», «El cuestionario no pertenece a este docente», «El aula de origen no pertenece…», «El alumno no pertenece a esta aula» | «Esa materia no es tuya.», «Esa tarea no es tuya.», «Ese grupo de origen no es tuyo.», «Ese alumno no está en este grupo.» | 5 | (literal) |
| Valoración | «Valoración inválida: el pulgar abajo necesita un motivo» | «Si tocás el pulgar hacia abajo, contanos el motivo.» | 1 | (literal) |
| «No se pudo X» | «No se pudo leer el banco», «No se pudieron leer los grupos»… | «No pudimos X. Probá de nuevo en un momento.» | 95 distintos | (literal) |

Textos que ya estaban bien y ahora viven en `ERRORES_API` sin cambiar: «Necesitás entrar con tu cuenta» (38), «Ese alumno no está en tus grupos» (12), «Materia/Aula/Cuestionario/Asignación/Grupo/Programa no encontrada(o)» (11 a 3), «Revisá los datos y probá de nuevo.», «No pudimos cargar los datos…», «No pudimos leer los avisos…», «No pudimos quitarlo…», «El banco / el diagnóstico / la ficha todavía no está disponible», «Entrá al aula con tu código para resolver el cuestionario.» y otros 19. Lista completa en `lib/textos.ts` (`ERRORES_API`, rama `ls/ls417-errores-centralizados`).

## 2. Pantalla de error por sección (LS390, en loop4)

| Clave | Antes | Después |
|---|---|---|
| `ERROR_DE_SECCION.titulo` | (no existía; un error de dibujo caía a la pantalla global) | «Algo se rompió de nuestro lado» |
| `ERROR_DE_SECCION.detalle` | — | «Ya nos llegó el aviso. Probá de nuevo; si sigue igual, volvé al inicio y seguí desde ahí.» |
| `ERROR_DE_SECCION.probarDeNuevo` | — | «Probar de nuevo» |
| `ERROR_DE_SECCION.irAlInicio` | — | «Ir al inicio» |

## 3. Quiz y devolución: lo que oye el lector de pantalla

| Clave | Antes | Después | Ítem · rama | Solo lector |
|---|---|---|---|---|
| `VEREDICTO.correcto` | (sin anuncio) | «Tu respuesta es correcta» | LS388 · `ls/ls388-veredicto-anunciado` (no en loop4) | sí |
| `VEREDICTO.incorrecto` | — | «Tu respuesta es incorrecta» | ídem | sí |
| `VEREDICTO.sinCalificar` | — | «Esta respuesta quedó sin calificar» | ídem | sí |
| `VEREDICTO.enCorreccion` | — | «Tu respuesta quedó en corrección» (ensayo) | ídem | sí |
| `ETIQUETAS_ACCESIBLES.verdaderoFalso.correcta` | solo la tilde | «{opción} (correcta)» | LS348 · loop4 | sí |
| `…verdaderoFalso.incorrecta` | solo la cruz | «{opción} (tu respuesta, incorrecta)» | LS348 · loop4 | sí |
| `ETIQUETAS_ACCESIBLES.correccion.correcta / sobraba / bien / mal` | solo color o ícono | «(correcta)», «(la marcaste y no era correcta)», «(bien)», «(incorrecto)» | LS352 · loop4 | sí |
| `ETIQUETAS_ACCESIBLES.cerrarAviso` | botón «x» sin nombre | «Cerrar aviso» | LS348 · loop4 | sí |
| `TIPOS_MOODLE_TEXTOS…movido` (ordenar) | — | «{texto}: lugar {n} de {total}» | LS355 · loop4 | sí |
| `…completar.anuncio.tomaste / puesta / sacada / soltaste` | — | «Tomaste «{palabra}». Elegí un hueco, o Escape para soltarla.», «Pusiste «{palabra}» en el hueco {n}.», «Sacaste «{palabra}» del hueco {n}.», «Soltaste «{palabra}».» | LS355 · loop4 | sí |
| `…completar.tocaHueco` | «Ahora tocá el hueco donde va "X".» | «Ahora tocá el hueco donde va "X". Escape para soltarla.» | LS355 · loop4 | no (se ve) |

## 4. Esperas y cargas

| Clave | Antes | Después | Ítem · rama | Solo lector |
|---|---|---|---|---|
| `CARGANDO.panelDelDocente` | (genérico «Cargando…») | «Cargando tu espacio de docente…» | LS368 · loop4 | sí |
| `CARGANDO.grupo / ficha / historial / intentos / materiaPropia / admin / diagnosticos` | — | «Cargando el grupo…» / «…la ficha del alumno…» / «…tu progreso…» / «…tus intentos…» / «…tu materia…» / «…el panel de administración…» / «…los diagnósticos…» | LS368 · loop4 | sí |
| `CARGANDO.carrerasYMaterias` | — | «Cargando las opciones…» | LS368 · loop4 | sí |
| `CARGANDO.resumenDePago` | — | «Calculando el resumen del pago…» | LS368 · loop4 | **no: se ve** |
| `CARGANDO.armandoPreguntas` | «Armando tus preguntas: puede tardar hasta medio minuto. No cierres esta pantalla.» desde el segundo 0 | «Armando tus preguntas…»; el aviso largo recién a los 4 s | LS368 · loop4 | se ve |
| `CARGANDO.corrigiendoTrabajo` | «Corrigiendo tu trabajo… puede tardar un momento.» desde el segundo 0 | «Corrigiendo tu trabajo…»; el aviso largo a los 4 s | LS368 · loop4 | se ve |
| `CARGANDO.pantalla` | «Cargando…» | «Cargando la pantalla…» | LS391 · `ls/ls391-cargando` (no en loop4) | sí |
| `CARGANDO.practica / cuenta / banco / tarea / correcciones / institucion / calendario` | «Cargando…» | «Cargando tu práctica…» / «…tu cuenta…» / «…tu banco de preguntas…» / «…la tarea…» / «…las correcciones…» / «…tu institución…» / «…el calendario…» | LS391 · idem | sí |
| `RESULTADOS.cargando` | «Cargando…» | «Armando la explicación…» | LS391 · idem | se ve |
| `ESPERA.pocas` | «Esto puede tardar unos segundos...» | «Esto puede tardar unos segundos…» (un solo carácter «…») | LS396 · `ls/ls396-textos-de-espera` (no en loop4) | se ve |
| `ESPERANDO.corrigiendo / corrigiendoRespuesta / analizando / generando / generandoRevancha / creandoRevancha / enviando / leyendoArchivo / preparandoExplicacion` | los mismos con tres puntos («Corrigiendo...»), repartidos en componentes | «Corrigiendo…», «Corrigiendo tu respuesta…», «Analizando…», «Generando…», «Generando la revancha…», «Creando tu desafío de revancha…», «Enviando…», «Leyendo el archivo…», «Preparando la explicación…» | LS396 · idem | se ve |
| `ESPERANDO.tutoria` | texto suelto | «Preparando tu tutoría personalizada según tu grado…» | LS396 · idem | se ve |
| `ESPERANDO.explicacion` (4 que rotan) | sueltos | «Analizando tu respuesta e identificando el concepto…», «Detectando el posible malentendido o inconveniente…», «Formulando el camino a la solución correcta…», «Afinando los detalles pedagógicos según tu nivel…» | LS396 · idem | se ve |
| `ESPERANDO.pantalla` (5 que rotan) | sueltos | «Analizando el temario…», «Armando tus preguntas…», «Calibrando dificultad…», «Preparando opciones…», «Casi listo…» | LS396 · idem | se ve |

## 5. Alumno: textos que ve un chico o una chica

| Clave | Antes | Después | Ítem · rama |
|---|---|---|---|
| `MIS_TAREAS_ALUMNO…armandoAviso` (1 pregunta) | «Armando tus 1 preguntas y revisando que las respuestas estén bien. Tarda unos segundos.» | «Armando tu pregunta y revisando que la respuesta esté bien. Tarda unos segundos.» | LS367 · loop4 |
| `MIS_TAREAS_ALUMNO…llegaronMenos` | «Te armamos 1 preguntas de N: …» | «Te armamos 1 pregunta de N: las demás no pasaron la revisión.» (plural correcto) | LS367 · loop4 |
| `AUTODIDACTA_PROGRESO.sinUnidades` | (pantalla vacía) | «Tu materia todavía no tiene unidades cargadas. Cuando las tenga, acá ves cómo vas en cada una.» | LS353 · loop4 |
| `AUTODIDACTA.faltaNombre` | (el campo no decía nada) | «Ponele un nombre a la materia.» | LS412 · `ls/ls412-errores-de-formulario` (no en loop4) |
| `TITULOS.materiaPropia` | (título genérico) | «Mi materia» (pestaña, solo para quien la ve) | LS364 · loop4 |
| `TITULOS.probarNivel` | (título fijo) | «Probar sin cuenta · {nivel}» (pestaña; anuncia el cambio de nivel) | LS403 · `ls/ls403-cambio-de-pantalla` (no en loop4) |

## 6. Docente

| Clave | Antes | Después | Ítem · rama |
|---|---|---|---|
| `DIAGNOSTICO…sinTemas` | (no decía nada) | «Esta materia todavía no tiene temas cargados, así que no hay de dónde armar el diagnóstico. Cargá el temario y volvé a probar.» | LS353 · loop4 |
| `MIS_MATERIAS.temarioVacio` | (detalle vacío) | «Esta materia todavía no tiene unidades ni temas. Editala para cargar el temario.» | LS353 · loop4 |
| `PAGINA_DEL_GRUPO…elegirTarea.exportacionLista / seDescargo / noSePudoExportar / noSeLeyoLaTarea` | — | «Exportación lista», «Se descargó {archivo}», «No se pudo exportar», «No pudimos leer la tarea para exportarla. Probá de nuevo.» | LS385 · loop4 |
| `FICHA_ALUMNO…intentos / verTodo` | «1 intentos», «Ver todo (1 intentos)» | «1 intento», «Ver todo (1 intento)» | LS367 · loop4 |
| `LECTURA_DE_ARCHIVO…vistaPrevia / resumen` | «1 unidades y 1 temas…» | «1 unidad y 1 tema listos para revisar.» | LS367 · loop4 |
| `ERRORES.borrarMateria` | (borrar fallaba en silencio) | «No pudimos borrar la materia» / «No se borró nada. Probá de nuevo en un momento.» | LS392 · `ls/ls392-fetch-sin-manejo` (no en loop4) |
| `ERRORES.borrarCuestionario` | ídem | «No pudimos borrar el cuestionario» / «No se borró nada. Probá de nuevo en un momento.» | LS392 · ídem |
| `ERRORES.leerPreparacion` | (la ficha abría vacía) | «No pudimos traer la preparación de este alumno. Probá de nuevo.» | LS392 · ídem |
| `ERRORES.reintentar` | — | «Probar de nuevo» | LS392 · ídem |
| `ERRORES.yaNoEstaba.materia / cuestionario` | un 404 al borrar era error | «Esa materia ya no estaba» / «Ese cuestionario ya no estaba» (aviso suave: se tomó como borrado) | LS401 · `ls/ls401-borrados-y-ficha` (no en loop4) |

## 7. Servidor: topes de campos (LS404, no en loop4)

Rama `ls/ls404-limites-de-campos`. Lo dice el servidor cuando un texto escrito no se puede guardar.

| Clave | Antes | Después |
|---|---|---|
| `TEXTO_DE_CAMPO.controles` | (se guardaba o fallaba sin texto) | «Ese texto tiene caracteres que no se pueden guardar. Escribilo de nuevo.» |
| `TEXTO_DE_CAMPO.largo(max)` | — | «Puede tener hasta {max} caracteres.» |
| `TEXTO_DE_CAMPO.vacio` | — | «Este campo no puede quedar vacío.» |
| `TEXTO_DE_CAMPO.tipo` | — | «Ese campo tiene que ser un texto.» |
| `PROGRAMAS_ADMIN…pedidoGrande` (admin, LS386, loop4) | — | «Los archivos pesan demasiado juntos. Subí menos por vez (cada programa, hasta 5 MB).» |

## 8. Títulos de pestaña (LS364, loop4)

| Clave (`TITULOS.`) | Antes | Después |
|---|---|---|
| `pagar` | título genérico de la app | «Pagar» |
| `pagoRecibido` | ídem | «Gracias por tu pago» |
| `materiaPropia` | ídem | «Mi materia» |
| `adminPrograma`, `adminAlumnosDelPrograma`, `adminDocente` | ídem | «Programa», «Alumnos del programa», «Docente» (más « · Administración» al final) |
| Las 12 páginas de admin | título genérico | «{sección} · Administración» (ej. «Salud · Administración»), con las secciones que ya existían en `ADMIN.secciones` |

## 9. Nombres accesibles con contexto (LS373, loop4) · solo lector de pantalla

Formato nuevo `ETIQUETAS_ACCESIBLES.conContexto(acción, de)` = «Acción: de qué», aplicado a botones que se repiten en listas. Lo visible no cambia.

| Dónde | Antes (lo que oía) | Después |
|---|---|---|
| Grupos cerrados | «Reabrir», «Borrar» | «Reabrir: {grupo}», «Borrar: {grupo}» |
| Mis tareas | «Mandar», «Seguir revisando», «Borrar borrador», «Corregir tipos» | «Mandar: {título de la tarea}»… (ídem) |
| Tareas del grupo | «Ver cómo van», «Cerrar tarea», «Reabrir», «Duplicar», «Quitar» | «Cerrar tarea: {título}»… (ídem) |
| Alumnos que no entraron | «Ver su link» | «Ver su link: {nombre}» |
| Buzón de reportes (admin) | «Abrir» | «Abrir: {quién lo mandó}» |
| Revisión del cuestionario | «Editar» | «Editar: pregunta N» (`deLaPregunta`) |

## 10. Para decidir (de los informes)

- **«No se pudo exportar»** (LS385) quedó en pasivo: el resto de los errores nuevos dice «No pudimos…». Un cambio de una línea si querés igualarlo.
- **«Esto es solo para docentes…»** se muestra también si un alumno prueba una dirección de docente: dice «Entrá con tu cuenta de docente», que a un alumno no le sirve. Si importa, es una variante más.
- **Vocabulario de la API:** algunos textos siguen diciendo «aula» y «cuestionario» (los que ya estaban bien: «Aula no encontrada», «Cuestionario no encontrado»), mientras la interfaz dice «grupo» y «tarea». Hoy nadie los ve (el cliente casi siempre muestra su propio texto), pero conviene unificar.
- **Antes del rango, pero del mismo lote** (para que no se pierda): LS342b dejó «solo» sin tilde en 57 textos y LS342 corrigió un tuteo («Solo contás en los números…»).
