# LS498 · Recorrido en el navegador de lo que entró hasta el lote 83

Servidor de staging en `:3000` con loop4 `17165929`, sin IA, entrando por `/sign-in/dev` con usuarios ficticios. Playwright con Chromium, a 1280 y a 390 px. Capturas en `docs/capturas/ls498/`. Axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `best-practice`) corrido en cada pantalla recorrida.

Resultado: los 7 puntos pasan. No hay hallazgos que bloqueen y axe no marcó ninguna violación. Dos observaciones menores al final.

| # | Ítem | Resultado |
|---|------|-----------|
| 1 | LS458 · ficha de alumno ajeno o inexistente | Pasa |
| 2 | LS460 · tablas a 390 px | Pasa |
| 3 | LS446 · cambios sin guardar en la ficha | Pasa |
| 4 | LS468 · foco al quitar un alumno con el teclado | Pasa (con una observación) |
| 5 | LS481 · «Mis tareas» al volver a la pestaña | Pasa |
| 6 | LS477 · Escape esconde el rótulo de reportar | Pasa |
| 7 | LS474 · foco al cargar `/sign-in` | Pasa |

## 1. LS458 · ficha ajena o inexistente

Como docente, `/teacher/alumnos/no-existe-123` y `/teacher/alumnos/stg-bp-ajeno-zzz` (un id que no es suyo) muestran «No encontramos esta página» con la barra de navegación completa: arriba el caparazón y a 390 px la barra de abajo (`nav` «Principal, barra de abajo»). `h1` presente, título «Alumno · MaestrIA». Capturas `01-ficha-inexistente-1280.png` y `-390.png`.

Nota: la respuesta HTTP es 200 (el `not-found` se dibuja dentro del caparazón en streaming). No es un problema de la tarea, pero el estado no es 404 para un rastreador; los docentes no están indexados, así que no se tocó.

## 2. LS460 · tablas a 390 px

- Informe del grupo (`/teacher/grupos/2?pestaña=alumnos`, tabla «Seguimiento por alumno»): la tabla mide 996 px, la región 322 px. La región es `role="region"`, con nombre accesible y `tabindex="0"`; tiene `overflow-x: auto`. La página no desborda (`scrollWidth` 390 = `clientWidth` 390). La primera columna es `sticky`: tras desplazar con las flechas del teclado (`scrollLeft` 80 de 674) el nombre del alumno sigue en su lugar. El foco en la región muestra anillo de 2 px. Se ve la flecha que avisa que hay más a la derecha. Capturas `02a-…`, `02b-…-con-scroll`.
- Planilla de una tarea («Quién hizo …»): tabla de 520 px en una región de 296 px, con scroll propio (probado con `End`, `scrollLeft` hasta 224). La página no desborda. Capturas `02c-…`, `02d-…`.
- A 1280 las dos tablas caben enteras: la región no tiene scroll (`max` 0) y la flecha no aparece.

## 3. LS446 · cambios sin guardar

En `/teacher/alumnos/stg-demo-sofia` se escribió en «Observaciones» (sin guardar) y se tocó el link «Hoy» (en 390 px, el de la barra de abajo). Aparece el diálogo «Tenés cambios sin guardar» con «Seguir editando» y «Salir sin guardar»; la URL no cambia. «Seguir editando» cierra el diálogo y conserva el texto escrito. «Salir sin guardar» lleva a `/teacher`. Sin cambios, el mismo link navega directo sin diálogo. Axe sobre el diálogo abierto: sin violaciones. Capturas `03-aviso-cambios-sin-guardar-1280.png` y `-390.png`. No se guardó nada.

## 4. LS468 · foco al quitar con el teclado

Para no tocar datos ajenos se usó el docente ficticio `Docente Prueba AZ` (fixture de AZ, sin alumnos) y se le agregaron tres alumnos pendientes «LS498 Uno/Dos/Tres» (POST a `/api/teacher/alumnos`). En «Mis alumnos» se llegó al botón «Quitar a … del listado» con `focus()`, `Enter` abre el diálogo (foco inicial en «No quitar»), `Tab` a «Sí, quitarlo», `Enter`.

| Ancho | Se quitó | `document.activeElement` después |
|-------|----------|----------------------------------|
| 1280 | LS498 Dos (1ª de 3) | `<a>` «Ver la ficha de LS498 Tres…» (la fila siguiente) |
| 390 | LS498 Tres (1ª de 2) | `<a>` «Ver la ficha de LS498 Uno…» (la fila siguiente) |
| 1280 | LS498 Uno (la última, lista vacía) | `<a>` «¿Cómo funciona esto?» |

En ningún caso el foco cayó en `body`. Capturas `04*`. Los tres alumnos de prueba quedaron quitados al terminar (quedan como «quitados» del docente AZ en staging).

Observación (no es un fallo): con la lista vacía el foco va al link «¿Cómo funciona esto?», no a un encabezado de la sección. Cumple el criterio (no se pierde), pero el comentario de `lib/foco-tras-quitar.ts` promete el encabezado. Probablemente la lista no tiene `aria-labelledby` en esa pantalla. Solo anotado.

## 5. LS481 · «Mis tareas» del alumno

Como Sofía (`stg-demo-sofia`) en `/aulas`: se esperó la carga, se salió a otra pestaña y se volvió (con `visibilitychange` hidden→visible), con el pedido de `/api/classrooms` demorado 3 s para que el estado de carga fuera visible si existiera. Se hizo 1 pedido al volver y «Buscando tus tareas…» no apareció ninguna vez (observador de mutaciones desde antes del evento); la lista de tareas siguió a la vista. Igual a 1280 y 390. Capturas `05a-*`, `05b-*`.

## 6. LS477 · Escape esconde el rótulo de reportar

Como docente a 1280 px (el rótulo no se dibuja a 390 px, por diseño: ahí el botón es un círculo con `aria-label`). En reposo el botón mide 48 px. Con el mouse encima (`:hover` verdadero) se despliega a 164 px con «Algo no anduvo». Con `Escape` y el mouse sin moverse vuelve a 48 px, sin abrir el panel (`aria-expanded` falso). Al sacar el mouse y volver a entrar se despliega de nuevo. Capturas `06b-*`, `06c-*`.

Cómo no confundirse al repetirlo: un alumno que nunca vio el recorrido tiene un diálogo «Primeros pasos» abierto en `/aulas`; ahí Escape cierra el diálogo (comportamiento correcto de LS477: el Escape de un diálogo modal es del diálogo) y se ve igual que «no funciona». `06-0-dialogo-previo-1280.png` lo muestra.

## 7. LS474 · foco al cargar `/sign-in`

`/sign-in` y `/sign-in?rol=docente`, a 1280 y a 390: tras la carga el foco está en `<main id="contenido">` (el rescate de foco del caparazón), no en el campo de email. El primer `Tab` va a «Continuar con Google».

## Axe

Sin violaciones en: `/teacher/alumnos/<no existe>`, `/sign-in` (1280 y 390), ficha de alumno (1280 y 390), grupo pestañas Alumnos y Tareas (1280 y 390), planilla de una tarea (1280 y 390), diálogo de cambios sin guardar (1280 y 390), diálogo de quitar y lista tras quitar (1280 y 390), «Mis tareas» del alumno (1280 y 390).

## Para tener en cuenta

- Dejé en staging datos de prueba del docente `Docente Prueba AZ`: tres invitaciones «LS498 …» ya quitadas. No se tocó ningún usuario `stg-bp-monica-*`.
- Los scripts de Playwright viven en el scratchpad, no en el repo.
- A 390 px el botón «N» de las herramientas de Next tapa el primer ítem de la barra de abajo; es solo de desarrollo (en producción no existe) y se ocultó con CSS para los clics.
