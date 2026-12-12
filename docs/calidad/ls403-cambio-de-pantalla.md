# LS403 · Títulos de pestaña y anuncio al navegar

Rama `ls/ls403-cambio-de-pantalla` (sobre `loop4/integracion`).

## Cómo anuncia Next 16 el cambio de pantalla

Confirmado en `node_modules/next/dist/client/components/app-router-announcer.js`:

- Hay un anunciador de rutas (`role="alert"`, `aria-live="assertive"`, en un shadow DOM al final del `body`).
- Lee `document.title`; **solo si está vacío** usa el texto del primer `<h1>`.
- **Anuncia únicamente si el texto cambió** respecto de la pantalla anterior, y nunca en la primera carga.

Consecuencias para la app:

1. El layout raíz da un título por defecto y un `template` («%s · MaestrIA»), así que `document.title` nunca está vacío: el `h1` no entra como respaldo. Lo que se anuncia es el título de cada página (la base de LS364: `tests/titulos-de-pestana.test.ts`).
2. Dos pantallas consecutivas con el mismo título no se anuncian. Se revisó todo el árbol: el único caso real era `/probar` → `/probar/[nivel]` (los dos «Probar sin cuenta»). Los otros títulos repetidos (`imprimir` en cuatro hojas, `ingresar`, `invitación`) son páginas hermanas, no un paso a la siguiente.

## Lo que se corrigió

| Hallazgo | Cambio |
|---|---|
| `/probar/[nivel]` tenía el mismo título que `/probar`: elegir el nivel no se anunciaba | `generateMetadata`: «Probar sin cuenta · Primario» (texto nuevo `TITULOS.probarNivel` en `lib/textos.ts`). |
| Next 16 no mueve el foco al navegar (en `layout-router.js`: «resetting focus on navigation is deferred»). Si se navega con el teclado desde un enlace del contenido anterior, ese enlace desaparece y el foco cae en `<body>` | `FocoAlNavegar` (`components/caparazon/foco-al-navegar.tsx`, montado en el caparazón) y `lib/foco-al-navegar.ts`: tras cambiar la ruta o la búsqueda, **si el foco se perdió** (no hay elemento, es el `body` o ya no está conectado) lo lleva a `<main id="contenido" tabIndex={-1}>`, sin desplazar. Si el foco sigue en la barra, no lo toca. En la primera carga no hace nada. |

## Guardias

- `tests/cambio-de-pantalla.test.ts`: el anunciador de Next sigue leyendo `document.title` y comparando con el anterior (si una actualización lo cambia, avisa); ninguna página comparte el título estático con la página de la que cuelga (con el alias de `lib/textos` resuelto); `/probar/[nivel]` tiene título propio; ningún layout ni página escribe `<title>` a mano; el caparazón monta `FocoAlNavegar` y `#contenido` acepta foco.
- `lib/foco-al-navegar.test.ts` (5) y `components/caparazon/foco-al-navegar.test.tsx` (3: mueve si se perdió, no en la primera carga, no si el foco sigue en un enlace que existe).

## Para decidir

- El foco se mueve solo en el caparazón (las pantallas con barra). Las de `(focus)`, `(aula)` y la entrada no lo montan: son flujos de una pantalla con su propio manejo del foco; si querés, es el mismo componente en sus layouts.
- Mover el foco a `main` hace que el lector lea el nombre de la región además del título que anuncia Next; es el patrón habitual, pero cuesta una lectura más.
- Los cambios de pestaña dentro de una misma ruta (`?seccion=`, pestañas del grupo) siguen el título de `generateMetadata` con `searchParams`; no se probó en un lector real.
- No se miró en el navegador ni con un lector de pantalla.

## LS406 · El foco en las otras secciones

Rama `ls/ls406-foco-en-otras-secciones` (sobre `ls/ls403-cambio-de-pantalla`).

`FocoAlNavegar` estaba solo en el caparazón (`(app)` y `(publica)`). Ahora está en todas las secciones; en cada una se confirmó dónde cae el foco:

| Sección | Antes | Ahora |
|---|---|---|
| `(app)`, `(publica)` | `<main id="contenido" tabIndex={-1}>` del caparazón | igual |
| `(entrada)` y `(aula)` (comparten `MarcoDeEntrada`) | `<main>` sin `id` | `<main id="contenido" tabIndex={-1}>` con `outline-none`, y `<FocoAlNavegar />` en el marco |
| `(focus)` | `<div className="min-h-screen">`, sin landmark propio (algunas hojas traen su `<main>`) | el mismo `div` con `id="contenido"` y `tabIndex={-1}` |
| `/admin` | `<div className="min-w-0 flex-1">`; cada página trae su `<main>` | el mismo `div` con `id="contenido"` y `tabIndex={-1}` |

No cambia nada visible: `outline-none` como el del caparazón (un elemento que solo recibe foco por código no necesita anillo). Los `id` son únicos: cada ruta pasa por un solo marco. `FocoAlNavegar` ahora trae su propio `Suspense` (`useSearchParams` lo pide en las pantallas estáticas de la entrada, como `sin-conexion`).

### Guardia

`tests/cambio-de-pantalla.test.ts`: las seis secciones existen (si aparece una nueva, el test lo avisa); cada una monta `<FocoAlNavegar />` y tiene su `#contenido` con `tabIndex={-1}`, o figura en `EXCEPCIONES` con el motivo (hoy vacía).

### Para decidir

- En `(focus)` y `/admin` el foco va a un `div`, no a un landmark: el lector no anuncia nada al recibirlo (solo el título de Next). Si preferís que anuncie «principal», habría que pasar el `<main>` de cada página al layout, que toca muchas páginas.
- No se probó en navegador ni con lector.
