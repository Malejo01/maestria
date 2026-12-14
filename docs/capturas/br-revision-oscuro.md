# Revisión del modo oscuro de las pantallas BR (LS203)

Qué se miró: las 26 capturas `*-oscuro*` de `docs/capturas/br7/` (admin a 1280 y 390; Agus a 390 y 320). Las 320 salen del mismo código que las 390 y se revisaron de muestra, no una por una. `docs/capturas/br1/`, `br2/` y `br3/` **no tienen capturas en oscuro** (solo en claro): ese tramo quedó sin mirar. Propuesta en el punto 8.

Cómo se midió: las capturas sirven para ver, pero el contraste se calculó con los valores de `[data-theme="oscuro"]` en `app/tokens.css` (fórmula de WCAG 2.1). Pares relevantes:

| Par (oscuro) | Contraste | Veredicto |
|---|---|---|
| `texto` / `superficie-base` | 17,0 | pasa |
| `texto-suave` sobre base, tarjeta, suave, tenue, `logrado-fondo`, `flojo-fondo` | 7,4 · 6,8 · 5,5 · 6,3 · 5,4 · 5,8 | pasa (mínimo 4,5) |
| `logrado` sobre `logrado-fondo` («Lo que ya sabés», «Bien») | 5,9 | pasa |
| `flojo` sobre `flojo-fondo` («Lo que tenés que reforzar», «Flojo») | 6,4 | pasa |
| `accion` sobre base, tarjeta, tenue | 5,4 · 5,0 · 4,7 | pasa |
| `texto-sobre-accion` sobre `accion` (botón principal) | 5,6 | pasa |
| **`accion` sobre `superficie-suave`** | **4,07** | **no pasa** |
| **`accion` sobre `logrado-fondo`** | **3,96** | **no pasa** (no aparece hoy en las pantallas BR) |
| `borde-fuerte` sobre tarjeta / base | 1,7 / 1,85 | por debajo de 3:1 (ver P2-2) |
| `borde` sobre tarjeta / base | 1,25 / 1,36 | decorativo: separa tarjetas, se ve en las capturas |

**P1: ninguno en las pantallas BR.** Todo el texto de las pantallas BR pasa AA en oscuro. Los estados de aviso, error y éxito se distinguen: verde `logrado` sobre fondo verde oscuro, naranja `flojo` sobre fondo marrón, azul de acción sobre azul tenue. Ninguno depende solo del color: todos llevan palabra («Bien», «Flojo», «Sin datos», «Lo que ya sabés»). No hay rojo, como pide el sistema. Por eso no toqué código.

## P2

**1. Los estados de un programa se leen igual: «Borrador», «Publicado» y «Archivado» son el mismo texto blanco en negrita** (`admin-programas-lista-1280-oscuro`). En oscuro (y en claro) no hay color ni etiqueta que distinga uno de otro; hay que leer la palabra. Con una lista larga, Mauro no ve de un vistazo qué falta publicar.
Propuesta: una etiqueta chica con borde y color distinto por estado (Publicado en `logrado` sobre `logrado-fondo`; Borrador en `texto-suave` con borde; Archivado en `texto-suave` apagado). Es la lista de `/admin/programas`: **va para BR9 / prog-b, no lo toqué**.

**2. Los bordes de los controles no llegan a 3:1 (WCAG 1.4.11).** `borde-fuerte` es el borde de los campos de texto, las casillas sin marcar, los botones secundarios y los botones de elegir («Cuestionario», «5 preguntas»). En oscuro mide 1,7:1 sobre la tarjeta; en claro, `#c8cdd6` sobre blanco, algo parecido. En las capturas se ven, pero un campo vacío sobre una tarjeta oscura casi se confunde con ella (por ejemplo «Código de descuento», `admin-editor-publicado-con-link-1280-oscuro`). Es de todo el sistema, no solo de BR.
Propuesta: un token nuevo `borde-control` con 3:1 contra tarjeta y base en las dos temas (en oscuro, alrededor de `#6b7587`), usado solo en campos, casillas y botones. Se cambia en `tokens.json` (el CSS es generado). Es una decisión de diseño para Mauro; no la hice.

**3. `accion` sobre `superficie-suave` da 4,07:1 en oscuro.** Pasa en claro. Afecta al texto de color de acción sobre ese fondo: las iniciales de los avatares (`menu-usuario.tsx`, `ficha-alumno.tsx`, `ficha-invitacion.tsx`, `mis-alumnos.tsx`; 15 a 17 px extra negrita, no es «texto grande») y los íconos de `dominio-por-tema.tsx`, `intento-del-historial.tsx` y `mis-materias.tsx` (los íconos solo necesitan 3:1 y pasan). No aparece en las capturas BR.
Propuesta: subir `--accion` en oscuro de `#5b82ff` a `#6a8dff`: 4,6:1 sobre suave y 5,65 sobre tarjeta, y el botón principal mejora (texto oscuro sobre fondo más claro: 5,6 a 6,3). Se cambia en `tokens.json`. Lo dejé como propuesta porque mueve el color de marca en todo el modo oscuro.

## P3

**4. El estado «elegido» de las opciones se distingue solo por el borde azul y un tinte muy leve** («Cuestionario» / «Trabajo práctico», «5 / 10 / 20 preguntas», en `agus-su-materia-compartir-390-oscuro`). El borde azul se ve (5,0:1 contra la tarjeta), pero no hay marca que no dependa del color. Propuesta: un tilde a la izquierda o el fondo `accion-tenue` más marcado. Es `autodidacta/[id]`: **anotado, es de BR11/12**.

**5. El botón principal deshabilitado, en oscuro, parece un botón azul tenue activo.** «Empezar» y «Enviar» deshabilitados usan `superficie-suave` (`#1e2a4d`, azulado) con texto `texto-suave`; los botones «10 preguntas en 15 minutos» del simulacro usan un azul tenue parecido. Pasa contraste (5,5:1), pero cuesta distinguir «deshabilitado» de «tenue». Propuesta: en oscuro, deshabilitado sobre `superficie-tarjeta` con borde `borde` (sin tinte azul). Lo define `components/sistema/boton.tsx` (LS171): lo anoto, no lo cambio porque mueve todos los botones del sistema.

**6. Las flechas de subir y bajar deshabilitadas del editor casi desaparecen** (`admin-editor-*-oscuro`: la primera unidad no puede subir). Es lo esperado de un deshabilitado, pero queda a medio camino: se ve el cuadro y no el ícono. Propuesta: dejar el ícono en `texto-suave` con el cuadro más tenue, o no dibujar el botón cuando no se puede mover. Es el editor: **BR8/BR9, anotado**.

**7. Detalles de las capturas, no de la app.**
- Con `fullPage`, la barra de arriba y la de abajo del celular (sticky) aparecen en el medio de la imagen (`agus-cuando-rendis-con-fecha-y-casilla-390-oscuro`, `agus-encuesta-con-respuestas-390-oscuro`). No es un defecto de la pantalla.
- La insignia «N» de Next.js tapa «Volver a la app» del panel (solo en desarrollo).
- En las capturas altas del panel el fondo del menú lateral termina a la altura de la ventana.
- El campo de archivos de «Subir programas» muestra «Choose Files No file chosen» en inglés y sin estilo; ya figura como punto 25 de `br-revision-ux.md`.

**8. Faltan capturas en oscuro de `br1/`, `br2/` y `br3/`.** Son las pantallas del primer recorrido (programas vacío, tres borradores, editor, link, lista a 390 y las de BR2 y BR3). Propuesta: sumar el modo oscuro al spec `e2e/br7-recorrido.spec.ts` o repetir esas pantallas con un spec corto, y mirarlas con esta misma lista.

## Lo que está bien en oscuro

- Las tres tarjetas de estado de la materia de Agus se distinguen sin depender solo del color: «Hoy» (borde azul), «Lo que ya sabés» (verde) y «Lo que tenés que reforzar» (naranja), cada una con su rótulo.
- «Bien» (verde) y «Flojo» (naranja) en «Alumnos y números» son legibles y llevan la palabra.
- El aviso «Tenés el código NOVALE-27» (azul tenue sobre base) se ve y se lee (texto 17:1).
- El enlace «Alumnos y números» y el «Volver a Programas» (`accion` sobre base, 5,4:1) pasan.
- Las superficies se separan: base, tarjeta y tarjetas anidadas se distinguen por el borde `borde` (1,25 a 1,36 contra el fondo): es decorativo y se ve.
- El foco `#8ca6ff` es visible sobre todas las superficies (7,4:1 sobre tarjeta).
