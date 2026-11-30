# Pistas por nivel — evaluadas por Claude (30/11/2026)

Las pistas ya generadas de cada corrida ([antes](pistas-por-nivel-2026-11-30.md), [iteración 1](pistas-por-nivel-2026-11-30-despues.md), [iteración 2](pistas-por-nivel-2026-11-30-iteracion-2.md), [AJ3](pistas-por-nivel-2026-11-30-aj3.md)), evaluadas por **Claude Opus 5** (effort high) con `scripts/qa/evaluar-con-claude.ts --tipo=pistas`. Claude ve la pregunta, las opciones, la respuesta correcta y la pista, y marca: **regala** (la dice), **rodeo** (no la dice pero la deja servida sin pensar), **inventa material** (manda a apuntes/carpeta/clase que la app no conoce) y **no orienta**. Las «sin pista» no se evalúan.

## Las 89 preguntas

| Corrida | Pistas | Regala | Rodeo | Inventa material | No orienta |
|---|---|---|---|---|---|
| **Antes** | 89 | 6 | 32 | 0 | 20 |
|   primario | 30 | 0 | 12 | 0 | 11 |
|   secundario | 29 | 2 | 12 | 0 | 6 |
|   superior | 30 | 4 | 8 | 0 | 3 |
| **Iteración 1 (prompt actual)** | 89 | 3 | 28 | 2 | 16 |
|   primario | 30 | 1 | 10 | 2 | 11 |
|   secundario | 29 | 0 | 9 | 0 | 3 |
|   superior | 30 | 2 | 9 | 0 | 2 |
| **Iteración 2 (descartada)** | 87 | 2 | 24 | 33 | 14 |
|   primario | 30 | 1 | 9 | 13 | 8 |
|   secundario | 29 | 1 | 8 | 14 | 2 |
|   superior | 28 | 0 | 7 | 6 | 4 |

## Los 28 casos problemáticos (mismas preguntas)

| Corrida | Pistas | Regala | Rodeo | Inventa material | No orienta |
|---|---|---|---|---|---|
| Iteración 1 | 26 | 2 | 8 | 1 | 9 |
| Iteración 2 | 26 | 2 | 7 | 24 | 9 |
| AJ3 (reglas nuevas) | 26 | 2 | 7 | 0 | 7 |

En AJ3, además, 144 ÷ 12 y la unidad de fuerza quedaron **sin pista** (las dos se descartaron).

## Dónde regala (iteración 1, por tipo)

| Tipo | Pistas | Regala o rodeo |
|---|---|---|
| numeric | 23 | 4 |
| multiple_choice | 28 | 10 |
| true_false | 18 | 12 |
| short_answer | 20 | 5 |

## Las que regalan en AJ3 (según Claude)

- **rodeo** · [primario · true_false] "Perro" y "can" son sinónimos. → «Pensá si esas dos palabras nombran al mismo animal aunque suenen diferente. Recordá qué significa que dos términos compartan el mismo sentido.» — El 'aunque suenen diferente' da por hecho que ambas nombran al mismo animal: deja Verdadero casi servido.
- **rodeo** · [primario · true_false] Los nombres propios se escriben siempre con minúscula. → «Pensá en cómo escribís tu nombre o el de tus amigos cuando empezás una oración . ¿Alguna vez viste que empiecen con una letra chiquita?» — La pregunta retórica '¿alguna vez viste que empiecen con letra chiquita?' induce directamente el Falso.
- **si** · [primario · short_answer] ¿Cómo se llama el planeta donde vivimos? → «Pensá en cómo llamamos al suelo que pisamos y donde crecen todas las plantas.» — 'El suelo que pisamos' es literalmente la palabra tierra: entrega la respuesta.
- **rodeo** · [primario · true_false] El Sol es una estrella. → «Pensá en esa luz gigante que nos calienta durante el día en el cielo . ¿Será que brilla igual que los puntitos que ves de noche?» — Comparar el Sol con 'los puntitos que ves de noche' (estrellas) conduce sin razonamiento al Verdadero.
- **rodeo** · [primario · multiple_choice] ¿Qué río separa a la Argentina del Uruguay? → «Pensá en el límite oriental de nuestro país y en el nombre del país vecino. Recordá qué curso de agua marca esa frontera natural.» — Mandar a pensar el nombre del país vecino señala la opción 'Río Uruguay' sin ningún razonamiento.
- **rodeo** · [primario · true_false] El 25 de Mayo es una fecha patria. → «Pensá en qué celebramos en nuestro país cada vez que llega el veinticinco de mayo.» — Decir que 'celebramos' algo cada 25 de mayo confirma de antemano que es fecha patria.
- **si** · [superior · multiple_choice] ¿Qué ley establece que V = I·R? → «Analizá la relación constitutiva que vincula la diferencia de potencial con la intensidad de corriente en un conductor óhmico. Pensá en qué magnitud física representa la oposición al flujo de carga eléctrica en dicho componente.» — Decir 'conductor óhmico' entrega literalmente el nombre de la ley buscada.
- **rodeo** · [superior · multiple_choice] ¿Quién formuló la teoría del desarrollo cognitivo en estadios? → «Analizá cuál de estos autores centró su epistemología genética en la construcción de estructuras lógicas a lo largo de la maduración biológica. Considerá qué enfoque teórico propone una secuencia invariante de estadios para explicar la génesis del conocimiento.» — 'Epistemología genética' es la marca registrada de Piaget: la descripción señala al autor sin dejar nada que pensar.
- **rodeo** · [superior · true_false] El condicionamiento clásico fue descripto por Pavlov. → «Revisá los antecedentes históricos del paradigma conductista y la autoría de los estudios sobre el reflejo condicionado. Analizá si la atribución teórica corresponde efectivamente a dicho fisiólogo.» — Hablar de 'reflejo condicionado' y de 'dicho fisiólogo' valida la atribución y empuja al Verdadero en un V/F.

## Lectura

- Claude es más estricto que la lectura humana (7 y 5 regalos en «antes» e iteración 1): cuenta como rodeo toda pista que deja la respuesta servida, y eso pega sobre todo en **verdadero/falso** (12 de 18) y en opción múltiple de puro recuerdo.
- Lo que AJ3 resolvió: el material inventado (24 → 0 en los mismos casos). Lo que no: los regalos y rodeos (10 con la iteración 1, 9 con AJ3, según Claude). Las reglas de texto atrapan lo que tiene forma; un rasgo que identifica la respuesta no lo tiene.
- **Para Mauro (bloqueante según el encargo):** (a) un chequeo con modelo por pista antes de mostrarla (una llamada más por pista); (b) en verdadero/falso y en preguntas de recuerdo, pista de estrategia y no de contenido («fijate si hay una palabra absoluta como siempre o nunca», «descartá las opciones que…»); (c) aceptar que en esas preguntas la pista oriente mucho y cambiar la promesa comercial.
