# LS352 · Lo correcto y lo incorrecto, no sólo por color ni por ícono

Pregunta: después de responder, ¿lo correcto, lo incorrecto o «tu respuesta» se transmite sólo con color o con un ícono? Se revisó cada tipo de pregunta (`components/quiz-answer-inputs/*`), la pantalla de resultados, la revisión del intento en el historial, la vista de la docente y la vista en vivo.

Opción múltiple (nombre «… (correcta)» / «… (tu respuesta, incorrecta)») y verdadero/falso (LS348) ya lo decían con palabras.

## Reales, corregidos (un test por tipo)

| Tipo / pantalla | Qué decía sólo el color o el ícono | Ahora |
|---|---|---|
| Varias correctas (`multiple-response-input`) | La marcada que acertó (borde verde) y la marcada que sobraba (borde rojo y «x»); sólo «Era correcta y no la marcaste» tenía texto | Texto oculto dentro de la opción: «(correcta)» / «(la marcaste y no era correcta)» |
| Ordenar (`ordering-input`) | Cada elemento: tilde o «x» y borde | Texto oculto: «(bien)» / «(incorrecto)» |
| Emparejar (`matching-input`) | Cada renglón: tilde o «x»; sólo el errado tenía «Correcta: …» | La lista se nombra «Pareja de: X (bien)» o «(incorrecto)» |
| Completar huecos, listas y arrastrar (`gaps-input`) | Cada hueco: borde verde o rojo | El nombre del hueco termina en «(bien)» o «(incorrecto)» |
| Vista de la docente (`VistaDePregunta`, opción múltiple y varias correctas) | La correcta: fondo verde y tilde | Texto oculto «(correcta)» en la fila |
| Revisión del intento en el historial (`detalle-del-intento`) | El ícono «Bien»/«Mal» llevaba `aria-label` sin `role`, que muchos lectores ignoran en un svg suelto | `role="img"` |

Tests: `components/quiz-answer-inputs/correccion-sin-color.test.tsx` (cuatro tipos, más el caso «antes de enviar no hay corrección»), `components/teacher-quiz-review.vista.test.tsx` y un caso nuevo en `detalle-del-intento.test.tsx`. Se ajustó un test viejo de emparejar al nombre nuevo.

## Revisados sin cambio

- **Numérica, respuesta corta y calculada (usa la numérica):** el campo se pinta de verde o rojo, pero el veredicto de la pregunta entera lo dice un título visible, «Correcto» / «Incorrecto», en la tarjeta de comentarios del motor (y, si falló, «Respuesta correcta: …»). Es un solo campo: no hay un elemento que distinguir del resto.
- **Resultados:** las listas están bajo «Respuestas Correctas» y «Respuestas incorrectas», cada respuesta con «Tu respuesta:» y «Correcta:». Con texto.
- **Vista en vivo del docente:** cada casilla tiene `aria-label` con el estado, y el detalle dice el veredicto.
- **Cuestionario de muestra:** región `role="status"` con «acertó» o «erró».
- **Respuesta corta revisada por la docente / corrección de cortas:** texto «bien» o «mal» visible.
- **Completar con una palabra (`missing-word`):** la palabra que se ve en la oración se pinta de verde o rojo, pero las opciones de abajo son una opción múltiple que ya lo dice.
- **Ensayo:** no tiene veredicto automático.

## Dudoso, para decidir (no se tocó)

El veredicto de la pregunta («Correcto» / «Incorrecto») del motor es un título visible, no una región viva: un lector de pantalla que no navega por títulos no lo oye al enviar. El cuestionario de muestra sí tiene `role="status"`. Pasar el del motor a una región viva es un cambio de comportamiento del foco y de la lectura, por eso se deja para decidir.

## Para Mauro

- Textos nuevos en `ETIQUETAS_ACCESIBLES.correccion` (`lib/textos.ts`): `correcta`, `sobraba`, `bien` y `mal`, todos entre paréntesis para que se lean como el sufijo de la opción.
- La rama sale de `ls/ls348-alt` (no de `loop4`: LS348 todavía no está en `loop4` y estos textos reusan lo que LS348 agregó en `ETIQUETAS_ACCESIBLES`). Al mergear LS348 primero, el diff de LS352 queda sólo con lo suyo.
