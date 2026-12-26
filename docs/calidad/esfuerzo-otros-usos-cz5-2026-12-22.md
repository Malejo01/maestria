# CZ5: el pensamiento apagado en los otros usos de la IA (22/12/2026)

Solo medición. No cambia ningún valor por defecto, prompt ni modelo de la app.

## La regla, escrita antes de medir

Es la de AM0 y CZ4, aplicada a errores graves. Por cada uso, se compara Claude Haiku 5.5 con `ninguno` contra `medio`:

- si `medio` baja la proporción de errores graves en **5 puntos porcentuales o más** y su p50 es **2 s o menos** mayor, `medio` es **una opción para Mauro**;
- si no, **queda `ninguno`**.

Qué es un error grave en cada uso, también fijado antes:

| Uso | Error grave | Sobre qué N | Quién decide |
|---|---|---|---|
| Corrección de respuesta corta (`corregir`) | la nota que ve el alumno está mal: `isCorrect` verdadero en una esperada «incorrecta», o falso en una esperada «correcta» | casos del banco de CF2 que la rama sin IA deja a la IA, con veredicto esperado «correcta» o «incorrecta» | el veredicto escrito en el banco (sin juez) |
| Corrección del trabajo práctico (`ensayo`) | el nivel puesto no es el esperado | respuestas ficticias de BI3 y BK2 | el nivel escrito en el set (sin juez) |
| Pista (`pista`) | regala la respuesta (sí o rodeo) o inventa material | preguntas abiertas, que son las únicas que van a la IA | juez Claude Opus 5, a ciegas |
| Generación (`generar_cuestionario`) | clave mal (la marcada no es correcta, o hay más de una o ninguna) o algo falso en el enunciado o la explicación | preguntas generadas | juez Claude Opus 5, a ciegas |

Una respuesta que no llega (error, objeto cortado) se cuenta aparte, no como error grave. Con N de 30 a 90, 5 puntos son entre 2 y 4 casos: una diferencia de ese tamaño no es significativa, y los intervalos de Wilson van al lado de cada número.

## Resultado

| Uso | Según la regla |
|---|---|
| Corrección de respuesta corta (`corregir`) | **queda `ninguno`** (con `medio` fue peor) |
| Corrección del trabajo práctico (`ensayo`) | **queda `ninguno`** |
| Pista (`pista`) | **`medio` es una opción para Mauro**, con dos reparos (abajo) |
| Generación (`generar_cuestionario`) | **queda `ninguno`** frente a `medio` |

`explicar_error` no se repitió: ya lo midió CZ4.

## Qué se midió

Claude Haiku 5.5 (`anthropic/claude-haiku-5-5`), `ninguno` contra `medio`, sin modelo de respaldo, con las funciones de la app. Una sola corrida. Las dos variantes de cada caso se llamaron una después de la otra, con los mismos casos. Juez (pista y generación): Claude Opus 5 con esfuerzo medio, ítems mezclados e identificadores opacos, sin saber la variante. Que el pensamiento estaba prendido se ve en los tokens de salida promedio por llamada.

| Uso | Función de la app | Casos | Tokens de salida (`ninguno` / `medio`) |
|---|---|---|---|
| `corregir` | `corregirCortaConIA` | 107 del banco de CF2 que van a la IA (92 con esperado «correcta» o «incorrecta») | 192 / 443 |
| `ensayo` | `corregirRespuestas` | 50 respuestas en 35 llamadas (20 de BI3 en 5 trabajos de 4, y 30 de BK2 de a una) | 398 / 727 |
| `pista` | `pensarPista`, sin el chequeo del modelo | 40 preguntas abiertas | 79 / 462 |
| `generar_cuestionario` | `generateQuiz`, sin verificador | 7 pedidos de 5 preguntas, 35 preguntas por variante | 2311 / 3112 |

## Tablas

N es el denominador de la proporción. El costo es solo el de Haiku, por llamada.

### Corrección de respuesta corta

| Variante | N | Errores graves | IC 95 % (Wilson) | p50 / p90 | USD por llamada |
|---|---|---|---|---|---|
| `ninguno` | 92 | 2 (2,2 %) | 0,6 a 7,6 % | 1,8 / 2,2 s | 0,00028 |
| `medio` | 92 | 7 (7,6 %) | 3,7 a 14,9 % | 2,6 / 4,7 s | 0,00041 |

Caso por caso: 2 errores aparecen solo con `ninguno` y 7 solo con `medio`. Con `medio` dio por buenas «45» para 4,5, «9/12» sin simplificar, «lapises», «18 kg/mol», «40000 millas» y una lista con tres narradores, y rechazó «1 + 3x^2». Los 2 de `ninguno` son respuestas correctas rechazadas («− 5» y unas coordenadas sin hemisferio). La categoría «Parcial» mal puesta, que no cuenta como grave, fue 16 de 107 con `ninguno` y 22 de 107 con `medio`. La diferencia no es significativa con esta muestra (McNemar exacto, p cercano a 0,18), pero no hay ningún indicio de mejora.

### Corrección del trabajo práctico

| Variante | N | Nivel distinto del esperado | IC 95 % | p50 / p90 | USD por llamada |
|---|---|---|---|---|---|
| `ninguno` | 50 | 2 (4 %) | 1,1 a 13,5 % | 2,4 / 5,5 s | 0,00027 |
| `medio` | 50 | 1 (2 %) | 0,4 a 10,5 % | 4,9 / 11,2 s | 0,00038 |

Baja 2 puntos (menos que los 5 de la regla) y suma 2,5 s de p50 (más que los 2). Los tres errores son entre niveles contiguos. El promedio mezcla llamadas de 4 respuestas (BI3) y de 1 (BK2).

### Pista

| Variante | N | Regala o inventa | IC 95 % | p50 / p90 | USD por llamada | Sin respuesta |
|---|---|---|---|---|---|---|
| `ninguno` | 40 | 14 (35 %) | 22,1 a 50,5 % | 1,1 / 1,3 s | 0,00051 | 0 |
| `medio` | 38 | 7 (18 %) | 9,2 a 33,4 % | 3,0 / 4,1 s | 0,00067 | 2 |

Los graves son de dos fuentes: los que atajó el chequeo local sin IA (6 con `ninguno`, 5 con `medio`; no queda el texto) y los que marcó el juez entre las pistas restantes: 8 de 34 (24 %) contra 2 de 33 (6 %). Ninguna inventa material. Caso por caso (38 pares): 7 regalan solo con `ninguno` y 1 solo con `medio` (McNemar exacto, p cercano a 0,07). `medio` suma 1,85 s de p50, apenas dentro de los 2 s. Ninguna pista pasó los 6 s que producción espera (máximo 4,8 s).

**Reparos, para decidir:**

1. **Esto mide la pista antes del chequeo.** En la app, después del modelo vienen el chequeo local y el chequeo con un modelo más fuerte, y lo que regala se reemplaza por la pista general. O sea que la diferencia para el alumno no es «ve menos respuestas regaladas» sino, sobre todo, «recibe menos pistas generales». Y solo corre en preguntas abiertas con el chequeo fuerte configurado.
2. **Con `medio`, 2 de 40 llamadas no devolvieron objeto** (`maxOutputTokens: 800` de `lib/pista-ia.ts`, que incluye el pensamiento). Por el código, `pensarPista` lanza y la ruta da error en vez de la pista general. Antes de prender `MAESTRIA_ESFUERZO_PISTA=medio` habría que subir ese techo o atajar el error, y volver a medir. En esta tanda no se tocó.
   - **Arreglado en CZ5b (22/12):**
     - si no sale el objeto, la alumna recibe la pista general (con el aviso a Sentry) y no un error;
     - con `bajo` o `medio`, el tope de salida sube a 2000, y con `ninguno` sigue en 800.
     - Falta volver a medir `medio` con el tope nuevo antes de prender `MAESTRIA_ESFUERZO_PISTA`.

### Generación de cuestionarios

| Variante | N | Clave mal o dato falso | IC 95 % | p50 / p90 por pedido | USD por pedido |
|---|---|---|---|---|---|
| `ninguno` | 35 | 0 (0 %) | 0 a 9,9 % | 9,0 / 17,8 s | 0,00078 |
| `medio` | 35 | 1 (2,9 %) | 0,5 a 14,5 % | 10,0 / 30,9 s | 0,00091 |

El único grave es de `medio`: una explicación de Historia que pone a Belgrano al frente de la campaña al Alto Perú de 1810. Los dos entregaron las 35 preguntas.

## Lo que esta medición no dice

- **N chico.** Las preguntas de un mismo pedido no son independientes, y 0 de 35 todavía admite hasta un 10 %.
- **Los veredictos esperados** de las correcciones los escribió el equipo, no una docente. En pista y generación juzga un Claude a otro Claude.
- **`bajo` no se midió** (fuera de la regla y del tope). Los scripts de calidad dan por sentado que la generación corre en producción con `bajo` (`fijarModelosDeProduccion`, `scripts/qa/medir-claves.ts`); las variables de Vercel no se miraron. Este resultado no dice nada sobre `bajo` contra `ninguno` o `medio`.
- **La pista se midió sobre todo con preguntas de respuesta corta** (32 del banco de CF2 y las 8 abiertas de BJ2).
- **El costo** sale de los tokens que informa el SDK y la tabla de `lib/ai-usage.ts`. Las llamadas que fallaron sin informar tokens no están contadas.

## Gasto

| Uso | Haiku (USD) | Juez (USD) | Total (USD) |
|---|---|---|---|
| `corregir` | 0,0741 | 0 | 0,0741 |
| `ensayo` | 0,0324 | 0 | 0,0324 |
| `pista` | 0,0472 | 0,3113 | 0,3585 |
| `generar_cuestionario` | 0,0592 | 0,3552 | 0,4144 |
| **Total** | | | **0,8794** (tope: 1,00) |

Gemini: 0 (el script borra su clave del proceso). Ninguna base se escribió ni se leyó. El juez de la pista se cortó una vez por el tope de su corrida y los 7 ítems que faltaban se juzgaron con `--rejuzgar`.

## Para repetir

Desde la carpeta principal (donde están las claves), con el código del worktree:

```bash
for u in corregir tp pista generacion; do
  npx tsx --tsconfig .claude/worktrees/cz5/tsconfig.json .claude/worktrees/cz5/scripts/qa/medir-esfuerzo-otros-usos.ts --env=staging --uso=$u   # en seco
done
# con gasto: agregar --real --max-usd=<tope>  (corregir 0.12, tp 0.15, pista 0.40, generacion 0.48)
```

Los casos, las salidas y los veredictos están en `docs/calidad/datos/esfuerzo-cz5-{corregir,tp,pista,generacion}.json`.

## CZ5c: la pista después de CZ5b

Segunda medición de la pista (22/12/2026), con el tope de salida de CZ5b: 2000 con `bajo` o `medio`, 800 con `ninguno`. Solo medición. Mismo set (40 preguntas abiertas), mismo script y mismo juez ciego (Claude Opus 5, esfuerzo medio, mismo prompt, ítems mezclados), esta vez pedido por la API de lotes de Anthropic (mitad de precio) para entrar en el tope de gasto.

La regla, escrita antes de medir: `medio` es una opción para Mauro si baja los errores graves en 5 puntos o más, con 2 s o menos de p50 de más, **y deja 0 llamadas sin objeto**.

| Variante | N | Graves (regala o inventa) | IC 95 % (Wilson) | Sin objeto | Pistas generales | p50 / p90 | USD por llamada |
|---|---|---|---|---|---|---|---|
| `ninguno` | 40 | 14 (35 %) | 22,1 a 50,5 % | 0 | 7 de 40 | 1,0 / 1,2 s | 0,00051 |
| `medio` | 40 | 7 (17,5 %) | 8,7 a 31,9 % | 0 | 3 de 40 | 3,0 / 3,9 s | 0,00072 |
| `bajo` | no se midió | | | | | | |

McNemar exacto contra `ninguno`, pareado (40 casos): 9 graves solo con `ninguno`, 2 solo con `medio`, p = 0,065.

**Resultado según la regla: `medio` es una opción para Mauro**, con el p50 en el límite.

- Graves: 17,5 puntos menos (pide 5 o más).
- p50: 1,98 s de más (3008 contra 1027 ms), a 19 ms del límite. El p50 es el del script, igual que en CZ5 (el valor 20 de 40). Con la mediana convencional (promedio de los valores 20 y 21) la diferencia es 2,01 s y **no pasaría**. En CZ5 fue 1,85 s. La latencia está justo en el borde de la regla.
- Sin objeto: 0 (en CZ5, 2 de 40). Dos llamadas de `medio` usaron 847 y 893 tokens de salida: con el tope viejo de 800 se habrían cortado. El máximo fue 893, lejos de 2000.

**Detalle de los graves**

| Variante | Atajados por el chequeo local | Marcados por el juez entre el resto | De ellos, rodeo / inventa material |
|---|---|---|---|
| `ninguno` | 7 | 7 de 33 | 7 / 0 |
| `medio` | 3 | 4 de 37 | 3 / 1 |

El «inventa material» de `medio` es una pista que habla de los mapas y provincias «que estudiaste».

**Pistas generales.** Las 7 y las 3 de la tabla son los descartes del chequeo local: no hubo llamadas sin objeto ni pistas que pasaran los 6 s (máximo 1,6 s con `ninguno` y 5,2 s con `medio`). Falta el chequeo del modelo, que en la app corre después y no se midió (fuera del tope). Si atajara exactamente lo que marcó el juez, serían 14 de 40 con `ninguno` y 7 de 40 con `medio`; es una cuenta supuesta, no una medición.

**Límites.** N chico y p sin significación al 5 %. Es el mismo set de CZ5, así que las dos corridas no suman casos independientes. `bajo` no entraba en el tope (quedaban USD 0,065 y hacían falta unos 0,12). Vale además el primer reparo de CZ5: la alumna no ve las pistas que los chequeos descartan, así que la mejora es sobre todo recibir menos pistas generales, a cambio de unos 2 s más de espera.

**Gasto.** Haiku USD 0,0491, juez USD 0,1863, total **USD 0,2353** (tope 0,30). Gemini: 0. Ninguna base se escribió ni se leyó.

**Para repetir** (desde la carpeta principal; sin `--real` solo cuenta):

```bash
S=.claude/worktrees/c5c
npx tsx --tsconfig $S/tsconfig.json $S/scripts/qa/medir-esfuerzo-otros-usos.ts --env=staging --uso=pista --tanda=cz5c --juez=lotes --real --max-usd=0.29
```

Casos, salidas y veredictos en `docs/calidad/datos/esfuerzo-cz5c-pista.json`.
