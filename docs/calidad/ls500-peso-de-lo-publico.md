# LS500 · Lo que pesa lo público

Páginas: la portada (`app/(entrada)/page.tsx`), `/profes`, `/precios`, `/sign-in`, `/ayuda` y `/ayuda/[slug]`.

## 1. Imágenes

| Imagen | Dónde | `sizes` | `priority` | Peso |
|---|---|---|---|---|
| Capturas de los dos caminos (`public/portada/*.png`) | portada, tarjetas debajo del texto | `(min-width: 768px) 320px, 100vw` (`fill`) | no | `particulares.png` 52 KB; el resto menos |
| Capturas de `/profes` (`public/profes/*`) | `/profes`, sección «pantallas» | `(min-width: 640px) 576px, 100vw` | no, `loading="lazy"` | menos de 50 KB cada una |
| Póster del reel (`fill`) | `/profes`, sección de video | `(min-width: 640px) 576px, 100vw` | no, `loading="lazy"` | chico |
| Capturas de la ayuda (`public/ayuda/*.png`) | `/ayuda/[slug]` | `(min-width: 672px) 620px, 100vw` | no | 54 a 110 KB |

- Toda `<Image fill>` ya tenía `sizes`. Ahora lo exige una guardia (abajo).
- **No hay una imagen que sea el LCP.** El primer bloque de cada página pública es texto y el logo (SVG); las imágenes están debajo (en la portada, en tarjetas después del encabezado; en `/profes`, tras el texto y el botón). Por eso ninguna lleva `priority` (ponerlo en una imagen que no es lo primero que se ve **resta** a lo que sí lo es). Si el diseño cambia y una captura sube arriba de todo, es la que lleva `priority`.
- **Archivos de `public/` que pasan de 200 KB:** uno solo, `public/profes/reel.mp4` (667 KB). No es una imagen: lo carga `VideoDelReel` (componente de cliente) solo cuando la persona lo pide; hasta entonces se ve el póster. Ninguna imagen pasa de 110 KB. Mayores: `ayuda/reportar.png` 110 KB, `ayuda/grupo.png` 85 KB, `ayuda/mis-tareas.png` 79 KB.
- **Propuesta (asset, no aplicada):** pasar las capturas de `public/ayuda/` y `public/portada/` a WebP/AVIF ahorraría del orden de un 40 a 60 % (unos 250 KB entre las 9 más pesadas); `next/image` ya las sirve en WebP/AVIF al navegador que lo acepta, así que el ahorro real en la red es menor: aplica sobre todo al archivo de origen y al tiempo de build. No hace falta tocarlas para lo público.

## 2. Fuentes

`app/layout.tsx` usa `next/font/local` con archivos propios (sin descarga en build), `display: 'swap'` y `adjustFontFallback: 'Arial'` (sin salto de diseño, LS431).

| Familia | Archivo | Tamaño | Rango de pesos del archivo | Pesos que se usan |
|---|---|---|---|---|
| Plus Jakarta Sans | `app/fonts/plus-jakarta-sans-latin-variable.woff2` | 27 KB | 200 a 800 | 700 y 800 (títulos de `app/tokens.css`) |
| Inter | `app/fonts/inter-latin-variable.woff2` | 48 KB | 100 a 900 | 400, 500, 600, 700, 800, 900 (`font-normal` ×33, `font-medium` ×44, `font-semibold` ×491, `font-bold` ×230, `font-extrabold` ×8, `font-black` ×8) |

Son fuentes **variables** y solo de subconjunto latino: un único archivo por familia, no uno por peso, así que «solo los pesos que se usan» no se traduce en menos archivos. Lo único recortable sería limitar el eje de peso al rango usado (Jakarta 700 a 800, Inter 400 a 900), lo que hay que hacer con una herramienta de subconjuntos sobre el `.woff2` (cambio de asset): ahorro estimado de 5 a 10 KB en Jakarta, nada en Inter. Propuesta, no aplicada.

## 3. JS del cliente

- **`next build` no se puede completar en este árbol**: con Turbopack falla por `node_modules` enlazado fuera de la raíz del proyecto, y con `--webpack` compila pero **falla el chequeo de tipos en 4 páginas** (aviso aparte a `team-lead`: `aulas`, `history`, `precios` y `embudo`, por `searchParams` con `= {}`). Sin ese paso, `next build` no imprime la tabla de «First Load JS». Medí lo que sí queda en `.next/static/chunks`: el peso gzip del **chunk propio de cada página** y de cada layout, más la base común.

| Ruta | Antes (gzip) | Después (gzip) |
|---|---|---|
| Base común (polyfills, webpack, main-app, framework) | 240.046 bytes | 240.046 bytes |
| `/` (portada) | 1.217 | 1.217 |
| `/profes` | 4.112 | 4.112 |
| `/precios` | 4.779 | 4.779 |
| `/sign-in` | 7.327 | 7.327 |
| `/ayuda` | 6.936 | 6.936 |
| `/ayuda/[slug]` | 2.842 | 4.362 |
| layout de entrada, de lo público y raíz | 2.665 / 476 / 3.838 | igual |

  El chunk propio de `/ayuda/[slug]` sube 1,5 KB porque ahora incluye las referencias a los componentes de cliente que dibuja el markdown (el envoltorio de las fórmulas y la caja desplazable); lo que antes iba en un chunk compartido (el componente, su interpretación del Markdown) ya no viaja a esa página. **El First Load JS total de la ruta no se pudo medir** sin el manifiesto completo del build: el efecto neto esperado es una baja de unos pocos KB, sin garantía. Si Mauro prefiere no depender de una suposición, es un cambio chico de revertir (ver abajo).
- **Componentes de cliente de lo público revisados:** `Aparecer` (animación con `useEffect` y Framer Motion), `Bienvenida`, `CampoCodigo`, `EmpezarProfes`, `VideoDelReel`, `OtrosPlanes` (con estado y animación), `ComoHago`, `PixelDeMeta` y `Caparazon`/`AppGuards` del layout: todos usan estado, efectos o manejadores; ninguno puede pasar a servidor sin cambiar lo que hace.
- **Pasó a servidor:** `components/explicacion-markdown.tsx`. No tenía estado ni efectos (el único hook era un `useMemo` sobre una función pura) y se usa en `/ayuda/[slug]` y `/novedades/[slug]`. Se le sacó `'use client'` y el `useMemo`. Dentro de los componentes de cliente que lo importan (el cuestionario, los resultados) se comporta igual que antes. Para revertirlo: volver a poner `'use client'` y el `useMemo`.
- Otra palanca, sin hacer: `LaTeXRenderer` importa `katex/dist/katex.min.css` en el módulo, así que cualquier página que dibuje una explicación (la ayuda, las novedades) carga el CSS de KaTeX aunque no tenga fórmulas. Cargarlo bajo demanda cuando aparece la primera fórmula ahorraría ese CSS (decenas de KB) en esas dos páginas; toca el componente que usan el cuestionario y los resultados, por eso no lo hice aquí.

## 4. Terceros

- **Píxel de Meta** (`components/publico/pixel-de-meta.tsx`): `<Script strategy="afterInteractive">`, y solo con consentimiento y un id válido. Inyecta `fbevents.js` con `async`. No bloquea.
- **`@vercel/analytics`** (`<Analytics />` en `app/layout.tsx`): su propio componente, carga después de hidratar.
- **Script del tema** (`SCRIPT_TEMA`, en línea en `app/layout.tsx`): bloqueante a propósito y de unas pocas líneas, para que el tema oscuro no parpadee.
- Sin otros scripts externos.

## Guardia nueva

`tests/imagenes-publicas.test.ts` (compilador de TypeScript, `app/` y `components/`): toda `<Image fill>` lleva `sizes`; el `sizes` es un texto fijo; `priority` solo con motivo en una lista (hoy vacía); todo `<Script>` de next carga con `afterInteractive` o `lazyOnload`.

## Verificación

tsc y eslint limpios en lo tocado; el test nuevo y los de `explicacion-markdown`, `app/(publica)`, `components/publico` y `components/muestra` en verde. Sin migraciones ni variables.
