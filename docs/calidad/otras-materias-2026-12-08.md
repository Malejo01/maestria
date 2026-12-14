# Calidad en otras materias, segunda muestra sobre preguntas nuevas (tanda BE, BE3)

**Corrida el 9/12/2026** sobre staging, con el código de la rama `tanda-be/be3-ingles-y-muestra` (`4375f87`), corrido con `--tsconfig` del worktree. Las etiquetas pregunta por pregunta están en [otras-materias-2026-12-08.json](otras-materias-2026-12-08.json).

Qué cambió respecto de la primera muestra (AX3c, [otras-materias-ax3c-2026-12-07.md](otras-materias-ax3c-2026-12-07.md)):

- Pedidos nuevos (`PEDIDOS_OTRAS_2` en `scripts/qa/medir-claves.ts`): mismas cinco materias y misma estructura (2 pedidos de 10 por materia, uno de secundario y uno de Superior primer año), pero **ningún tema repetido**. Textos y datos ficticios (la comprensión lectora de Lengua es un texto inventado sobre una biblioteca).
- **Reglas de Inglés** (`REGLAS_INGLES` en `lib/education-context.ts`): una sola opción correcta en el contexto, sin variantes aceptables (británico/americano, contracciones, «will»/«going to»), marcador que obligue el tiempo verbal, V/F con un solo punto verificable, explicación final. Es el único cambio de generación; las otras cuatro materias reciben el mismo prompt que en AX3c.
- Inglés **no** entra en la revisión de contenido del verificador (sigue sólo Lengua, Historia, Biología y Física). Motivo: suma una llamada de coherencia por pregunta sin beneficio medido; esta muestra mide primero el efecto de las reglas solas. Si Inglés sigue con «más de una correcta», la siguiente jugada es sumarlo a la coherencia.
- Misma configuración: generación Haiku 5.5 con esfuerzo bajo, verificador Sonnet, juez Opus con esfuerzo medio, staging, Gemini en 0.

## Cómo se corrió

```
MAESTRIA_MODELO_RESPALDO=ninguno npx tsx --tsconfig .claude/worktrees/be-c/tsconfig.json \n  .claude/worktrees/be-c/scripts/qa/medir-claves.ts --fase=variantes --set-de=otras2 --variantes=sonnet \n  --sin-base --real --env=staging --max-usd=1.8 --salida=<scratchpad>/otras-materias-2026-12-08.md
# 9/12/2026 · gasto US$1,52 (generación, verificador y juez Opus)
```

## Resultado global

| Muestra | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| AX3c (primera, Sonnet) | 10 | 97 | 0 (0,0 %) | 4 (4,1 %) | 26 | 14 | 1 | 7,0 s / 8,9 s | 26,9 s / 33,6 s | US$0,0876 |
| BE3 (segunda, Sonnet) | 10 | 99 | 0 (0,0 %) | 6 (6,1 %) | 20 | 8 | 0 | 6,8 s / 8,2 s | 21,4 s / 29,7 s | US$0,0793 |

La segunda muestra no trae «sin verificador» (se corre con `--sin-base`); la línea de base de AX3c fue 8,0 % con algún defecto.

## Por materia (con algún error)

| Materia | AX3c: juzgadas | AX3c: con error | BE3: juzgadas | BE3: con error |
|---|---|---|---|---|
| Lengua | 19 | 1 (5,3 %) | 19 | 2 (10,5 %) |
| Historia | 19 | 0 (0,0 %) | 20 | 0 (0,0 %) |
| Biología | 20 | 1 (5,0 %) | 20 | 0 (0,0 %) |
| Física | 20 | 1 (5,0 %) | 20 | 0 (0,0 %) |
| **Inglés** | 19 | 1 (5,3 %) | 20 | 4 (20,0 %) |
| Total | 97 | 4 (4,1 %) | 99 | 6 (6,1 %) |

## Por tipo de error (total)

| Tipo | AX3c | BE3 |
|---|---|---|
| Clave mal | 0 | 0 |
| Más de una correcta | 2 (2,1 %) | **0** |
| Explicación contradice | 0 | 0 |
| Contenido falso | 1 (1,0 %) | 4 (4,0 %), todas en Inglés |
| Fuera del temario | 0 | 0 |
| Nivel inadecuado | 1 (1,0 %) | 2 (2,0 %), las dos en Lengua |

## Inglés en particular

En AX3c y en la corrida anterior Inglés tuvo «más de una correcta» (ej.: «whose» como sujeto de la relativa). Preguntas de Inglés con error en la segunda muestra: **4 de 20, y ninguna por la clave ni por «más de una correcta»**: las 20 claves son correctas y el juez no encontró ninguna con dos respuestas válidas. Las cuatro son **explicaciones con un dato de gramática inexacto** (el juez las etiqueta «contenido falso»):
- comparativos: la explicación dice que «more fast» «duplica la marca de grado» (es una forma perifrástica incorrecta para un monosílabo);
- «far → farthest» explicado como «se agrega -est» (es irregular: farther/further, farthest/furthest);
- «If I were you»: el enunciado V/F dice que el second conditional «exige» el pasado simple de *to be* (es subjuntivo, y «was» se admite en registro informal);
- estilo indirecto: la explicación describe mal un distractor.

## Preguntas con error que llegaron igual

| Materia | Enunciado (recortado) | Error | Nota del juez |
|---|---|---|---|
| Inglés (sec.) | «Our new bike is faster than the old one…» ¿Qué forma completa…? | Contenido falso | La explicación dice que «more fast» duplica la marca de grado. |
| Inglés (sec.) | «Maria ran 3 kilometers, Ana ran 5…» | Contenido falso | «far» forma el superlativo «añadiendo -est»: es irregular. |
| Inglés (sup.) | «If I were you, I would ask the supervisor…» (V/F) | Contenido falso | «were» es subjuntivo, no pasado simple; «was» se admite informalmente. |
| Inglés (sup.) | «The plane will land in twenty minutes…» (estilo indirecto) | Contenido falso | Frase confusa en la explicación sobre «please»; describe mal el distractor A. |
| Lengua (sec.) | «Según el texto: Fue fundada en 1952…» (V/F) | Nivel inadecuado | Trivial: la afirmación repite la cita del enunciado. |
| Lengua (sec.) | «Según el texto: Los sábados, además, una voluntaria…» | Nivel inadecuado | La opción correcta copia la cita; se solapa con otro ítem. |

## Conclusión

- **Claves:** 0 mal en 99 (igual que AX3c). La meta de claves (< 2 %) se sostiene en las cinco materias.
- **Inglés:** «más de una correcta» bajó de 2 a **0**, que era lo que atacaban las reglas. Apareció otro defecto: explicaciones con datos de gramática imprecisos (4 de 20). No pasan por el verificador de contenido, porque Inglés no está en la coherencia.
- **Total:** 6,1 % contra 4,1 %, dentro del ruido de ±3 puntos con n ≈ 100. Historia, Biología y Física dieron 0.
- **Lengua:** los dos defectos son de nivel: preguntas triviales que repiten la cita del texto. No es un error de contenido.
- **Decisión (lead, para revisar):** sumar a `REGLAS_INGLES` una regla para la explicación: solo reglas exactas, con las formas irregulares por su nombre y sin «exige» donde hay variantes aceptadas. **No se midió**: el tope de BE no alcanza para otra muestra con juez Opus. Inglés sigue fuera de la coherencia con el contenido. Si una tercera muestra vuelve a dar explicaciones inexactas, la siguiente jugada es sumarlo a la coherencia, a costa de una llamada más por pregunta.
