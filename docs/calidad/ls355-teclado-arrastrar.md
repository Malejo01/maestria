# LS355 · Arrastrar y soltar sin mouse

## Qué hay

Ninguna pantalla de la app arrastra con el mouse: no hay librería de arrastrar y soltar (`dnd-kit`, `react-dnd` y similares no están en `package.json`) ni `draggable`, `onDrop` o `dataTransfer` en `app/` ni `components/`. Los tres tipos que *parecen* de arrastrar se operan ya con controles nativos:

| Tipo | Cómo se opera | Teclado | Blancos táctiles |
|---|---|---|---|
| Ordenar | Botones «Subir» y «Bajar» por elemento | Tab, Enter o Espacio | 44 px (`size-11`) |
| Completar «arrastrando» (`ddwtos`) | Se toca una palabra y después el hueco | Tab, Enter o Espacio | 44 px (`min-h-11`) |
| Emparejar | Una lista nativa (`<select>`) por elemento | Tab y flechas del navegador | 44 px (`h-11`) |

Es decir, la alternativa con botones que se pedía ya existía. No hizo falta agregar nada: la librería de arrastre no existe y no se instaló ninguna.

## Lo que faltaba (lector de pantalla), corregido

- **Ordenar:** al mover un elemento no se oía nada, y al reordenar el navegador podía soltar el foco. Ahora hay una región `role="status"` que dice «Paleolítico: lugar 2 de 3» y el foco vuelve al botón del elemento que se movió (si llegó al borde y su botón queda deshabilitado, pasa al otro botón del mismo elemento).
- **Completar «arrastrando»:** tomar, poner, sacar y soltar una palabra no se anunciaban, y no había forma de soltar una palabra tomada sin elegir un hueco. Ahora: región `role="status"` con «Tomaste «precio». Elegí un hueco, o Escape para soltarla.», «Pusiste «precio» en el hueco 1.», «Sacaste «precio» del hueco 1.», «Soltaste «precio».»; y Escape suelta la palabra (sin cerrar el diálogo que pueda haber alrededor). La consigna visible agrega «Escape para soltarla.».
- **Emparejar:** sin cambios; la lista nativa ya anuncia su nombre («Pareja de: X») y su valor.

## Tests

`components/quiz-answer-inputs/teclado.test.tsx` (con `userEvent`: Tab, Enter, Espacio y Escape; ocho casos, cinco en rojo antes del cambio y tres que ya pasaban): ordenar (mover con Enter y Espacio, anuncio, foco conservado y paso al otro botón en el borde, 44 px), completar (tomar, poner, soltar con Escape, sacar, 44 px), emparejar (llegar con Tab, elegir con el teclado, 44 px). Se ajustó un test viejo al texto nuevo de la consigna.

## Para Mauro

Textos nuevos en `TIPOS_MOODLE_TEXTOS` (`lib/textos.ts`): `ordenamiento.movido`, `huecos.anuncio.tomaste`, `puesta`, `sacada` y `soltaste`, y la frase «Escape para soltarla.» al final de `huecos.tocaHueco`.

Límite: los anuncios dependen de que el lector respete `role="status"`; no se probó con uno real, sólo con las reglas de accesibilidad de testing-library.
