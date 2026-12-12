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
