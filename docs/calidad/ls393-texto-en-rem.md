# LS393 · Tamaños de letra en rem

Con «solo agrandar el texto» (tamaño de letra del navegador o del sistema), un `text-[15px]` no se mueve; un `text-[0.9375rem]` sí. Se pasaron los 31 `text-[Npx]` de `app/` y `components/` a `text-[N/16rem]`: el mismo tamaño a zoom normal, así que no cambia nada a la vista.

Ninguno tiene equivalente exacto en las clases del sistema: `.cuerpo`, `.nota`, `.etiqueta`, etc. traen también peso, interlineado y espaciado (`.cuerpo` es 15 px pero en negrita 700, `.etiqueta` 11 px con 0,1em de espaciado), y siguen en px (ver «Para Mauro»). Por eso todos pasaron a rem arbitrario.

| Antes | Ahora | Usos | Dónde |
|---|---|---|---|
| `text-[10px]` | `text-[0.625rem]` | 4 | insignias de `classroom-student-dialog` y `teacher-quiz-review` |
| `text-[11px]` | `text-[0.6875rem]` | 4 | barra inferior del caparazón, contador de la campanita y del menú, `chip-tema` |
| `text-[15px]` | `text-[0.9375rem]` | 15 | campos de texto (código, buscar, agregar alumno, ficha, grupo, compartir…) e iniciales del menú |
| `text-[17px]` | `text-[1.0625rem]` | 5 | iniciales de alumno (3), logo en barra, campo de enlace en `share-quiz-dialog` |
| `text-[20px]` | `text-[1.25rem]` | 1 | logo fuera de la barra |
| `text-[27px]` | `text-[1.6875rem]` | 1 | cifra grande de `mis-alumnos` |
| `sm:text-[40px]` | `sm:text-[2.5rem]` | 1 | titular de la portada |

23 archivos, 31 reemplazos, sin cambios de lógica.

## Guardia
`tests/texto-en-rem.test.ts`: ningún `text-[Npx]` (con o sin variante) en `app/` ni `components/`. Lista de excepciones vacía y verificada (falla si una excepción deja de usarse): el ícono PWA y los mails no usan clases de Tailwind, así que no hizo falta ninguna. Estaba en rojo con 31 hallazgos y quedó en verde.

## Para Mauro
- Siguen en px las clases tipográficas de `app/tokens.css` (`.titulo-xl` 30, `.titulo-l` 25, `.titulo-m` 20, `.cuerpo-l` 16, `.cuerpo` 15, `.cuerpo-s` 14, `.nota` 12,5, `.etiqueta` 11) y sus interlineados. Pasarlas a rem es un cambio del generador (`tokens.json`), que no se tocó.
- Quedan también `leading-[14px]`, `leading-5` fijos junto a algunos de estos tamaños: con el texto muy agrandado el interlineado fijo de 14 px podría apretar; no se tocó.
- Sin migraciones ni variables.

## LS397 · Interlineados fijos

Los `leading-[Npx]` no crecen con el texto: con el tamaño de letra agrandado, 14 px de interlineado sobre una letra de 17 px se pisan los renglones. Se pasaron a proporción sin unidad, que da lo mismo a zoom normal (alto = proporción × tamaño).

| Antes | Ahora | Tamaño al que acompaña | Dónde |
|---|---|---|---|
| `leading-[14px]` | `leading-[1.2727]` | 11 px (`text-[0.6875rem]`) | barra inferior del caparazón, `chip-tema` |
| `leading-[21px]` | `leading-[1.5]` | 14 px (`cuerpo-s`) | cuerpo de `explicacion-markdown` |
| `leading-[19px]` | `leading-[1.357]` | 14 px (`cuerpo-s`) | encabezados de `explicacion-markdown` (2 usos) |
| `leading-[21px]` | `leading-[1.4]` | 15 px (`cuerpo`) | encabezado de nivel 1–2 de `explicacion-markdown` |

6 reemplazos en 3 archivos. La guardia `tests/texto-en-rem.test.ts` ahora también rechaza `leading-[Npx]` (con variantes); estaba en rojo con 6 hallazgos y quedó en verde. Los `leading-5`, `leading-tight` y similares ya son relativos o en rem: no se tocaron.

### `h-[Npx]` / `min-h-[Npx]`
No hay `h-[Npx]` en `app/` ni `components/`. Hay 4 `min-h-[Npx]`: las barras del caparazón (60/68) y del admin (56), el cargador (28) y la tarjeta de materia (170). Son pisos, no alturas fijas: el contenido las agranda si hace falta y no cortan texto, así que quedan. Las alturas fijas de botones con texto se resolvieron en LS384.

### Para Mauro
Las clases `.cuerpo`, `.nota`, etc. de `tokens.css` traen su interlineado en px (por ejemplo 21 px sobre 14 px). Es el mismo asunto del generador de tokens ya anotado arriba.

