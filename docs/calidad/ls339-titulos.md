# LS339 · Estructura de títulos de las páginas

Análisis de fuente de los 61 `page.tsx` de `app/`: qué títulos dibuja cada página, en orden, entrando en los componentes propios que usa (importados, del mismo archivo o cargados con `dynamic`). Herramienta: `tests/lib/estructura-de-titulos.ts` (compilador de TypeScript). Guardia: `tests/titulos-de-pagina.test.ts`.

## Qué se exige

Un h1 que no dependa de un estado y no más de uno de ésos; que el h1 venga antes que cualquier título más bajo; que no haya saltos hacia abajo de más de un nivel (h1 a h3). Una página que sólo redirige no pide títulos.

## Límites del análisis (honestos)

- Es la fuente, no el DOM. Un título bajo `&&`, un ternario, un `if`, un `.map` o un atributo (`fallback={…}`) se marca «condicional»: puede no estar. Dos h1 en ramas distintas de un `if` no cuentan como dos.
- No ve lo que llega por `children` de componentes de otros archivos ni lo que se arma con una etiqueta dinámica (`const Titulo = nivel`); para los que el repo usa se leen a mano: `TituloEntrada nivel`, `EstadoVacio nivel`, `RepasarHoy nivelTitulo`.
- Los diálogos y menús (que se abren sobre la página) no cuentan.
- El orden es el de la fuente; con CSS (`order`) o portales el orden visual puede variar.

## Reales, corregidos (5)

| Dónde | Qué pasaba | Arreglo |
|---|---|---|
| Portada `app/(entrada)/page.tsx` | Dos h1: el titular y el «Entrá» de la tarjeta | `TituloEntrada` acepta `nivel`; la tarjeta de la portada va `nivel={2}` |
| `/ayuda/[slug]` y `/novedades/[slug]` | h1 y enseguida los encabezados del texto como h3 (salto) | `ExplicacionMarkdown` acepta `nivelBase` (3 por defecto, no cambia nada para quien no lo pasa); ahí va `nivelBase={2}` |
| `/teacher/institucion/unirse/[token]` con invitación vencida | Sólo un h2 (el `EstadoVacio` por defecto), sin h1 | `EstadoVacio` acepta `nivel="h1"`; esa rama lo usa |
| `/history` (pestaña de tips) | h2 y enseguida un h4 por cada tarjeta de tip; además un título dentro de un `<button>` | el nombre del tema pasó a un `<span>`: la tarjeta es un botón y los hijos de un botón no son títulos para el lector |

## Dudosos, no tocados (para decidir)

1. **Markdown de las explicaciones dentro de pantallas con h1** (`/teacher/tareas/[id]/revisar`, `/probar/[nivel]`, resultados): `ExplicacionMarkdown` saca h3 y h4 por defecto, pensando en que vive bajo un h2. En la revisión del cuestionario cuelga de un h1 directo (cada pregunta no tiene h2), así que si la explicación trae `##` hay un salto. Se arregla pasando `nivelBase={2}` o dándole un h2 a cada pregunta; es una decisión de diseño de esa pantalla.
2. **Componentes compartidos con h1 propio** (`pagina-no-encontrada`, `ficha-invitacion`, `informe-para-imprimir`): se usan como la página entera. No hay conflicto hoy; si alguno se pusiera dentro de otra página con h1, habría dos.
3. **Pantallas por estado** (siete, en la lista de excepciones de la guardia, cada una con su razón): todos sus h1 dependen de un estado (cargando, no existe, vencido, sección abierta). La lectura de la fuente no puede probar que cada estado traiga uno; se revisaron a mano y no hay un estado sin h1 salvo el de carga, que no dibuja nada.
4. **Markdown dentro del dorso de una tarjeta de tip** (`ExplicacionMarkdown` dentro de un botón): sus encabezados no son títulos para el lector. Es el mismo caso que el título del frente, fuera de este alcance.

## Guardia

`tests/titulos-de-pagina.test.ts`: cada página cumple salvo 7 excepciones (una de salto, seis de «h1 sólo condicional»), exige que cada excepción siga siendo un problema real y traiga razón, exige que se resuelvan todas las importaciones, y trae un autotest del analizador (7 casos).

## Para Mauro

- Sin textos nuevos.
- Decidir el punto 1 de los dudosos (títulos del markdown en la revisión del cuestionario).
