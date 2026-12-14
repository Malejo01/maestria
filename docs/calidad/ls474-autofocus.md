# LS474 · `autoFocus` y foco inicial (WCAG 2.4.3, 3.2.1)

## Barrido

**`autoFocus` (JSX), 12 en 9 archivos.** Todos justificados menos uno:

| Archivo | Cant. | Veredicto |
|---|---|---|
| `compartir-informe.tsx`, `confirmar-cerrar-grupo.tsx`, `planilla-del-grupo.tsx`, `tareas-del-grupo.tsx`, `mis-alumnos.tsx`, `quitar-alumnos.tsx`, `quiz-borrador.tsx` | 1 c/u | OK: confirmación que se abre por un toque, foco en «Cancelar» (no en el botón destructivo) |
| `teacher-quiz-review.tsx` | 3 | OK: salir sin revisar, salir con cambios, quitar pregunta; todos en «Cancelar» |
| `entrada/ingreso-con-email.tsx` (código) | 1 | OK: el campo del código aparece al enviar el email, por acción de la persona |
| `entrada/ingreso-con-email.tsx` (email) | 1 | **Quitado**: es una pantalla a la que se llega navegando; en el celular abría el teclado sin pedirlo |

Ningún diálogo destructivo tenía el foco en el botón destructivo: no hubo nada que mover a «Cancelar».

**`.focus()` (88 llamadas).** Revisadas por tipo; ninguna corre sola al montar una pantalla con un campo:
- Error de campo (el foco vuelve al campo con el error, LS358): `campo-codigo`, `mis-aulas`, `link-de-grupo`, `crear-grupo`, `agregar-alumno`, `ficha-pedagogica`, `como-hago`, `empezar-con-el-programa`, autodidacta. OK.
- Respuesta a una acción (abrir un panel, pasar de paso, quitar algo): `bienvenida`, `cuestionario-de-muestra`, `compartir-con-profe`, `cambiar-nombre`, `feedback-button`, `share-quiz-dialog`, `quiz-engine`, `quiz-mode-dialog`, `recorrido`, buscador de la barra, devolución del foco. OK.
- Al montar: `revisar-cuestionario.tsx:121` (foco en el título, un `h1` con `tabIndex`, no un campo: no abre teclado) y `quiz-borrador.tsx:197` (la capa, que es un diálogo). OK.
- `editor-preparacion.tsx:65`: enfoca el selector sólo si la URL trae `?preparar=1`, es decir, la persona siguió un enlace que lo pide. OK, anotado.

## Guardia

`tests/autofocus.test.ts` (AST de TypeScript): recorre `app/` y `components/`, cuenta los atributos `autoFocus` por archivo y falla si hay uno fuera de la lista `PERMITIDOS` (con motivo) o más de los anotados. También falla si la lista tiene entradas que ya no existen. Antes del cambio, `ingreso-con-email.tsx` tenía 2 contra 1 permitido: rojo; ahora verde.

## Qué mirar en el navegador

`/sign-in` en el celular o con las herramientas de móvil: al cargar no debe abrir el teclado ni enfocar el email. Al enviar el email, el campo del código sí recibe el foco.

## Para el lead

Los `.focus()` no tienen guardia: son demasiado variados para decidir por AST. Si se quiere, un ítem aparte que exija que cada `.focus()` dentro de un `useEffect` sin dependencias de acción tenga comentario.
