# Verificación de EQB29 en staging · 23/12

`localhost:3400`, 1280 y 390. Cuentas: `eqb-nueva-3` (curso, plan gratis), `eqb-nueva-4` (creada para esta verificación: curso, plan gratis) y `eqb-monica-2` (particular). La generación se simuló en el navegador. Sin mails ni compras.

**Resultado:** los tres ítems pasan. No hay P0 ni P1. Lo nuevo: 2 P2 y 5 P3.

| Punto | Estado | Resumen | Capturas |
|---|---|---|---|
| 29.1 · Alta con 3°B | OK | «EQB-27 3°B todavía no recibe alumnos por link», «Ver los planes» y «Volver». Sin copiar. | `32-*`, `49-*` |
| 29.1 · Alta con 3°A | OK | «Copiar el link de EQB-27 3°A»; copia `/aula/G5AWZ2`. | `33-*` |
| 29.1 · Materia sin curso | OK | Con Matemática con curso y Biología sin curso: «Esta materia todavía no tiene curso», sin copiar. Ver P2-2. | `31-*` |
| 29.1 · Tareas de 3°B | OK | «Todavía no hay alumnos en este curso.» | `34-*` |
| 29.1 · `/aula/YJHQ8E` | OK | El error queda entre el campo y «Entrar al curso». | `36-*` |
| 29.2 · «Mandada a N cursos» | OK | «Mandada a 2 cursos: EQB-27 3°B, EQB-27 3°A». | `35-*` |
| 29.2 · `/ayuda` | OK | Con curso: tarjetas y las guías de cursos, importar y un solo alumno sin «grupo». Particular: «grupo». | `37-*`, `38-*` |
| 29.2 · Hoy vacío | OK | Paso «Creá tu curso» y acceso «Crear curso». | `04-*` |
| 29.2 · Cursos vacío | OK | Un solo primario en el contenido, «Crear curso». Ver P2-1. | `05-*`, `06-*` |
| 29.2 · Contador | OK | Gris (`rgb(102,112,133)`), con «Ver qué incluye»; con Tab tiene contorno de 3 px. | `45-*`, `46-*` |
| 29.3 · «Listas para mandar (N)» | OK | (4) con 4 tarjetas; el borrador va en «Sin terminar (1)». Ver P3-5. | `35-*` |
| 29.3 · «Seguir donde quedé» | OK | Pregunta al reabrir, también tras recargar, y restaura paso 3 con 1 unidad y 5 temas. Probado a 1280. | `14-*`, `15-*`, `21-*` |
| 29.3 · «Usar el plan oficial de Salta» | OK | Está en la elección de camino. A 390 lleva al asistente con el plan de Salta en el paso 3. Ver P3-4. | `16-camino-390`, `19-*` |
| 29.3 · Aviso en Armar | OK | Tras recargar en «Revisá y aprobá»: «Tenés una tarea sin terminar.»; «Seguir revisando» abre la revisión, a 1280 y 390. | `42-*` a `44-*` |
| Consola, hidratación, axe | OK | axe sin serios ni críticos en lo recorrido (oscuro en Hoy, quién la hizo y muro). Sin errores de hidratación ni desborde horizontal. | |

En consola solo aparecieron los 402 esperados (muro y link de 3°B) y, con movimiento reducido emulado, el aviso de Framer Motion de que las animaciones se desactivan.

## Lo nuevo

### P2-1 · «Crear curso» sin materia termina en un diálogo sin salida
- **Qué ve:** docente de curso nueva, Hoy o Cursos, «Crear curso» (el acceso que sumó 29.2). El diálogo dice «Primero creá una materia en Materias.», con «Crear curso» apagado y sin botón para ir (`06-*`). El vacío de Cursos tampoco lo anticipa.
- **Por qué la frena:** sigue el botón más visible y tiene que cerrar y buscar Materias sola.
- **Archivo:** `components/docente/grupo/crear-grupo.tsx:141`.
- **Propuesta:** sin materias, mostrar solo `Primero creá la materia de este curso.` y un primario `Crear materia` que abra el asistente, en lugar del campo de nombre y el botón apagado. Textos en `lib/textos.ts`. Esfuerzo S. Impacto alto.

### P2-2 · El muro de una materia sin curso dice «creá el curso» y solo ofrece «Volver»
- **Qué ve:** `31-*`: «Primero creá el curso de esta materia: ahí te mostramos cómo sumar a tus alumnos.»
- **Archivo:** `components/docente/muro-del-tercer-alumno.tsx:108-110`.
- **Propuesta:** un primario `Crear el curso` hacia `/teacher?seccion=alumnos&vista=grupos&crear=grupo`, con esa materia elegida si el diálogo lo admite. Esfuerzo S. Impacto medio.

### P3
- **P3-1. Quién la hizo en 3°B:** con 0 alumnos ofrece «Descargar» y «En vivo (0 rindiendo)» (`48-*`). Con `destinatarios === 0`, dejar solo «Todavía no hay alumnos en el curso.» (`components/docente/grupo/quien-falta.tsx`). S.
- **P3-2. Guías en curso:** dicen «En **Alumnos**» y «Ir a Alumnos», pero el menú de curso es Hoy, Cursos, Materias y Tareas. `content/ayuda/grupos-y-alumnos.md:8,12`, `importar-alumnos.md:12`, `mandar-a-un-alumno.md:12`. Proponer `En **Cursos**, abrí tu curso`. Sigue también «Por nombre podés cargar pocos» (`grupos-y-alumnos.md:24`): decir `Por nombre podés cargar 2`. S.
- **P3-3. Capturas de la guía:** muestran el menú anterior («Mis alumnos», «Grupo de ejemplo», «tus grupos»), junto a un texto que dice «curso» (`38-guia-grupos-y-alumnos-curso-1280`). M.
- **P3-4. «Salta» en el asistente:** el paso 1 dice «partí del plan oficial» y el paso 3 «No, elegir del plan oficial» (`lib/textos.ts:1150,1187`). Quien entra por «Crear materia» no lee «Salta» hasta elegir. Usar `DEFAULT_JURISDICTION` también ahí. S.
- **P3-5. «Listas para mandar (4)»** incluye dos ya mandadas. La cuenta coincide con la lista; el rótulo puede confundir. Proponer `Guardadas (4)`, como la pestaña de arriba. S.

## No probado
La tarea cuyos alumnos se fueron (29.1b). «Mandada a…» con la particular. «Seguir donde quedé» a 390. Teclado fuera del contador y del muro. La búsqueda «Cómo hago».

## 3 cambios de mejor impacto/esfuerzo
1. **P2-1:** botón «Crear materia» dentro de «Crear un curso».
2. **P2-2:** botón «Crear el curso» en el muro sin curso.
3. **P3-2:** «Cursos» en lugar de «Alumnos» en las guías de curso.

## Creado en staging
- Docente `eqb-nueva-4` (curso, plan gratis). La pantalla de ingreso no pidió nivel; Secundario · 3er Año se eligió en cada materia.
- Materias **4409** (Matemática) y **4410** (Biología).
- Curso **1286** «Matemática», código `NB9Y29` (lo creó el alta por nombre).
- Invitaciones **1353** (`eqb-Alumno Uno`) y **1354** (`eqb-Alumno Dos`).
- Tarea **1917**, borrador, materia 4409.
- `eqb-nueva-3` y `eqb-monica-2`: nada nuevo. Intentos rechazados: `eqb-Prueba Curso` (402) y `eqb-Prueba` en el link de 3°B.
