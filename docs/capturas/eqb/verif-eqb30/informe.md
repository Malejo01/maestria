# Verificación de EQB30 en staging · 23/12

`localhost:3400`, 1280 y 390. Cuentas: `eqb-nueva-3` (curso, gratis), `eqb-nueva-4` (curso, gratis), `eqb-nueva-5` (creada para esta verificación) y `eqb-monica-2` (particular). Sin IA real, sin mails, sin compras.

**Resultado:** nueve puntos OK y uno parcial (8, por un texto de la particular que ya venía). Sin P0 ni P1. Lo nuevo: 2 P2 y 3 P3.

| Punto | Estado | Qué se vio | Capturas |
|---|---|---|---|
| 1 · Editar con borrador (H7) | OK | Al reabrir pregunta, también tras cerrar sin elegir y tras recargar. «Empezar de nuevo» vuelve a lo guardado y no vuelve a preguntar. «Seguir donde quedé» restaura el nombre de unidad cambiado, en el paso 3. Ningún POST, PATCH ni PUT; la materia 4410 quedó igual en la base (`updated_at` 06:45:33). Teclado con foco visible. | `p1-*` |
| 2 · Onboarding (H14) | OK | `?paso=modalidad` sobrevive a recargar. «Volver» va a «¿Cómo entrás?», limpia la URL y el rol guardado; al recargar se queda ahí, también con el rol traído de la entrada. Foco al título. | `p2-*` |
| 3 · Hoja común impresa | OK | `eqb-nueva-3`: Nombre y apellido, Curso, Fecha. `eqb-monica-2`: sin «Curso». Igual con la vista de impresión. | `p3-*` |
| 4 · «Salta» | OK | La ayuda dice «Usar el plan oficial de Salta». El asistente dice «de Salta» en la bajada y en «No, elegir del plan oficial de Salta». Ver P3-1. | `p4-*` |
| 5 · Sin materias | OK | «Primero creá la materia de este curso.» desde Cursos y desde Hoy; «Crear materia» abre el asistente. Con la lectura de materias fallando (500 simulado): error y «Reintentar» (no se tocó). | `p5-*`, `dk-sin-materias-*` |
| 6 · Muro sin curso | OK | «Crear el curso» abre «Crear un curso» y el muro se cierra, con clic y con Enter. Ver P2-1. | `p6-*`, `dk-muro-*` |
| 7 · Quién la hizo en 3°B | OK | «Todavía no hay alumnos en este curso.», sin «Descargar» ni «En vivo». En 3°A siguen los dos. Ver P3-2. | `p7-*` |
| 8 · Guías | Parcial | Curso: las tres van a «Cursos» y dicen «Por nombre podés cargar 2». Particular: grupos-y-alumnos y mandar-a-un-alumno siguen con «Alumnos»; importar-alumnos manda a «Grupos», que no está en su menú (P2-2). | `p8-*` |
| 9 · Mis tareas | OK | «Las que armé (4)», con 4 tarjetas y «Sin terminar (1)» aparte. | `p9-*` |
| 10 · Consola, hidratación, axe | OK | axe sin serios ni críticos en lo recorrido, y en oscuro en sin materias, borrador al editar y muro. Sin errores de hidratación ni desborde horizontal. | |

En consola solo salieron los 402 del muro, los 500 simulados del punto 5, el aviso de Framer Motion con movimiento reducido y avisos de desarrollo de Next por la imagen principal (LCP) en las guías.

## Lo nuevo

### P2-1 · «Crear el curso» no trae elegida la materia del muro
- **Qué ve:** docente de curso, alta de alumno en Biología, muro «Esta materia todavía no tiene curso», «Crear el curso». El diálogo abre con Biología y Matemática sin elegir (`p6-03-crear-curso-390.png`).
- **Por qué la frena:** «esta materia» se perdió; puede elegir Matemática, que ya tiene curso, y Biología sigue sin link.
- **Archivo:** `components/docente/muro-del-tercer-alumno.tsx:113` y `components/docente/grupo/crear-grupo.tsx`.
- **Propuesta:** sumar `&materia=<id>` al link y que el diálogo arranque con esa materia en `aria-pressed`. Sin texto nuevo. Esfuerzo S. Impacto medio.

### P2-2 · «Importar una lista» manda a la particular a «Grupos» (ya venía)
- **Qué ve:** `/ayuda/importar-alumnos` con `eqb-monica-2`: «Abrí tu grupo desde **Grupos**, en la lista de **Alumnos**» y el botón «Ir a Grupos» (`p8-importar-alumnos-part-390.png`). Su menú es Hoy, Alumnos, Materias y Tareas; en Alumnos ve «Tu link para alumnos».
- **Por qué la frena:** busca «Grupos» y no existe.
- **Archivo:** `lib/ayuda.ts` (`guiaEnModalidad` solo adapta el curso), `content/ayuda/importar-alumnos.md`.
- **Propuesta:** para particular, paso 1 `En **Alumnos**, tocá el nombre de tu materia.`, resumen `Pegá los nombres o subí un CSV y se suman como invitaciones.` y botón `Ir a Alumnos` (mismo destino). Antes, confirmar que desde esa tarjeta se llega a «Importar una lista» (no lo probé). Esfuerzo S. Impacto medio.

### P3
- **P3-1. «de la provincia» en el paso 3:** el desplegable dice «Elegir del plan oficial de la provincia», con «Secundario · 3er Año · Salta» debajo (`lib/textos.ts:35,1197,1221`). Usar `DEFAULT_JURISDICTION`: `Elegir del plan oficial de Salta`. S.
- **P3-2. Quién la hizo en 3°A:** la cabecera dice «3 alumnos» y «Quién falta (3)», pero los filtros dicen «Todos (1)» y la tabla lista solo a `eqb-Carla Prueba`. Los otros dos (Ana y Bruno) figuran como invitados que no entraron (`p7-1284-1280.png`). No parece de EQB30 y no investigué la causa. Propuesta: listarlos con estado «Todavía no entró», o decir debajo de la tabla `2 invitados todavía no entraron.` S a M.
- **P3-3. Estado de carga en 3°B:** a los 3,5 s todavía podía verse «Buscando quién la hizo…» en el servidor de desarrollo. Sin cambio propuesto; medir en un build si se repite.

## No probado
Guardar la materia después de «Seguir donde quedé» (para no cambiar datos). «Reintentar» del punto 5. Crear de verdad el curso desde el muro. El ingreso real desde la portada con Google (el rol de la entrada se simuló en `localStorage`). La búsqueda «Cómo hago».

## 3 cambios de mejor impacto/esfuerzo
1. **P2-1:** materia preelegida al «Crear el curso».
2. **P2-2:** guía de importar sin «Grupos» para la particular.
3. **P3-1:** «plan oficial de Salta» en el desplegable del paso 3.

## Ids creados en staging
- Usuaria `eqb-nueva-5`: quedó DOCENTE, curso, dada de alta. Sin materias ni cursos.
- Nada más: ni materias, ni cursos, ni alumnos, ni tareas. Las altas `eqb-Prueba Muro` fueron rechazadas con 402. Los borradores de materia quedaron solo en navegadores descartados.
