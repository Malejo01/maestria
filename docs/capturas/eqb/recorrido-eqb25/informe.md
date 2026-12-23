# Recorrido EQB25 · 22/12 · Verificación de EQB23, EQB24 y EQB25

Staging en :3400, a 390 × 844 y 1280 × 800, en claro. IA simulada en el navegador (`simular.js`), sin mails ni claves. Punto de partida: `../recorrido-eqb23/informe.md`.

**Resultado: 10 de 11 puntos OK; H6 queda a medias** por el contorno de foco a 390. No hay P0 ni P1.

- **axe** (WCAG 2.1 AA, claro): sin serios ni críticos en las pantallas medidas.
- **Consola e hidratación:** sin errores, avisos ni respuestas 400+ en los recorridos. (Los 404 de la primera pasada fueron dos direcciones mal escritas por mi script.)
- **No probado:** modo oscuro, `prefers-reduced-motion`, recorrido completo con teclado (solo el foco de H3, H4 y H6).

## Puntos verificados

| H | Estado | Qué se vio | Capturas |
|---|---|---|---|
| H1 | OK | Mis alumnos y ficha, 390 y 1280: «Mandarle el link» (WhatsApp) y «Copiar el link». Ningún link a `/aula`. Copiar pone la dirección en el portapapeles, dice «Link copiado» y a los 3 s vuelve. No abre pestañas. | `02-mis-alumnos-*`, `03-copiado-*`, `04-ficha-*` |
| H2 | OK | Sin alumnos: «La tarea ya está lista. Pasale este link a tu alumno: entra con su nombre y la ve.» + «Agregar alumno», que abre el alta. En «Hoy», «Mandáselo» queda «Falta» (2 de 5). Al agregar a eqb-Tomás pasa a «Hecho» (4 de 5). | `37-*`, `38-*`, `39-*`, `46-*` |
| H3 | OK | Al sumar una unidad el foco va a «Tu temario»; al cambiar de paso, a «Paso N de 4». | `15-*`, `17-*`, `19-*`, `21-*` |
| H4 | OK | Creada desde Armar: «Materia creada. Ahora elegí los temas de tu primera tarea.», pantalla arriba (scroll 0), foco en el H1. | `34-*` |
| H5 | OK | «Buscando tu link…» y «Práctica sin cuenta». No aparecen «Buscando tus grupos…» ni «Práctica de invitados» en la particular. Queda un resto (N2). | `05-*`, `07-*` |
| H6 | **A medias** | «Quién hizo» va primero (con `tareaDe=1906` y con `tarea=1512`), sin filas con «—», «eqb-Julia todavía no la hizo.», y el WhatsApp dice «te recuerdo la tarea de Matemática · Función y 2 temas más · 22/12». H1 → H2 → H3. A 390 no hay doble padding. **Pero a 390 el contorno de foco queda pegado al texto y a los botones** (N1). | `07-*`, `09-foco-teclado-*` |
| H7 | OK | «Ya le mandaste 1 tarea. La va a ver cuando entre.»; «Armar diagnóstico» secundario. Link de la materia: «eqb-Julia todavía no entró.», sin párrafo de cursos. | `04-ficha-*`, `05-*` |
| H9 | OK | Las pestañas arrancan en x=192 en Armar, Banco, Corregir, Importar y Guardadas. Queda un salto vertical de 10 px (N5). | `10-*` |
| H10 | OK | La X queda en el mismo lugar (317, 51) arriba y abajo, en los 4 pasos. | `14-*`, `16-*`, `20-*`, `22-*` |
| H11 | OK | Sin «Tenés 1 aviso sin leer»; la novedad de noviembre figura en «Antes» de la campanita. | `01-hoy-*`, `11-*`, `32-*` |
| H13 | OK | «Duplicar para otro alumno», «Quitar la tarea» y «Descargar» usan el color de texto pleno. | `07-*`, `43-*` |

**Regresión de curso** (`eqb-laura-1`, 1280): sin `?tarea=` la página está como siempre. Con `?pestaña=tareas&tarea=1500` se ve la planilla completa (24 filas, filtros, «Recordarles», «Recordarle» por fila, mismo mensaje con fecha), arriba, debajo del título. Con la 1499 (falta 1 de 24) no hay «Recordarles». Un `?tarea=` sin `pestaña=tareas` abre «Alumnos»; la app siempre arma el link con la pestaña. Sin regresiones visibles. Capturas `40-*`, `41-*`, `43-*`.

## Hallazgos nuevos

### N1 · P2 · El foco de «Quién hizo» queda pegado al contenido en el celular
- **Ve:** al llegar con teclado desde «Ver quién la hizo», a 390, el borde azul toca la «Q» del título, los botones y «En vivo» (`09-foco-teclado-390.png`). A 1280 está bien (16 px).
- **Por qué:** `max-sm:p-0` en `components/docente/grupo/tareas-del-grupo.tsx` (línea 520); solo quedan los 2 px de `outline-offset`.
- **Propuesta:** `max-sm:p-0` por `max-sm:-mx-2 max-sm:p-2` (mantiene la alineación, sin doble padding). Revisar lo mismo en la línea 445.
- Esfuerzo S (una clase). Impacto medio.

### N2 · P3 · La primera tarea todavía dice «grupo»
- **Ve:** 390, particular, al tocar «Mandar la tarea» recién revisada: «Preparando el grupo…» (`36-mandar-390.png`). Mientras no llega el plan, la modalidad es desconocida y cae en el texto de curso. Con el plan cargado dice «Preparando la materia…».
- **Propuesta:** en `components/share-quiz-dialog.tsx` (523), con modalidad `null` usar un texto neutro en `lib/textos.ts`: `preparandoSinModalidad: 'Preparando el envío…'`.
- Esfuerzo S. Impacto bajo.

### N3 · P3 · Particular con 0 o 1 alumno: plurales y «Mandada a» la materia
- **Ve:** «…un mensaje para pasarles.» sin alumnos (`36-*`), y en Mis tareas «Mandada a EQB-25 Matemática» cuando todavía no hay nadie (`44-*`).
- **Propuesta:** para particular, `un mensaje para pasarle.` (`lib/textos.ts` 1368) y, sin alumnos, `Lista en EQB-25 Matemática · todavía sin alumnos`.
- Esfuerzo S. Impacto bajo/medio.

### N4 · P3 · Materia creada desde Armar: el aviso sale dos veces
- **Ve:** el aviso fijo y además el flotante «Materia creada · … Ya podés armar tareas.», que a 390 tapa las unidades unos segundos (`34-*`).
- **Propuesta:** no disparar el flotante (`lib/textos.ts` 1247-1249) cuando se muestra el aviso fijo (8598-8599).
- Esfuerzo S. Impacto bajo.

### N5 · P3 · Salto vertical de 10 px entre pestañas de Tareas a 1280
- **Ve:** pestañas en y=143 en Armar y Guardadas, y=133 en Banco, Corregir e Importar (`10-armar-1280.png` contra `10-banco-1280.png`). La línea «1 de 2 alumnos · plan gratis» y el espacio de arriba no coinciden.
- **Propuesta:** mismo contenedor superior en las cinco.
- Esfuerzo S. Impacto bajo.

### N6 · P3 · En «Quién hizo» compiten otros primarios
- **Ve:** la acción útil, «Mandarle el link», es secundaria; más abajo «Armar diagnóstico» y «Ocultar» van en azul lleno (`07-quien-hizo-390.png`).
- **Propuesta:** con una tarea en la URL, «Armar diagnóstico» y «Ocultar» con `variante="secundario"` de `components/sistema/boton.tsx`.
- Esfuerzo S. Impacto bajo.

(H8 del informe anterior, el botón de comentarios sobre el contenido a 390, se sigue viendo: `07-quien-hizo-390.png`. No estaba en esta tanda.)

## 3 cambios de mejor impacto/esfuerzo
1. **N1:** dar aire al foco del panel a 390.
2. **N3:** singular y «todavía sin alumnos» para la particular.
3. **N2:** texto neutro mientras no se sabe la modalidad.

## Creado en staging (todo `eqb-`)
| Usuario | Qué | Id |
|---|---|---|
| `eqb-nueva-1` | Materia «EQB-25 Matemática» (Secundario 3er Año, 1 unidad, 5 temas), sin tarea | 4388 |
| `eqb-nueva-2` | Usuaria nueva (`eqb-nueva-2@staging.invalid`), docente particular | — |
| `eqb-nueva-2` | Materia «EQB-25 Matemática» y grupo `K3EC8T` | materia 4389, grupo 1283 |
| `eqb-nueva-2` | Tarea «… Distancia y 4 temas más · 22/12», 5 preguntas, mandada | 1911 (asignación 1516) |
| `eqb-nueva-2` | Invitado «eqb-Tomás Recorrido» | invitación 1350 |

En `eqb-laura-1` y en lo ya creado de `eqb-nueva-1` solo se miró.
