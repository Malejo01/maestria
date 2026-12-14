# LS234 · capturas antes y después a 390 px (11/12/2026)

Staging, sin IA, con datos ficticios `stg-ls234-` y `stg-ls234b-` (borrados al final: quedan 0 usuarios con esos prefijos). axe con las etiquetas `wcag2a` y `wcag2aa`. «Antes» es el estado de `loop4` previo al lote 51; «después», la punta `3e7cc3e7`. Los specs se corrieron desde fuera del repo y no se commitean.

| Pantalla | Antes | Después | axe antes → después |
|---|---|---|---|
| «Revisá y aprobá» (título largo) | `antes-1-revisa-y-aproba-390.png`, `antes-1b-...-completa.png` | `despues-1-revisa-y-aproba-390.png`, `despues-1b-...-completa.png` | 0 → 0 |
| Menú «Más» de la tarjeta | `antes-2-menu-mas-390.png` | `despues-2-menu-mas-390.png` | 0 → 0 |
| 404 con sesión docente | `antes-3-404-390.png`, `antes-3b-...-completa.png` | `despues-3-404-390.png`, `despues-3b-...-completa.png` | 0 → 0 (estado 404 en las dos) |
| «Sí / No» de compartir y puntajes de la encuesta (LS226) | — (sin «antes») | `ls226-1-...`, `ls226-2-compartir-si-390.png`, `ls226-3-encuesta-puntajes-390.png` | — → 0 |

## Qué cambia

- **LS230 · «Revisá y aprobá»:** antes el título se cortaba en «Tarea de…» entre «Volver» y «Todo guardado». Ahora «Volver» va solo, el título ocupa su línea (se corta con puntos suspensivos solo si no entra en dos) y el progreso («0 de 4 revisadas») queda junto a «Todo guardado» y «Guardar». «Aprobar todas y mandar» pasa a su línea.
- **LS228 · menú «Más»:** «Imprimir para los alumnos» ya no lleva el ícono de impresora (era el único del menú) y todas las líneas empiezan alineadas.
- **LS228 · 404:** se ve igual a 390; con la ruta inexistente `/teacher/ruta-que-no-existe-ls234` no se ve el marco del docente (se muestra la página sola), así que lo que cambió en LS228 (no sumar un segundo `main` dentro del marco) no se ejercita acá. axe da 0 en ambos estados.
- **LS226:** el elegido de «Sí / No» de compartir y de los puntajes y «Sí / Tal vez / No» de la encuesta lleva el tilde (los puntajes, en la esquina). Con «Sí» elegido: `Sí pressed=true` con tilde visible y los demás con el lugar reservado (invisible). Con puntaje 4 y «Sí» en la recomendación, ambos con tilde y `aria-pressed="true"`.

## Observaciones

- Con «Sí» elegido, el control se pliega a una línea («Compartís tu progreso con tu profe» y «Cambiar»); las capturas de LS226 salen después de «Cambiar».
- El indicador «Compiling…» de Next aparece en algunas capturas: es del servidor de desarrollo.
- Los puntajes de la encuesta se eligieron sin enviar (no se escribió nada de la encuesta). El «Sí» de compartir sí escribe, sobre la materia ficticia sembrada.
