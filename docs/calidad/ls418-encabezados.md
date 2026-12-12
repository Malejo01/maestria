# LS418 · Encabezados y enlace para saltar

Rama `ls/ls418-encabezados` (sobre `ls/ls411-landmarks`).

## «Saltar al contenido»

Solo lo tenía el caparazón (`(app)` y `(publica)`). Los otros tres marcos arrancaban directo en la barra o en el botón de modo.

- Nuevo `components/sistema/saltar-al-contenido.tsx`: el mismo enlace de siempre (`href="#contenido"`, oculto con `sr-only`, a la vista arriba a la izquierda con `focus:not-sr-only focus:fixed`, `print:hidden`). El texto sigue en `NAVEGACION.saltar` («Saltar al contenido», `lib/textos.ts`).
- Lo montan los cuatro marcos, como **primer hijo**: caparazón, `MarcoDeEntrada` (cubre `(entrada)` y `(aula)`), `app/admin/layout.tsx` y `app/(focus)/layout.tsx`. El `#contenido` al que apuntan es el `<main>` de cada marco (LS406/LS411).
- El caparazón dejó de escribir el enlace a mano.

## Encabezados

Medido con el compilador de TS sobre el JSX real de cada pantalla (layout raíz + layouts + página + lo que importan):

- **Niveles:** ningún archivo salta de nivel en su orden (h2 → h4), y en el árbol de cada pantalla los niveles presentes forman una escalera sin huecos desde h1. Los componentes que arrancan en h3 o h4 (tarjetas, paneles) cuelgan de un h2 o h1 de la pantalla que los usa. No hizo falta cambiar ninguna etiqueta.
- **`<h1>`:** toda pantalla que dibuja algo tiene al menos uno. Las dos que no (`/tips`, `/sign-up`) solo redirigen. En el árbol estático, 16 pantallas suman más de uno, pero en pantalla es uno a la vez: son estados que se excluyen (carga, error, éxito, pasos del selector de temario) o un componente que elige su nivel por prop. Cada una está en una lista con su cantidad exacta y su motivo.
- Casos que ya estaban resueltos: el revisor de tareas (`TeacherQuizReview`) solo usa `<h1>` con `tituloComoPagina`; `TarjetaEntrada` elige h1 o h2 según su `nivel`; el panel del docente lleva un `h1` `sr-only` y los esqueletos de carga repiten los mismos.

## Guardia

- `tests/encabezados.test.ts`: cada pantalla tiene su h1 y su escalera sin huecos; la cantidad de h1 por pantalla es la esperada (uno, o la de la lista con motivo: subir o bajar la cantidad obliga a revisarla); ningún archivo salta de nivel; cada marco monta `<SaltarAlContenido />` antes de cualquier elemento enfocable y tiene su `#contenido`; nadie escribe su propio `href="#contenido"`. Autotest de los lectores de niveles.
- `components/sistema/saltar-al-contenido.test.tsx`: el enlace, su texto, que esté oculto hasta recibir el foco y que sea lo primero en el orden de Tab.

## Para decidir

- La guardia de «un solo h1» no puede ver qué estado se dibuja: por eso la lista de alternativos es de cantidades exactas. No detecta que dos de esos estados se dibujen a la vez por un cambio de lógica; para eso haría falta un test de render por pantalla (o axe en el e2e `accesibilidad.spec.ts`, que ya mira `landmark-one-main` y títulos).
- Los componentes que arrancan en h3/h4 no se comparan contra el h2 exacto que los contiene: se controla la escalera de la pantalla entera, no cada ramita.
- Un componente cargado con `dynamic()` sin import normal no entra al árbol estático.
- No se probó con lector de pantalla ni con teclado en el navegador.
