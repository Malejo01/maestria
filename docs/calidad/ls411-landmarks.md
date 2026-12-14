# LS411 · Puntos de referencia (landmarks)

Rama `ls/ls411-landmarks` (sobre `ls/ls406-foco-en-otras-secciones`).

## Qué había

Medido con el compilador de TypeScript sobre el JSX real (no con regex): por pantalla, el `<main>` de los layouts de arriba, el de la página y el de los componentes que importan.

| Sección | Antes | Problema |
|---|---|---|
| `(app)`, `(publica)` | uno (el del caparazón) | ninguno |
| `(entrada)`, `(aula)` | uno (el del marco de entrada) | ninguno |
| `/admin` | `<main>` en **cada página** y un `<div>` en el layout | el foco de LS406 caía en un `div` sin rol; el `<main>` cambiaba de nodo en cada pantalla |
| `(focus)` | el `<main>` lo traían 3 hojas (`examen-impreso`, `tarea-impresa`, la página del informe del grupo); `diagnostico-impreso` **no tenía ninguno** | una pantalla sin `<main>` y las demás con uno propio |

`<nav>`: los once tienen `aria-label`. Los que conviven en una pantalla se distinguen («Principal», «Principal, barra de abajo», «Dónde estás», «Secciones del grupo», «Legales»…). Los dos de `/admin` (pestañas del celular y barra lateral) tienen la misma etiqueta, pero uno es `md:hidden` y el otro `hidden md:flex`: nunca se ven juntos.

`<header>` / `<footer>`: los de las páginas van dentro del `<main>` (o de una `<section>`/`<article>`), donde el navegador no les da rol de `banner` ni de `contentinfo`, así que no se confunden con los del caparazón. Los únicos con rol son los del caparazón, el marco de entrada y la barra de `/admin`, que están fuera del `<main>`.

## Qué se hizo

- `/admin`: el layout ahora tiene el único `<main id="contenido" tabIndex={-1}>`; las 13 páginas que traían el suyo pasan a `<div>` (codemod mecánico `<main` → `<div`, sin tocar clases ni hijos).
- `(focus)`: el layout tiene el `<main id="contenido" tabIndex={-1}>`; `examen-impreso`, `tarea-impresa` y la página del informe del grupo pasan a `<div>`. Con eso `diagnostico-impreso` deja de quedarse sin `<main>`.
- Lo visible no cambia: los `<div>` conservan sus clases. El foco de LS406 ahora cae en un landmark.

## Guardia

`tests/landmarks.test.ts` (131 pruebas, con el compilador de TS):

- Por cada `page.tsx`: layout raíz + layouts de arriba + página + todo lo que importan (recursivo) dibujan **exactamente un** `<main>` (o `role="main"`).
- Excepciones, con motivo y sin sobrantes: los `<main>` alternativos que nunca están junto al del marco (cuestionario y resultados a pantalla completa de LS5, la puerta del alta, el 404) y la rama del layout de `(publica)` que, sin sesión, dibuja el marco de la entrada en lugar del caparazón.
- `/admin` y `(focus)`: el `<main id="contenido" tabIndex={-1}>` es del layout y ninguna página de la sección tiene otro.
- Todo `<nav>` de `app/` y `components/` tiene `aria-label`, y los de una misma pantalla tienen etiquetas distintas (con la excepción de `/admin`, con motivo).
- Autotest de los dos contadores.

## Para decidir

- La comparación de etiquetas es por la expresión (`T.etiqueta`): dos constantes con el mismo alias y valor distinto de archivos diferentes pasarían por distintas aunque dijeran lo mismo. Hoy se revisaron a mano y son distintas.
- La guardia por pantalla sigue los imports estáticos: un componente que se carga con `dynamic()` sin pasar por un import normal no entra al conteo.
- No se miró con un lector de pantalla.
