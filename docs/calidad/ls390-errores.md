# LS390 · Errores de render por sección

## El problema

Había solo `app/global-error.tsx` (último recurso: reemplaza el `<html>`, no carga estilos, sin barra) y `app/not-found.tsx`. Un error al dibujar cualquier pantalla (un dato que llega raro, un `undefined` en un componente) subía hasta el layout raíz y tiraba toda la app a `global-error`: la persona perdía la barra, el marco y el modo oscuro, y solo podía «Recargar».

## Qué se hizo

Un `error.tsx` por segmento con layout propio: `app/(app)`, `app/admin`, `app/(publica)`, `app/(entrada)`, `app/(aula)` y `app/(focus)`. Next dibuja un `error.tsx` **adentro** del layout de su segmento: la barra, el caparazón y los proveedores siguen en pie y solo la pantalla rota se reemplaza. Los seis son iguales y finos: llaman a `PantallaDeError` (`components/layout/pantalla-de-error.tsx`) con su sección y su «inicio».

La pantalla: isotipo, `h1` «Algo se rompió de nuestro lado», una frase en voseo, **«Probar de nuevo»** (llama a `reset()`, que vuelve a intentar dibujar el segmento) e **«Ir al inicio»** (a `/admin` en el admin, a `/` en el resto: `/` redirige por rol, docente a `/teacher`, alumno o invitado a `/aulas`). Va dentro de `role="alert"`, con componentes de `components/sistema/` (`Boton`, `Isotipo`) y solo clases de tokens; los textos están en `ERROR_DE_SECCION` de `lib/textos.ts`.

Sentry: `Sentry.captureException(error, { tags: { seccion, origen: 'error.tsx' }, extra: { digest } })` en un efecto. La pantalla **no muestra** `error.message`, ni la pila, ni el digest.

## Lo que no se hizo, y por qué

- **`not-found.tsx` por sección:** no hace falta. Hay 29 páginas que llaman a `notFound()`, pero la 404 de `app/not-found.tsx` ya se adapta al marco (LS228: si está dentro del caparazón suelta su propio `main`; BD10: «Ir al inicio» según el rol), así que no cae «fuera de contexto». Un `not-found.tsx` por sección sería la misma pantalla repetida.
- **`error.tsx` en el layout raíz:** un `error.tsx` no atrapa errores del layout de su propio segmento. Los errores del layout `(app)` (por ejemplo, que `getSession()` falle) siguen subiendo a `global-error`; ahí no hay marco que conservar. Para atraparlos habría que envolver los layouts con `try/catch` y devolver una pantalla sin caparazón: no lo pidió el ítem.
- Los errores de rutas `app/api/*` no pasan por acá (devuelven JSON).

## Tests (`tests/errores-por-seccion.test.tsx`, 31)

Para cada una de las seis secciones: título como único `h1` dentro de `role="alert"` y detalle en voseo; «Probar de nuevo» llama a `reset` una vez; «Ir al inicio» apunta al inicio de la sección; avisa a Sentry una sola vez con su sección y el digest; y no aparece el mensaje del error, la ruta del servidor ni el digest. Más un candado: cada segmento con layout propio tiene su `error.tsx`.

## Para mirar en el navegador

Para ver una: lanzar un error a propósito en una pantalla de la sección (por ejemplo, un `throw` temporal en el componente de `/aulas`) con `npm run dev:staging`: debe quedar la barra y, en el medio, la pantalla de error; «Probar de nuevo» vuelve a dibujar la pantalla. En el modo desarrollo Next muestra además su overlay de errores encima; en producción (`next build`) no.

## Verificación

`npx vitest run tests/errores-por-seccion tests/sistema-de-diseno`: verdes; `tsc` y eslint limpios. Sin migraciones ni dependencias.
