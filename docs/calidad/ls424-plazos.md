# LS424 · Plazo y reparto en las rutas que generan

Barrido de todo `generateQuiz(` fuera de `lib/` (los scripts de `scripts/` miden y no tienen plazo de ruta).

| Ruta | `maxDuration` | Máximo de preguntas por llamada a `generateQuiz` | ¿Entra en el reparto de LS409 (> 12)? | Plazo |
|---|---|---|---|---|
| `teacher/diagnosticos/[id]/cuestionarios` | 120 | 40 (integral) o 15 (por unidad) | Sí: 40 = 4 x 10; 15 = 8 + 7 | `plazoMs` ~110 s (LS409b) |
| `teacher/grupos/[id]/reparto/[repartoId]/generar` | 120 | 15 (`MAX_POR_CUESTIONARIO`; el integral llega a 40 en `validarCuestionario`) | Sí cuando pasa de 12 | **`plazoMs` = 110 s desde el inicio de la ruta (nuevo)** |
| `generate-quiz`, camino JSON (no stream) | **no declara** | hasta 50 (`resolveQuizRequest`) | Sí: 50 = 5 x 10 | no se pasa (sin `maxDuration` no hay contra qué medir) |
| `generate-quiz`, stream (`enVivo`) | no declara | hasta 50, pero en lotes de 3 a 4 | No: nunca pide más de 12 por llamada | no aplica |
| `generate-quiz`, práctica extra | no declara | `questionCount` del pedido (hasta 50) | Sí si pasa de 12 | no se pasa |
| `teacher/quizzes/[id]/regenerate-question` | no declara | 1 | No | no se pasa |
| `quiz/revancha` | no declara | 1 (llama a `generateObject` directo, no a `generateQuiz`) | No | no aplica |

`teacher/quizzes` (listado) y la práctica del grupo (`reparto/generar`) no llaman a `generateQuiz` por su cuenta; la segunda es la fila de
arriba. No apareció otra ruta.

## Qué se cambió
- `reparto/generar` pasa `plazoMs = 110 000 - lo ya gastado` (se mide desde el inicio de la ruta, no desde la llamada), igual que
  diagnósticos. Test en su `route.test.ts` (y uno equivalente para diagnósticos, que LS409b no tenía a nivel de ruta).

## La cuenta del peor caso (para Mauro)
Peor caso con el reparto: partes en paralelo de ~9 a 10 preguntas, ~35 a 40 s cada una, más un reintento de la que falle
(~40 s, o ~20 s si se parte en mitades) = 75 a 80 s. Entra en los 110 s de diagnósticos y de `reparto/generar`: con 4 partes en
paralelo el tiempo es el de UNA, no el de la suma.

Lo que no está cubierto:
- **`generate-quiz` (JSON, hasta 50 preguntas) y la práctica extra no declaran `maxDuration`**: rige el del plan de Vercel por
  defecto (no se pudo ver desde el repo). Con 5 partes de 10 el peor caso es el mismo ~80 s, y los 4 sitios de `lib/` ya cortan
  por `abortSignal`, pero sin plazo propio la ruta puede ser cortada por la plataforma antes que por nosotros (con la fila de uso
  en `pending`). **No subí ni declaré `maxDuration`**: queda para Mauro, con la cuenta de arriba: declarar 120 y pasar
  `plazoMs` 110 s, igual que las otras dos.
- El camino stream de `generate-quiz` ya tiene su corte por cliente (`req.signal`) y su plazo propio de verificación; no se tocó.

## Tests
- `route.test.ts` de `reparto/generar` y de `diagnosticos/[id]/cuestionarios`: `generateQuiz` recibe `plazoMs` entre 100 000 y 110 000.
- `--maxWorkers=2` sobre `app/api/teacher/grupos` y `app/api/teacher/diagnosticos`: 14 archivos, 198 tests en verde. `tsc` y `eslint` sin errores.
