# Mapa de funciones de MaestrIA (AG1)

Fuentes: `app/**/page.tsx`, `lib/navegacion.ts`, `components/caparazon/*`, menús y recorrido en navegador (staging, 390 px; 1280 px en el panel del docente). Capturas en `docs/capturas/ag1/`.
Clics = desde el inicio del rol (alumno `/aulas`, docente `/teacher`). La barra (superior en 1280, inferior en 390) tiene siempre las tres entradas.

Limitaciones: la página del grupo (`/teacher/grupos/[id]`) y el modo oscuro no se pudieron verificar en el navegador (el servidor compilaba y la pantalla quedó en blanco); su estructura sale del código. El seed no tiene un docente de curso real (ningún usuario con grupos propios), así que se recorrió con Irina (8 alumnos, 48 quitados, 40+ grupos de pruebas E2E) y se completó con el código.

## 1. Visitante (sin cuenta ni cookie)
| Función | Ruta | Desde dónde | Clics |
|---|---|---|---|
| Portada | `/` | URL | 0 |
| Probar un cuestionario de muestra (por nivel) | `/probar`, `/probar/[nivel]` | portada, «Probá cómo es» | 1-2 |
| Entrar con código del profe | `/aula/[codigo]` | portada, campo de código | 1 |
| Ingresar como docente o alumno | `/sign-in?rol=` | portada (varios botones), «Ingresar» | 1 |
| Ingreso por email | `/sign-in` | «Entrar con mi email» | 2 |
| Página del anuncio | `/profes` | solo URL (anuncio de Meta) | huérfana por diseño |
| Precios | `/precios`, `/precios/pagar`, `/precios/gracias` | solo desde `/profes`; la portada NO lo enlaza | huérfana |
| Ayuda | `/ayuda`, `/ayuda/[slug]` | solo URL o el «?» de una pantalla | huérfana (índice) |
| Novedades | `/novedades`, `/novedades/[slug]` | solo campanita del docente | huérfana |
| Términos y Privacidad | `/terminos`, `/privacidad` | pie | 1 |
| Informe a la familia | `/informe/[token]` | link que manda el docente | externa |
| Baja de mails | `/avisos-mail/baja` | link del mail | externa |

## 2. Invitado (entró a un grupo con su nombre)
Barra: ninguna. Franja «Crear cuenta». Campanita de alumno.
| Función | Ruta | Desde dónde | Clics |
|---|---|---|---|
| Mis tareas del grupo | `/aulas` | al entrar | 0 |
| Reporte resuelto | `/reportes/[id]` | campanita | 2 |
| Reportar un problema | botón flotante | toda pantalla | 1 |
| Crear cuenta | franja bajo la barra | siempre | 1 |
No ve Practicar ni Mi progreso (coincide con la regla; AG8 le suma práctica del temario del grupo).

## 3. Alumno con cuenta
Barra: Mis tareas, Practicar, Mi progreso. Menú: cambiar mi cuenta a docente, cerrar sesión.
| Función | Ruta | Desde dónde | Clics (390 y 1280 iguales) |
|---|---|---|---|
| Mis tareas, unirme con código, repaso del día | `/aulas` | inicio, barra | 0 |
| Practicar libre | `/practicar` | barra, tarjeta de `/aulas` | 1 |
| Prepararme solo para un examen (lista) | `/autodidacta` | link chico dentro de `/practicar` | 2 |
| Una preparación (diagnóstico, simulacros, fecha) | `/autodidacta/[id]` | lista | 3 |
| Mi progreso: Lo que hice, A reforzar, Mis tips | `/history?tab=` | barra, tarjeta | 1 |
| Tips | `/tips` | redirige a `/history?tab=tips` | - |
| Campanita | panel | barra | 1 |
| Cambiar mi cuenta a docente | menú | avatar | 2 |

## 4. Docente
Barra: Mis alumnos, Mis materias, Mis tareas. Arriba: modo, campanita, «+ Alumno», avatar.
### Particular
| Función | Ruta | Desde dónde | Clics |
|---|---|---|---|
| Lista de alumnos (Lista o Planilla, orden por examen) | `/teacher` | inicio | 0 |
| Esta semana (quién practicó, WhatsApp) | `/teacher` (bloque) | inicio, al fondo en 390 | 0 |
| Agregar alumno | `/teacher?agregar=1` | «+ Alumno» | 1 |
| Ficha del alumno | `/teacher/alumnos/[id]` | fila | 1 |
| Ficha de invitación pendiente | `/teacher/alumnos/invitacion/[id]` | fila | 1 |
| Cargar qué prepara y para cuándo | ficha | fila o ficha | 1 |
| Compartir informe a la familia | ficha | ficha | 2 |
| Asignar tarea a un alumno | `/teacher?seccion=tareas&armar=1&materia=` | ficha, banner | 2 |
| Quitar / ver quitados | `/teacher` | fila / pie | 1-2 |
| Tu link para alumnos | `/teacher?vista=grupos` | pestaña bajo «Mis alumnos» | 1 |
| Mis materias (crear, editar, programa, área) | `/teacher?seccion=materias` | barra | 1 |
| Mis tareas guardadas / las que probé | `/teacher?seccion=tareas` | barra | 1 |
| Armar tarea | `/teacher?seccion=tareas&armar=1` | botón en Mis tareas, hitos | 2 |
| Banco de preguntas | `/teacher/banco` | botón en Mis tareas | 2 |
| Importar de Moodle | `/teacher/importar` | botón en Mis tareas | 2 |
| Exportar a Moodle, imprimir A y B | `/teacher/tareas/[id]/imprimir` | tarjeta de tarea | 2 |
| Revisar una tarea | `/teacher/tareas/[id]/revisar` | acciones de la tarea | 2-3 |
| Respuestas para corregir (ensayos) | `/teacher/correcciones` | botón en Mis tareas SOLO si hay pendientes | 2 (condicional) |
| Cómo das clases | `/teacher?comoDasClases=1` | menú de cuenta | 2 |
| Avisos por mail | `/cuenta/avisos` | menú de cuenta | 2 |
| Ver la vista de alumno | `/aulas` (pestaña nueva) | menú de cuenta | 2 |
| Mi plan y pasar a pago | `/precios` | bloque del plan en el menú o cartel, según estado | 2-3 |
| Campanita (avisos, novedades, pagos) | panel | barra | 1 |
| Recomendar a un colega | `/teacher` (bloque) | final del inicio | 0 (al fondo) |
| Materia de ejemplo | `/teacher` (aviso) | cartel | 1 |
| «¿Cómo funciona esto?» | `/ayuda/[slug]` | solo en Materias y Tareas | 1 |

### De curso (agrega)
| Función | Ruta | Desde dónde | Clics |
|---|---|---|---|
| Grupos (crear, cerrar, copiar link) | `/teacher?vista=grupos` | pestaña «Mis grupos» bajo Mis alumnos | 1 |
| Página del grupo: Alumnos, Tareas, Temas, Diagnósticos, reportes, planilla | `/teacher/grupos/[id]` | tarjeta del grupo | 2 |
| Informe del grupo para imprimir | `/teacher/grupos/[id]/imprimir` | página del grupo | 3 |
| Diagnóstico (cargar o imprimir) | `/teacher/diagnosticos/cargar/[quizId]`, `/imprimir/[quizId]` | pestaña Diagnósticos; ficha | 3 |
| Diagnóstico del 10/8 | `/teacher/diagnostico` | Mis grupos, SOLO admin | - |

## 5. Admin (ADMIN_EMAILS; 404 para el resto, verificado)
Entrada: botón en la barra (1 clic) o avatar y Administración (2). Marco propio con barra lateral o pestañas: Inicio, Reportes, Embudo, Uso de IA, Planes, Códigos, Docentes (y ficha), Salud; todas a 1 clic dentro de `/admin`. «Volver a la app» en el marco. Además ve el panel de docente.

## 6. Huérfanas (solo URL, link escondido o condicional)
1. `/ayuda` (índice): ni barra, ni menú, ni pie. Solo tras abrir una guía puntual; y el «?» de «Cómo funciona esto» existe únicamente en Materias y Tareas (no en Mis alumnos, ficha, grupo, Progreso, Practicar). Dentro de `/ayuda` el docente pierde la barra (layout de entrada): solo queda el logo.
2. `/novedades`: solo por la campanita.
3. `/precios`: la portada pública no lo enlaza; el docente lo alcanza por «Elegir un plan» (menú o cartel de prueba) y su aparición depende del estado. «Pasá a pago» no tiene lugar fijo.
4. `/teacher/correcciones`: el botón solo aparece con ensayos pendientes; sin ellos la función es invisible.
5. `/autodidacta`: link chico al pie de `/practicar`, pantalla sin barra.
6. Grupos: dentro de una sub-pestaña de «Mis alumnos»; el docente de curso, cuya unidad es el grupo, no lo ve en la barra.
7. «Cómo das clases» (cambia cuánto cuenta el gratis): solo en el menú del avatar.
8. «Recomendar»: al final de `/teacher`.
9. Banco e Importar Moodle: botones dentro de «Mis tareas»; un docente nuevo no sabe que existen.
10. Impresión (`/teacher/tareas/[id]/imprimir`, informe del grupo): botón dentro de cada tarjeta; pantalla sin barra (layout focus), solo vuelve con «Mis tareas».
11. `/profes`, `/informe`, `/avisos-mail/baja`: por URL a propósito (ok).

## 7. Duplicadas o con nombres distintos
1. «Mis alumnos» tres veces en `/teacher`: barra, pestaña «Mis alumnos | Mis grupos» y el h1.
2. «Mis grupos» (curso) y «Tu link para alumnos» (particular): mismo lugar, nombre según modalidad, siempre bajo «Mis alumnos».
3. «Ver la vista de alumno» y «Cambiar mi cuenta a alumno»: dos ítems del menú para casi lo mismo; no se distingue mirar de cambiar.
4. «Mis tareas» (barra, h1) y «Tareas guardadas» (botón interno y vuelta desde banco, importar y correcciones): dos nombres para el mismo lugar.
5. «Armar tarea» con 4 o más entradas (botón en Mis tareas, banner en Mis alumnos, «Asignarle una tarea» en la ficha, hitos) y «Crear cuestionario» en cada materia: tarea y cuestionario para la misma acción.
6. Alumno: las tarjetas «Practicar» y «Mi progreso» de `/aulas` repiten la barra.
7. Plan: avatar (punto o birrete), bloque del menú, contador «8 de 10 alumnos · prueba…», `EstadoDelPlan`, campanita: cinco lugares, ninguno llamado «Mi plan».
8. Ayuda: ícono «?», «Ayuda para crear» (Materias), `/ayuda`, «Reportar un problema» (flotante): cuatro caminos, cuatro nombres.
9. «Avisos» (campanita, en la app) y «Avisos por mail» (cuenta): mismo nombre, funciones distintas.

## 8. Fallas de estructura vistas en el navegador (390)
- `/practicar` NO tiene barra (layout `(focus)`): la persona toca «Practicar» y la barra desaparece; solo queda «Volver a Mis tareas». Captura: `sofia-02-practicar-390.png`.
- `/ayuda`, `/novedades`, `/precios` (layout de entrada): un docente logueado pierde barra y avatar.
- Mis alumnos a 390: unas 2800 px de scroll; «Esta semana» y «Recomendar» quedan al fondo. Captura: `irina-02-menu-cuenta-390.png`.
- Filtro de materias en Mis tareas y Materias: pared de chips con muchas materias (49 en la cuenta de prueba), sin buscador.
- Ficha del alumno: vuelve siempre a `/teacher`, aun si se llegó desde un grupo.
- Grupo: por código, la lista de alumnos del grupo no enlaza a la ficha.
- Revisar tarea: vuelve a donde estaba (`?volver=`), bien.
- Menú de cuenta del docente (390): Ver la vista de alumno, Cómo das clases, Avisos por mail, Cambiar mi cuenta a alumno, Cerrar sesión; el bloque del plan arriba con «Elegir un plan» como link chico.

## 9. Segundo nivel: migas y «Volver a…»
| Pantalla | Hoy | Propuesta |
|---|---|---|
| Ficha de alumno e invitación | «Volver a Mis alumnos» (siempre) | Miga Alumnos > [Nombre]; si viene de un grupo: Grupo > Alumno |
| Grupo | «Volver a Mis grupos» | Miga Grupos > [Grupo] (o «Tu link para alumnos» en particular) |
| Materia (detalle y edición, dentro de `/teacher?seccion=materias`) | sin ruta propia ni vuelta | Ruta `/teacher/materias/[id]` con miga Materias > [Materia] |
| Tarea (revisar) | `?volver=` sin texto visible | «Volver a Mis tareas» visible |
| Banco, Importar, Correcciones | «Tareas guardadas» | «Volver a Mis tareas» (mismo nombre que la barra) |
| Imprimir tarea, informe del grupo | solo «Mis tareas» o «Volver al grupo» | vuelta con el nombre del origen |
| Diagnóstico (cargar e imprimir) | «Volver a la ficha» o «Volver a Mis grupos» | ok |
| Autodidacta `[id]` (alumno) | «Volver» | «Volver a Prepararme para un examen» |
Regla: toda pantalla bajo `/teacher/*` mantiene la barra (menos impresión) y suma la miga con el nombre de su padre en la barra.

## 10. Propuesta de arquitectura de navegación
Criterio del lead: toda función principal a 2 clics o menos del inicio.

### Barra del docente: 4 destinos (390 = barra inferior de 4, sin «Más»; «Más» solo si se suma un quinto)
1. **Hoy** (`/teacher`; AG3: qué hacer hoy, urgentes, accesos directos, Esta semana).
2. **Alumnos** (particular: lista y fichas) o **Grupos** (curso: lista de grupos; los alumnos dentro de cada grupo). Nombre según modalidad (ya existe `MODALIDAD`).
3. **Materias** (programas, área).
4. **Tareas**, con pestañas internas siempre visibles: Guardadas, Armar, Banco, Importar, Para corregir (n); esta última con vacío explicado.
«+ Alumno» sigue como acción primaria (particular); en curso, «+ Grupo».

### Menú de cuenta
Mi plan (un solo lugar: estado, cupo, «Pasar a pago» hacia `/precios`) · Cómo das clases · Mails que recibís (hoy «Avisos por mail») · **Ayuda** (`/ayuda`) · **Novedades** (`/novedades`) · Ver como alumno (una sola entrada que abre pestaña nueva; el cambio real de rol pasa a un renglón secundario «Usar mi cuenta como alumno») · Administración (solo admin) · Cerrar sesión.

### Dentro de cada pantalla
- Hoy: urgentes, atajos (Agregar alumno, Armar tarea, Mis materias) y Recomendar abajo.
- Alumnos: sin sub-pestañas «Mis alumnos | Mis grupos»; el particular tiene «Copiar tu link» en la cabecera.
- El «?» de «Cómo funciona esto» junto al h1 de cada pantalla principal.

### Alumno (3 destinos, igual; correcciones)
- `/practicar` y `/autodidacta/*` dentro del caparazón; el modo foco solo para el cuestionario en curso.
- «Prepararme para un examen» como tarjeta propia en Practicar (1 clic desde Practicar, 2 desde el inicio).
- Quitar las tarjetas «Practicar» y «Mi progreso» de `/aulas`, salvo con la lista vacía.

### Visitante
- Portada con «Precios» y «Ayuda» en un pie mínimo; `/ayuda`, `/novedades` y `/precios` con la barra de quien mira.

## 11. Validación con 3 personas
**Profe particular, 45 años, nueva.** «Sumar un alumno que prepara Física»: «+ Alumno» a 1 clic, evidente (bien). «Mirar cómo le fue esta semana»: hoy el inicio es una lista larga con «Esta semana» al fondo; con «Hoy» queda arriba (1 clic, 0 scroll). «Pasá a pago»: hoy hay que abrir el avatar y encontrar un link chico, y si el cartel no aparece no existe; con «Mi plan» fijo en el menú son 2 clics. Duda: «Mis grupos» y «Tu link para alumnos» no le dicen nada; con «Copiar tu link» en Alumnos se entiende.

**Docente de curso, 30 alumnos.** Hoy: Mis alumnos, Mis grupos, el grupo (2 clics, escondido bajo el nombre equivocado), y 30 filas mezclan grupos. Con «Grupos» en la barra: grupo = 1 clic, planilla y diagnósticos = 2, imprimir informe = 3 (aceptado: no es función principal). Pide «Para corregir» visible aunque esté vacío, y pasar de un alumno del grupo a su ficha (hoy no hay link).

**Alumno de secundaria, celular.** `/aulas` con la tarea a 0 clics (bien). «Practicar» le saca la barra y solo ofrece «Volver a Mis tareas»: se siente fuera de la app. «Prepararme para un examen» está oculto al pie de un paso intermedio. «Mi progreso» ok (3 pestañas, 1 clic). Con barra fija en Practicar y la tarjeta de examen, todo queda a 2 clics o menos.

## 12. Cola priorizada
| # | Cambio | Impacto | Esfuerzo |
|---|---|---|---|
| 1 | Barra de alumno en `/practicar` y `/autodidacta` (foco solo en el cuestionario en curso) | alto | bajo |
| 2 | Mi plan, Ayuda y Novedades en el menú; esas rutas dentro del caparazón | alto | bajo |
| 3 | Grupos como destino propio y fin del «Mis alumnos» triplicado (barra de 4 con Hoy) | alto | medio |
| 4 | Unificar vueltas («Tareas guardadas» a «Mis tareas») y migas en ficha, grupo, banco | medio | bajo |
| 5 | «Para corregir» siempre visible; «Cómo funciona» en Alumnos, ficha y grupo | medio | bajo |
| 6 | Unir «Ver la vista de alumno» y «Cambiar mi cuenta a alumno» | medio | bajo |
| 7 | Buscador en el filtro de materias | bajo | medio |

**Los 3 mejores impacto/esfuerzo:** (1) barra de alumno en Practicar y Autodidacta; (2) Mi plan, Ayuda y Novedades en el menú y con caparazón; (3) Grupos visible como destino propio.
