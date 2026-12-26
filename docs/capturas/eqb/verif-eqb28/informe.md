# Verificación de EQB28 en staging · 23/12

`localhost:3400`, `eqb-nueva-3` (docente de curso, plan gratis), 1280 y 390, modo claro (3°B también en oscuro). Sin IA real (la generación se simuló además en el navegador), sin mails, sin compras, sin alumnos nuevos.

**Resultado:** el P0 (N1) está resuelto. 5 puntos OK y 1 parcial (H5). No queda ningún P0; hay 1 P1 nuevo (el muro cuando se eligió 3°B).

| Punto | Estado | Resumen |
|---|---|---|
| 1 · N1, 3°B no recibe | OK | Cabecera, tarjeta, importar, mandar (antes y después) y `/aula/YJHQ8E` sin link ni promesa. Ver P1-1 (muro) y P2-2 (posición del rechazo). |
| 2 · 3°A recibe | OK | Código, link y «Copiar link» como antes; copia `/aula/G5AWZ2`. |
| 3 · H4, dos cursos | OK | Sin preselección y deshabilitado con «Elegí el curso»; desde 3°A llega con 3°A; el alta pide «Curso». |
| 4 · H5, «curso» | Parcial | «Cómo hago», buscador, botón del alumno y guía bien. Las tarjetas de `/ayuda` y «Mandada a 2 grupos» siguen con «grupo». |
| 5 · N5, contador | OK | «2 de 2 por nombre · 1 de 35 por link». |
| 6 · Consola, hidratación, axe | OK | axe: 0 serios o críticos. Sin errores de hidratación ni desborde horizontal. |

## Detalle

### 1 · N1: OK
- `/teacher/grupos/1285`: sin código ni «Copiar link»; aviso con «EQB-27 3°A»; «Ver los planes» llega a `/precios`, se alcanza con Tab y tiene contorno de 3 px (`01-*`, `21-*`, `33-*` oscuro).
- «Cursos»: la tarjeta de 3°B sale sin código y con el aviso (`03-*`).
- Importar en 3°B, y al cambiar a 3°B desde el diálogo de 3°A: muestra el aviso y no ofrece copiar (`07-*`). No se importó.
- Mandar con 3°B: «Este curso todavía no tiene alumnos.» y el aviso, sin link ni mensaje. Después de mandar: «La tarea ya está en el curso.», mismo aviso y «Cerrar» (`10-*`, `14-*`). Lo mismo al entrar por «Mandar tarea» de 3°B (`35-*`). El envío real fue uno (1280); a 390 la respuesta se simuló en el navegador.
- «…» de 3°B: «Imprimir informe», «Regenerar código», «Cerrar curso». No hay copiar.
- `/aula/YJHQ8E` con `eqb-Prueba`: «Este curso todavía no recibe alumnos por link. Avisale a tu docente.» y no entra (`22-*`, `24-*`).

### 2 · 3°A: OK
`02-*`, `23-*`. Los links personales de los invitados siguen en la planilla.

### 3 · H4: OK
- «Mandar de nuevo» desde Tareas: ningún curso marcado, «Mandar la tarea» deshabilitado y «Elegí el curso» (`09-*`). Con dos cursos son botones: «EQB-27 3°A 3 alumnos».
- Desde 3°A, «Mandar tarea» → «Armar una tarea» → generar → «Mandar la tarea»: 3°A marcado (`15-*` a `17-*`). Al cerrar, `&grupo` sale de la URL. **Ojo:** «Armar una tarea» solo aparece si la materia no tiene tareas; el vacío se simuló en el navegador.
- Desde 3°A con una tarea ya armada, también llega con 3°A (`35-mandar-desde-1284-*`).
- «Agregar alumno»: select «Curso» sin valor; al enviar sin elegir, «Elegí el curso.», `aria-invalid`, foco en el select y ningún POST (`13-*`).
- No se confirmó ningún alta.

### 4 · H5: parcial
- Bien: buscador «crear» → «Crear un curso» y «mandar» → «Mandar una tarea a un curso»; los recorridos dicen «curso» y señalan «Mandar a mi curso» (`25-*`, `28-*`); «Entrar al curso» (`22-*`, `23b-*`); la frase legal sigue «Al entrar al grupo aceptás…»; la guía «Grupos y alumnos» aclara el curso y el tope (`27-*`).
- Falta: ver P2-3 y P2-4.
- No probado: la respuesta de la IA de ayuda. `/api/ayuda/como-hago` dio 502 en este entorno y la pantalla mostró «No pudimos buscar la respuesta ahora. Probá de nuevo en un rato.» (`29-*`).

### 5 · N5: OK
Sigue en color de aviso (H9, fuera de esta tanda).

### 6 · Consola y axe: OK
Solo: el 402 esperado del muro, el 502 de la ayuda y el aviso de Next sobre `loading="eager"` en las imágenes de la guía (solo dev). axe en curso 3°A y 3°B (claro y oscuro), Tareas de 3°B, Cursos, mandar, alta, muro, importar, recorridos, `/ayuda`, la guía y `/aula`.

## Lo nuevo

### P1-1 · Elegir 3°B en el alta termina en un botón que copia el link de 3°A
- **Qué ve:** «Agregar alumno», elige «EQB-27 3°B» y envía. El muro dice «Para tu curso, pasales el link… Tu curso entra completo…» y «Copiar el link del curso», que copia `/aula/G5AWZ2`, el de 3°A (`31-muro-con-3B-*`).
- **Por qué la frena:** acaba de elegir 3°B; «tu curso» y «el curso» se leen como 3°B, y sus alumnos terminarían en 3°A. La línea que nombra 3°A está en texto chico.
- **Archivo:** `components/docente/muro-del-tercer-alumno.tsx` (`MuroDelCurso`) y `agregar-alumno.tsx` (pasarle el curso elegido).
- **Propuesta:** si el elegido no recibe, mostrar `AvisoSinLink` (ya existe) en lugar del título y el texto. Como mínimo, con más de un curso abierto usar siempre `CURSO_POR_LINK.copiarDe(c.name)`: cambiar `candidatos.length > 1` por `cursos.length > 1`.
- Esfuerzo S. Impacto alto.

### P2-1 · «Entregaron 0 de 0» y «Todos la entregaron.» en un curso sin alumnos
- **Dónde:** Tareas de 3°B (`34-3B-tareas-*`, `18-*`). Ahora es más fácil llegar: la tarea se puede mandar a un curso que no recibe.
- **Archivo:** `components/docente/grupo/quien-falta.tsx:76` y `tareas-del-grupo.tsx` (`destinatarios === 0`).
- **Propuesta:** con `destinatarios === 0`, una sola línea `Todavía no hay alumnos en el curso.` (texto nuevo en `lib/textos.ts`), sin el contador ni «Todos la entregaron.». Esfuerzo S. Impacto medio.

### P2-2 · El rechazo al alumno sigue lejos del botón (resto de N4)
- **Qué ve:** a 390 el error queda unos 140 px debajo de «Entrar al curso», después de «Ya tengo cuenta» (`24-aula-3B-rechazo-390.png`).
- **Archivo:** `components/entrada/link-de-grupo.tsx`.
- **Propuesta:** ponerlo entre el campo y el botón. Ya tiene `role="alert"`. Esfuerzo S. Impacto medio.

### P2-3 · «Mandada a 2 grupos» a la docente de curso
- **Dónde:** Tareas, tarjeta mandada a 3°A y 3°B.
- **Archivo:** `lib/textos.ts:1496-1498` (`listaDeGrupos`, usada también por «Cerrada en…»).
- **Propuesta:** pasar el conteo por `vocabularioDe(modalidad)` sin tocar los nombres: `2 cursos: EQB-27 3°B, EQB-27 3°A`. Esfuerzo S. Impacto medio.

### P2-4 · `/ayuda` sigue con «grupo»
- **Qué ve:** «se suman al grupo como invitaciones», «el resto del grupo no la ve», «Grupos y alumnos»; en la guía de importar, «Abrí tu grupo desde Grupos» y «Ir a Grupos», cuando el menú dice «Cursos».
- **Archivo:** `content/ayuda/importar-alumnos.md`, `mandar-a-un-alumno.md`, `lib/ayuda.ts:185,195`.
- **Propuesta:** `se suman a tu curso como invitaciones`, `el resto no la ve`, `Abrí tu curso desde **Cursos**` y `Ir a Cursos` (o «curso o grupo» si el artículo sirve a las dos modalidades). Esfuerzo S. Impacto bajo-medio.

### P3
- P3-1. El diálogo de mandar dice «Va para tu curso de Matemática» con dos cursos y ninguno elegido. Con dos o más sin elegir: `Elegí a qué curso va. Después te damos el link y un mensaje para pasarles.`
- P3-2. 3°B ofrece «Regenerar código» sin mostrar ningún código. Ocultarlo cuando no se ofrece el link (`pagina-del-grupo.tsx`).
- P3-3. La guía dice «Por nombre podés cargar pocos»: decir `Por nombre podés cargar 2`.

## No probado
El muro desde la campanita; «No recibe» con invitados ya cargados en 3°B (3°B está vacío); «Entrar al curso como …» con sesión de alumno; `prefers-reduced-motion`; el informe impreso.

## 3 cambios de mejor impacto/esfuerzo
1. **P1-1:** que el muro respete el curso elegido o nombre el que copia.
2. **P2-1:** sacar «Todos la entregaron.» de un curso sin alumnos.
3. **P2-3:** «cursos» en «Mandada a…».

## Qué quedó en staging (`eqb-nueva-3`)
- Asignación **1519**: tarea 1914 mandada a 3°B (1285). No le llega a nadie.
- Tareas **1915** y **1916** (materia 4395, IA simulada, guardadas, sin mandar): «Matemática · Función y 2 temas más · 23/12 (4)» y «(5)».
- Alumnos creados: ninguno. Intentos rechazados: alta `eqb-Prueba Curso` (402) y `eqb-Prueba` en el link de 3°B.
