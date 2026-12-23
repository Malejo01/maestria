# Qué textos baja cada pantalla (CT1, medido)

Tanda: [tanda-ct-2026-12-21.md](../tandas/tanda-ct-2026-12-21.md), ítem CT1 y decisión C153. Fecha: 21/12/2026. **Solo se midió: no cambió ningún archivo de la app.** Partir `lib/textos.ts` sigue «para revisar con Mauro» (C149).

## Resultado en una línea

**El techo de ahorro en `/autodidacta` es de 72,4 KB con gzip (246,9 KB de fuente), más de tres veces el umbral de 20 KB.** Por la regla de C153 el paso 2 del plan de CS5 va «para revisar con Mauro» con estos números. El techo es un máximo teórico (un trozo exacto por pantalla); el escenario realista, con un trozo por contexto, ahorra 33,2 KB con gzip de fuente en las pantallas de alumno, que también pasa el umbral. Ver «Dos advertencias».

## Cómo se midió

- `node scripts/qa/textos-por-pantalla.mjs [--contra-build=<.next>] [--json] [--top=N] [ruta…]` (rutas sin los grupos, por ejemplo `/autodidacta`; en Git Bash hace falta `MSYS_NO_PATHCONV=1` para que `/teacher` no se convierta en una ruta de Windows). La lógica pura está en `scripts/qa/lib/textos-por-pantalla.mjs`, con `tests/textos-por-pantalla.test.ts`.
- Se parsea con el compilador de `typescript` (sin regex sobre el código). Entradas: cada `app/**/page.tsx` con sus `layout.tsx` y los `error`, `loading`, `not-found` y `template` de sus carpetas, más `app/global-error.tsx`. El grafo de cliente arranca en los módulos `'use client'` que esas entradas importan y sigue por imports estáticos. Lo que solo importa un componente de servidor no cuenta.
- Los `import()` (`next/dynamic`) se marcan **diferidos** y no suman a lo alcanzado. Tampoco los imports de solo tipos.
- Los tamaños son de la **fuente** de cada `export const` (bytes UTF-8) y de su gzip (de todo el conjunto junto, no la suma de gzips sueltos). «Compacto» es la fuente sin comentarios ni sangría, que se acerca más a lo minificado.
- **Techo de ahorro de una ruta:** lo que alguna otra ruta usa y esta no. Es lo máximo que le sacaría un archivo partido a la medida de cada pantalla.
- Ninguna ruta usa `import * as` de los textos, así que ninguna tiene «todo».
- Se cruzó con el build de `l6pul` (`.next`, solo lectura): ver «Cruce con el build».

## Los números del archivo

- `lib/textos.ts`: 451,3 KB de fuente, 225 exportaciones.
- Alcanzado por el cliente de alguna ruta: **160 exportaciones, 328,4 KB de fuente (302,5 KB compactos), 96,0 KB con gzip**.
- Solo de servidor, que ninguna ruta de cliente alcanza: **65 exportaciones, 96,5 KB de fuente, 29,3 KB con gzip**.
- Común a las 35 rutas con caparazón (las que cargan `components/caparazon/caparazon.tsx`): **36 exportaciones, 47,5 KB de fuente, 15,1 KB con gzip**.
- Común a las 68 rutas: 5 exportaciones, 4,3 KB.

## Las pantallas de CS5

| Ruta | Exportaciones | KB fuente | KB gzip | Techo KB fuente | Techo KB gzip | import * |
| /aulas | 67 | 120.4 | 36.0 | 208.0 | 61.9 | no |
| /autodidacta | 43 | 81.5 | 25.0 | 246.9 | 72.4 | no |
| /autodidacta/[id] | 54 | 104.9 | 31.6 | 223.6 | 66.1 | no |
| /history | 49 | 99.4 | 30.3 | 229.1 | 67.5 | no |
| /teacher | 56 | 94.2 | 28.4 | 234.3 | 69.2 | no |
| /teacher/institucion/seguimiento | 40 | 88.7 | 26.9 | 239.7 | 70.8 | no |
| /i/[slug] | 7 | 6.1 | 2.3 | 322.3 | 94.3 | no |

«Techo» es lo que la pantalla baja hoy y no usa. Los textos de `/i/[slug]` (portal público, sin caparazón) pesan 2,3 KB con gzip; los de `/autodidacta`, 25,0 KB.

## Escenario realista: un trozo por contexto

Un archivo partido en alumno, docente, admin y público, con lo compartido en un trozo común, ahorra menos que el techo:

| Ruta | Contexto | Exportaciones que salen | KB fuente | KB gzip |
|---|---|---|---|---|
| /autodidacta | alumno | 63 | 108.3 | 33.2 |
| /autodidacta/[id] | alumno | 63 | 108.3 | 33.2 |
| /history | alumno | 63 | 108.3 | 33.2 |
| /teacher/institucion/seguimiento | docente | 47 | 80.5 | 24.8 |
| /teacher | docente | 47 | 80.5 | 24.8 |
| /i/[slug] | público | 96 | 219.1 | 64.4 |

Las pantallas de alumno se ahorran 33,2 KB con gzip de fuente; las del docente, 24,8 KB; el portal público, 64,4 KB. Aplicando el cociente de la validación (0,81), son unos 27, 20 y 52 KB reales. Es decir, que **hasta el corte más grueso pasa el umbral en alumno** y queda justo en docente.

## Lo común a las rutas con caparazón (las 20 más pesadas)

- 6.0 KB /   2.2 KB  MIS_GRUPOS
- 5.5 KB /   2.1 KB  MIS_ALUMNOS
- 3.5 KB /   1.3 KB  PRIMEROS_PASOS
- 3.3 KB /   1.3 KB  ADMIN
- 3.2 KB /   1.4 KB  ETIQUETAS_ACCESIBLES
- 3.0 KB /   1.1 KB  ERRORES
- 2.9 KB /   1.3 KB  BUSCADOR_DE_LA_BARRA
- 1.8 KB /   0.8 KB  BUZON
- 1.7 KB /   0.9 KB  DEMO
- 1.6 KB /   0.7 KB  CARGANDO
- 1.5 KB /   0.8 KB  AVISOS_ALUMNO
- 1.4 KB /   0.6 KB  DISTINTIVO_DEL_PLAN
- 1.4 KB /   0.7 KB  MATERIA_DE_EJEMPLO
- 1.3 KB /   0.6 KB  CUENTA
- 1.1 KB /   0.6 KB  COMO_HAGO
- 0.8 KB /   0.4 KB  MI_CUENTA
- 0.8 KB /   0.4 KB  AVISOS_DOCENTE
- 0.8 KB /   0.4 KB  AVISOS
- 0.8 KB /   0.4 KB  AVISO_DE_REPORTE
- 0.7 KB /   0.4 KB  SESION_VENCIDA

## Lo que no alcanza ninguna ruta de cliente (solo de servidor, las 20 más pesadas)

- 
- | Ruta | Exportaciones | KB fuente | KB gzip | Techo KB fuente | Techo KB gzip | import * |
- |---|---|---|---|---|---|---|
- | /aulas | 67 | 120.4 | 36.0 | 208.0 | 61.9 | no |
- | /autodidacta | 43 | 81.5 | 25.0 | 246.9 | 72.4 | no |
- | /autodidacta/[id] | 54 | 104.9 | 31.6 | 223.6 | 66.1 | no |
- | /cuenta/avisos | 37 | 54.1 | 16.8 | 274.3 | 80.3 | no |
- | /cuenta | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
- | /history | 49 | 99.4 | 30.3 | 229.1 | 67.5 | no |
- | /practicar | 50 | 88.5 | 27.3 | 239.9 | 70.4 | no |
- | /privacidad | 37 | 47.9 | 15.2 | 280.6 | 81.9 | no |
- | /reportes/[id] | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
- | /teacher/alumnos/invitacion/[id] | 57 | 95.4 | 29.1 | 233.1 | 68.3 | no |
- | /teacher/alumnos/[userId] | 66 | 131.0 | 39.3 | 197.4 | 58.3 | no |
- | /teacher/banco | 43 | 62.9 | 19.7 | 265.6 | 77.7 | no |
- | /teacher/banco/traer | 38 | 52.4 | 16.6 | 276.0 | 80.8 | no |
- | /teacher/calendario | 38 | 52.6 | 16.6 | 275.8 | 80.6 | no |
- | /teacher/correcciones | 41 | 54.8 | 17.3 | 273.6 | 79.9 | no |
- | /teacher/diagnostico | 39 | 48.5 | 15.4 | 280.0 | 81.7 | no |
- | /teacher/diagnosticos/cargar/[quizId] | 40 | 56.4 | 17.7 | 272.0 | 79.5 | no |

`ERRORES_API` (26,4 KB) es la mitad de lo que el cliente nunca baja: ya queda afuera del trozo por el *tree shaking*, así que partir el archivo no suma por ahí.

## Todas las rutas

| Ruta | Exportaciones | KB fuente | KB gzip | Techo KB fuente | Techo KB gzip | import * |
| /aulas | 67 | 120.4 | 36.0 | 208.0 | 61.9 | no |
| /autodidacta | 43 | 81.5 | 25.0 | 246.9 | 72.4 | no |
| /autodidacta/[id] | 54 | 104.9 | 31.6 | 223.6 | 66.1 | no |
| /cuenta/avisos | 37 | 54.1 | 16.8 | 274.3 | 80.3 | no |
| /cuenta | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /history | 49 | 99.4 | 30.3 | 229.1 | 67.5 | no |
| /practicar | 50 | 88.5 | 27.3 | 239.9 | 70.4 | no |
| /privacidad | 37 | 47.9 | 15.2 | 280.6 | 81.9 | no |
| /reportes/[id] | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /teacher/alumnos/invitacion/[id] | 57 | 95.4 | 29.1 | 233.1 | 68.3 | no |
| /teacher/alumnos/[userId] | 66 | 131.0 | 39.3 | 197.4 | 58.3 | no |
| /teacher/banco | 43 | 62.9 | 19.7 | 265.6 | 77.7 | no |
| /teacher/banco/traer | 38 | 52.4 | 16.6 | 276.0 | 80.8 | no |
| /teacher/calendario | 38 | 52.6 | 16.6 | 275.8 | 80.6 | no |
| /teacher/correcciones | 41 | 54.8 | 17.3 | 273.6 | 79.9 | no |
| /teacher/diagnostico | 39 | 48.5 | 15.4 | 280.0 | 81.7 | no |
| /teacher/diagnosticos/cargar/[quizId] | 40 | 56.4 | 17.7 | 272.0 | 79.5 | no |
| /teacher/grupos/[id] | 56 | 101.8 | 30.0 | 226.7 | 67.2 | no |
| /teacher/importar | 41 | 54.1 | 17.1 | 274.3 | 80.3 | no |
| /teacher/institucion/cursos | 39 | 86.4 | 26.4 | 242.0 | 71.4 | no |
| /teacher/institucion | 38 | 55.6 | 17.4 | 272.8 | 79.9 | no |
| /teacher/institucion/seguimiento | 40 | 88.7 | 26.9 | 239.7 | 70.8 | no |
| /teacher/institucion/unirse/[token] | 37 | 55.2 | 17.3 | 273.2 | 80.1 | no |
| /teacher | 56 | 94.2 | 28.4 | 234.3 | 69.2 | no |
| /teacher/tareas/[id]/revisar | 57 | 86.8 | 27.1 | 241.7 | 70.4 | no |
| /terminos | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /tips | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /aula/[codigo] | 11 | 10.7 | 3.9 | 317.8 | 92.6 | no |
| /avisos-mail/baja | 7 | 11.0 | 3.7 | 317.4 | 93.0 | no |
| /informe/[token] | 7 | 8.0 | 3.0 | 320.4 | 93.6 | no |
| / | 14 | 23.6 | 7.8 | 304.9 | 89.5 | no |
| /probar | 6 | 4.4 | 1.6 | 324.1 | 94.8 | no |
| /probar/[nivel] | 18 | 20.6 | 7.2 | 307.9 | 89.6 | no |
| /profes | 7 | 4.8 | 1.8 | 323.6 | 94.6 | no |
| /profes/[angulo] | 7 | 4.8 | 1.8 | 323.6 | 94.6 | no |
| /sign-in/dev | 6 | 4.4 | 1.6 | 324.1 | 94.8 | no |
| /sign-in/[[...sign-in]] | 11 | 11.6 | 4.3 | 316.8 | 92.3 | no |
| /sign-up/[[...sign-up]] | 6 | 4.4 | 1.6 | 324.1 | 94.8 | no |
| /sin-conexion | 7 | 5.1 | 1.9 | 323.3 | 94.5 | no |
| /teacher/diagnosticos/imprimir/[quizId] | 12 | 18.2 | 6.5 | 310.2 | 90.6 | no |
| /teacher/grupos/[id]/imprimir | 24 | 55.8 | 17.2 | 272.7 | 80.0 | no |
| /teacher/tareas/[id]/imprimir | 10 | 12.5 | 4.6 | 315.9 | 92.2 | no |
| /teacher/tareas/[id]/imprimir-una | 11 | 13.1 | 4.7 | 315.4 | 92.0 | no |
| /i/[slug]/c/[token] | 7 | 13.2 | 4.5 | 315.2 | 92.4 | no |
| /i/[slug] | 7 | 6.1 | 2.3 | 322.3 | 94.3 | no |
| /ayuda | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /ayuda/[slug] | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /novedades | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /novedades/[slug] | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /precios/gracias | 36 | 47.5 | 15.1 | 281.0 | 82.1 | no |
| /precios/pagar | 37 | 50.6 | 16.1 | 277.9 | 81.1 | no |
| /precios | 37 | 47.9 | 15.2 | 280.6 | 81.9 | no |
| /preparar | 41 | 89.1 | 27.2 | 239.3 | 70.5 | no |
| /admin/ai-usage | 6 | 7.6 | 2.7 | 320.8 | 93.8 | no |
| /admin/codigos | 7 | 9.0 | 3.2 | 319.4 | 93.4 | no |
| /admin/docentes | 6 | 7.6 | 2.7 | 320.8 | 93.8 | no |
| /admin/docentes/[id] | 6 | 7.6 | 2.7 | 320.8 | 93.8 | no |
| /admin/embudo | 11 | 17.4 | 5.8 | 311.1 | 90.8 | no |
| /admin/instituciones | 7 | 12.0 | 4.0 | 316.4 | 92.7 | no |
| /admin/instituciones/[id] | 8 | 20.1 | 6.3 | 308.3 | 90.6 | no |
| /admin/opiniones | 6 | 7.6 | 2.7 | 320.8 | 93.8 | no |
| /admin | 7 | 8.4 | 3.0 | 320.1 | 93.6 | no |
| /admin/planes | 8 | 9.1 | 3.2 | 319.3 | 93.4 | no |
| /admin/programas | 7 | 15.7 | 5.2 | 312.8 | 91.7 | no |
| /admin/programas/[clave]/alumnos | 6 | 7.6 | 2.7 | 320.8 | 93.8 | no |
| /admin/programas/[clave] | 7 | 15.7 | 5.2 | 312.8 | 91.7 | no |
| /admin/reportes | 12 | 17.4 | 6.2 | 311.0 | 90.7 | no |
| /admin/salud | 6 | 7.6 | 2.7 | 320.8 | 93.8 | no |

## La cuenta exacta

- **Importadores de los textos** (imports estáticos de valores, sin tipos): **934** archivos.
  - **238** son `'use client'` directos.
  - **78** son módulos de `lib/` sin `'use client'` (**67** de ellos los alcanza el cliente y se empaquetan hacia él; el consejo habló de 73).
  - 263 son tests y 355 son otros (páginas y componentes de servidor, rutas de API, scripts). El consejo habló de 601 importadores; la medición no reproduce esa cifra (934 − 263 tests = 671) y no se investigó la diferencia: depende de qué se cuente como importador.
  - Ningún módulo reexporta los textos con `export … from`; los 67 intermedios los importan y usan valores.
- **Tests que nombran `textos.ts`:** 26 en todo el repo. Con el grep del consejo (`tests/*.ts` y `lib/*.test.ts`) son 19: los 18 que se contaron y el test nuevo de CT1. Solo 5 de ellos leen el archivo (`avisos-en-textos`, `ayuda-al-dia`, `errores-del-cliente`, `estados-vacios` y `vocabulario-tarea`).
- **Guardias que leen el archivo** (una cadena que termina en `textos` o `textos.ts` y una llamada a `readFileSync`, `readFile` o `createReadStream`): **25**. Son las que habría que adaptar si el archivo se parte (o hacer que lean la carpeta). El «8» de CS5 se queda corto por más del triple:
  - `app/api/curriculum/parse-program/route.test.ts`
  - `components/carga-fallida.test.tsx`
  - `components/docente/agregar-alumno.ls99.test.tsx`
  - `components/docente/esta-semana.ls99.test.tsx`
  - `components/docente/ficha-alumno.ls99.test.tsx`
  - `components/docente/ficha-invitacion.ls99.test.tsx`
  - `components/docente/mis-alumnos.ls99.test.tsx`
  - `components/docente/mis-materias.ls99.test.tsx`
  - `components/tips-chest.test.tsx`
  - `lib/demo-pasos.test.ts`
  - `lib/textos.br12.test.ts`
  - `tests/autodidacta-sin-jerga.test.ts`
  - `tests/avisos-en-textos.test.ts`
  - `tests/ayuda-al-dia.test.ts`
  - `tests/ayudas/textos-sin-uso.ts`
  - `tests/bs0b-invitado.test.ts`
  - `tests/campos-obligatorios.test.ts`
  - `tests/cargando-por-seccion.test.tsx`
  - `tests/errores-del-cliente.test.ts`
  - `tests/estados-vacios.test.ts`
  - `tests/ls164-banco-y-ficha.test.ts`
  - `tests/nombres-con-contexto.test.ts`
  - `tests/titulos-distintos.test.ts`
  - `tests/vista-del-curso-guardian.test.ts`
  - `tests/vocabulario-tarea.test.ts`

La heurística es amplia: puede incluir algún test que lee otro archivo llamado `textos`. El número es una cota superior de lo que hay que revisar, no una lista cerrada.

## Cruce con el build

Contra `l6pul/.next` (solo lectura), por cada una de las 68 páginas: los módulos `'use client'` a los que el grafo llega desde servidor coinciden con los `clientModules` del `page_client-reference-manifest.js`. **68 de 68 páginas sin una sola diferencia** (en ninguna dirección). Con eso el método queda validado: el manifiesto solo lista esas fronteras, no la clausura, por lo que la clausura (lo que decide los nombres de los textos) sale del grafo de imports.

## La validación contra los 242,2 KB de CS5

CS5 midió un trozo de textos de 242,2 KB sin comprimir y 78,0 KB con gzip en `/autodidacta`.

| Medida | Alcanzado por todo el cliente | Cociente con CS5 |
|---|---|---|
| Fuente | 328,4 KB | 0,74 (−26 %) |
| Compacto (sin comentarios ni sangría) | 302,5 KB | **0,80 (−20 %)** |
| Gzip | 96,0 KB | **0,81 (−19 %)** |

Compacto y gzip caen dentro de ±25 %. La fuente cruda queda en −26 %: es fuente de TypeScript con sangría y comentarios, y lo que baja al navegador está minificado. Que el trozo de CS5 se parezca a la **unión de todas las rutas** y no a lo que usa `/autodidacta` (81,5 KB) es coherente con esto: el bundler arma un solo módulo de textos con lo que pide cualquier pantalla de cliente de la app y lo manda entero a todas.

## Dos advertencias

1. **El techo es un máximo.** Supone un trozo exacto por pantalla, que no se puede mantener a mano. El escenario por contexto (arriba) es el realista y también pasa el umbral para alumno. Los imports de los módulos intermedios se cuentan completos aunque la pantalla use solo parte del módulo, y eso hace que las exportaciones alcanzadas sean un poco más que las reales, o sea que el techo real es algo mayor.
2. **Lo diferido no está.** Las rutas con caparazón tienen 47 exportaciones más que llegan por `import()` (en `/teacher`, 103). No suman a lo alcanzado ni al techo. Si el bundler las incluye en el mismo trozo, el techo real es más alto.

## Recomendación del consejo (sin hacerla)

Por C153: «si el techo de ahorro en `/autodidacta` no llega a 20 KB con gzip, no partir». **Llega: 72,4 KB (59 KB una vez aplicado el cociente), y el escenario por contexto 33 KB (27 KB).** Entonces el paso 2 del plan de CS5 va **para revisar con Mauro** con estos números. Lo que cuesta, para decidir:

- 238 componentes de cliente y 78 módulos de `lib/` que cambiarían de import;
- 25 guardias que leen el archivo entero y habría que adaptar (no 8);
- cambia cómo se trabajan los textos (vocabulario, C150): un archivo por contexto en lugar de uno solo;
- la ganancia de TBT no está medida: CS5b mostró que sacar 1 KB no movía el TBT. Habría que medir con un prototipo antes de partir todo.

## Archivos

`scripts/qa/lib/textos-por-pantalla.mjs`, `scripts/qa/textos-por-pantalla.mjs`, `tests/textos-por-pantalla.test.ts` y este documento. No se tocó `lib/textos.ts` ni ningún importador, guardia o `next.config.mjs`. Sin IA, sin servidor, sin puertos.
