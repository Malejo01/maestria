# LS431 · Estabilidad visual (CLS) y primera carga

## Imágenes, videos e iframes

Inventario (todo `<img>`, `next/image`, `<video>`, `<iframe>` en `app/` y `components/`): 8 usos, todos con lugar reservado.

| Dónde | Cómo reserva |
|---|---|
| `app/(entrada)/page.tsx` (3 capturas de los caminos) | `Image fill` dentro de `aspect-[4/3]` |
| `app/(entrada)/page.tsx` (video de la portada) | `iframe` dentro de `aspect-video` |
| `app/(entrada)/profes/page.tsx` (3 pantallas) | `width`/`height` + `h-auto w-full` |
| `app/(entrada)/profes/page.tsx` (póster del reel) | `fill` dentro de `aspect-video` |
| `components/profes/video-del-reel.tsx` | dentro de la misma caja `aspect-video` |
| `app/(publica)/ayuda/[slug]/page.tsx` | `width`/`height` |
| `app/icono-pwa/[variante]/route.tsx` | `width`/`height` (es una ruta que dibuja un PNG, no una pantalla) |

`priority`: ninguna imagen está en el primer pantallazo (la portada abre con el título, los botones y, recién abajo, los caminos; no hay logo de imagen: es SVG/componente). Todas quedan lazy por defecto, que es lo correcto; poner `priority` en las capturas de los caminos las competiría con el CSS y la fuente. La guardia marca la contradicción `priority` + `loading="lazy"`.

## Fuentes

`app/layout.tsx` usa `next/font/local` con las dos variables (Plus Jakarta Sans, Inter), `display: 'swap'` y archivos versionados (se precargan solos). Faltaba dejar explícito el ajuste del respaldo: `adjustFontFallback: 'Arial'` en las dos, que hace que `next/font` emita un respaldo con `size-adjust`/`ascent-override` iguales a la métrica de la fuente real, así el texto no se corre al llegar la fuente. Era el valor por omisión; ahora está escrito y la guardia lo exige.

## Avisos que llegan después de un fetch (sin cambiar; propuesta para Mauro)

`AvisoDeReporte` (el de «tu reporte se corrigió») se decide tras un fetch en cada carga; cuando llega, la franja del `Aviso` (en el flujo, bajo la barra) empuja la página hacia abajo. Se probó superponerla y se revirtió: tapa título o botones y esconde el foco (WCAG 2.4.11), y es un cambio visible que no está decidido. `aviso.tsx` queda como estaba.

Opciones:
1. Superponer: alto 0 en el flujo y la franja `absolute` sobre fondo opaco hasta «Entendido». Sin salto, pero tapa lo de arriba; habría que dejar el foco fuera de la zona tapada.
2. Reservar alto fijo mientras hay un reporte pendiente (se sabe del dato guardado en el navegador antes del fetch, o con un alto mínimo desde el primer render): sin salto y sin tapar, a costa de un hueco para quien no tiene reporte.

No se tocó el urgente (`AvisoSesionVencida`: sticky, nace de un evento). `AvisoInvitado`/`AvisoVistaPrevia` son estáticos; `OfrecerInstalar` decide al montar.

## Guardia

`tests/lib/espacio-reservado.ts` + `tests/espacio-reservado.test.ts` (8 tests y 1 `it.todo` del aviso: 6 autotests del analizador, el recorrido del repo, las fuentes). Motivos: `imagen-sin-tamano`, `fill-sin-caja`, `medio-sin-caja`, `priority-y-lazy`. No hay excepciones.

## Para revisar

- La guardia de fuentes se escribió con el cambio (no se vieron en rojo antes); el analizador de imágenes sí tuvo dos autotests en rojo (error de padre JSX) y se corrigió.
- No se midió CLS con Lighthouse: el build no corre en este worktree.
