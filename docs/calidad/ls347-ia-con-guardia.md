# LS347 · Toda llamada a la IA pasa por la guardia

Se buscaron en `lib/`, `app/` y `components/` las llamadas a `generateObject`, `generateText`, `streamText`, `streamObject`, `embed` y `embedMany` y los clientes directos (`@ai-sdk/*`, `@anthropic-ai/sdk`, `fetch` a los proveedores). Se siguió cada una hasta la ruta que la dispara.

## Resultado: sin olvidos
- **Rutas que llaman al modelo ellas mismas** (5): `explain-error`, `quiz/grade-short-answer`, `quiz/revancha`, `teacher/programs/extract` y `teacher/programs/guide`. Todas abren `guardAiCall` antes de llamar.
- **Helpers de `lib/`** (10): `como-hago-ia`, `corregir-tipos-server`, `dividir-parrafo-server`, `ensayo-ia`, `extraer-preguntas-server`, `leer-programa-ia`, `pista-ia`, `quiz-generation`, `trabajo-practico-ia`, `verificar-pregunta`. Los llaman solo rutas que usan la guardia (o `lib/programas-compartidos-lectura-server.ts`, que la recibe como dependencia). `/api/student/assignments/[id]/corregir` llama a la ruta de corrección corta, que tiene su guardia.
- **Cierre de la fila de uso:** cada ruta con guardia tiene `finish` en el éxito y `fail` (directo, o guardado en `markFailed`/`marcarFalla`) en el error. `explain-error`, la única con stream, suma `onFinish` y `onAbort`. No hay `fetch` directo a un proveedor ni `embed` en el código de la app.
- Los clientes de los proveedores se crean solo en `lib/modelos-ia.ts`.

## Afuera a propósito
- `scripts/qa/*` (comparar, evaluar con Claude, medir esfuerzo, rehacer muestra, evaluator): se corren a mano por una persona del equipo, con tope propio y sin usuarios; no escriben en `ai_usage_log`.
- No se cambió ningún tope, cupo ni modelo.

## Guardia de fuente
`tests/ia-con-guardia.test.ts`:
- una ruta que importa una función de llamada del SDK `ai` tiene que usar `guardAiCall`;
- un archivo nuevo de `lib/` que la importe tiene que estar en `HELPERS` con las rutas que lo llaman (cada una con la guardia) o en `EXCEPCIONES` con motivo; páginas y componentes no pueden;
- un cliente de proveedor fuera de `lib/modelos-ia.ts` rompe;
- una entrada de las listas que ya no corresponde también rompe;
- con autotest de los dos detectores (los `import type` no cuentan).
