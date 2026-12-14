# LS372 · Enlaces internos rotos

Se juntaron los destinos internos que la app escribe (392 cadenas que empiezan con `/` en `app/`, `components/`, `lib/` y `hooks/`: `href`, `router.push`, `redirect`, textos de `lib/textos.ts`, `lib/navegacion.ts`, la ayuda contextual) y los de `content/` (ayuda y novedades en `.md`), y se contrastaron con las rutas reales: `page.tsx` y `route.ts` de `app/` (sin los grupos `(app)`, `(publica)`…, con segmentos `[x]` y `[[...x]]` como comodines), `sitemap`/`robots`/`manifest`, `public/` y el redirect de `next.config.mjs` (`/aulas/progreso`). Lo armado con `${variable}` entra con la variable como un segmento cualquiera.

## Roto y corregido

| Dónde | Qué pasaba | Arreglo |
|---|---|---|
| `lib/sesion-vencida.ts` `destinoParaVolverAEntrar` | Al vencerse la sesión de un invitado, la franja «Volver a entrar» lo mandaba a `/aula`, que no existe (solo hay `/aula/[codigo]`): un 404. | Si el invitado estaba en una página de grupo (`/aula/<código>`), vuelve a ella para entrar de nuevo con su nombre; si no, va al ingreso (`/sign-in?callbackUrl=…`), igual que una cuenta. Test en `components/sistema/aviso-sesion-vencida.test.tsx`. |

Para revisar: esa decisión de a dónde manda al invitado sin una página de grupo (el ingreso) es mía; si preferís otra pantalla, es una línea.

## Revisado y correcto

- Los otros 391 destinos tienen ruta, incluidos los dinámicos (`/teacher/grupos/${id}/imprimir`, `/ayuda/${slug}`, `/novedades/${slug}`, `/probar/primario`) y los que llevan `?query` o `#ancla`.
- Imágenes y enlaces de `content/` (13 capturas de ayuda y 2 portadas) existen en `public/`.
- Cadenas que parecen rutas pero son prefijos o filtros, no destinos (`lib/rutas-publicas.ts`, `app/robots.ts`, `lib/pwa.ts`, `lib/sentry-scrub.ts`, y los `pathname.startsWith('/teacher/grupos')` de `lib/navegacion.ts`): quedan afuera de la guardia.

## Guardia

`tests/enlaces-internos.test.ts`: (1) todo destino interno del código tiene ruta; (2) las imágenes y enlaces de `content/` existen; (3) los `/ayuda/<guía>` y `/novedades/<nota>` escritos a mano apuntan a un `.md` de `content/`; (4) autotest que detecta `/aula` sin ruta y deja pasar uno con ruta, uno dinámico y un prefijo.

## Dudosos

| Dónde | Duda |
|---|---|
| `lib/rutas-publicas.ts` lista `/twitter-image` | No hay `app/twitter-image`; es un prefijo público inocuo, pero sobra. |
| Destinos armados con una variable entera (`router.push(destino)`) | No se pueden contrastar sin ejecutarlos; la guardia solo ve los literales. |
