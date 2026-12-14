# LS384 · Zoom al 200 % y texto agrandado (WCAG 1.4.4 y 1.4.10)

Revisión en el código de lo que se rompe con el texto al 200 % o a 320 px de ancho.

| Qué se buscó | Hallado | Qué se hizo |
|---|---|---|
| `truncate` sin forma de leer el resto | 30 elementos | **Texto fijo de la interfaz** (7: banner de vista previa, «Volver al editor», «Revancha», «Analizando…», «Explicar con IA», «Siguiente/Ver resultados», el título del paso de temas): `truncate` → `break-words`, parte renglón. **Datos** (nombres, correo, materia, detalle, tema; 20): se sumó `title={…}` con el mismo valor. **Detalle compuesto** de `quitar-alumnos`: parte renglón. |
| Botones con alto fijo (`h-11/12/14/16`) y texto adentro | 27 `<Button>`/`<Boton>` en 11 archivos (quiz-engine, quiz-mode-dialog, quiz-borrador, explanation-modal, subject-content, mis-materias, teacher-quiz-review) | `min-h-N h-auto whitespace-normal`: el alto de toque se conserva, crece con el texto y el rótulo puede partir (el `Button` vendido trae `whitespace-nowrap`; no se tocó `components/ui/`). |
| `overflow-hidden` que corta texto | 0 | Los con alto fijo son barras de progreso (`h-1.5`/`h-2`), sin texto. |
| `whitespace-nowrap` en textos largos | 23, todos fechas, números, celdas de tablas o `Nota/escala` | Sin cambios: son valores cortos, y las tablas ya desplazan en horizontal. |
| Campos con `h-11/12` | ~35 | Sin cambios: una línea, y `h-11` es `rem`, escala con el texto. |
| Tamaños en px | 31 `text-[Npx]` y las clases de tipografía de `tokens.css` (`.cuerpo`, `.nota`… en px) | Sin cambios (ver «Para Mauro»). |

## Guardia
`tests/zoom-y-reflujo.test.ts` (analizador en `tests/lib/zoom-y-reflujo.ts`, con el compilador de TypeScript): falla con un `truncate` (o `sm:truncate`…) sin `title`, y con un `<Button>`/`<Boton>` cuyo `className` tenga `h-11/12/14/16` a secas. Con autotests del analizador. Estaba en rojo (55 hallazgos) y quedó en verde.

## Para mirar en el navegador
`/` del quiz: zoom del navegador al 200 % y ventana de 320 px de ancho. Los botones de abajo («Siguiente», «Revancha», «Volver al editor») deben partir en dos renglones sin cortarse; el menú de usuario y las listas de alumnos muestran «…» y el nombre completo al pasar el mouse.

## Para Mauro
- Con zoom del navegador todo escala, porque el zoom multiplica los px. Con «solo agrandar el texto» (tamaño de letra del navegador/sistema) los px no se mueven: las clases de tipografía de `tokens.css` están en px (30/25/20/16/15/14/12,5/11). Pasarlas a `rem` es un cambio de `tokens.json`, no de componentes, y no lo toqué.
- `title` es una ayuda de mouse: en el celular no se ve. Para los datos con mucho texto (correo, materia larga) sería mejor dejar partir renglón; lo dejé como `title` para no desarmar filas de lista.
