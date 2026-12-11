# LS289 · Abuso y costo de las rutas que llaman a un modelo

Revisión sin llamar a ningún modelo (lectura de código y tests con IA simulada). Base: `origin/loop4/integracion`, sin LS273, LS280 ni LS285 (todavía no entraron).

## Cómo se cuenta el cupo

`guardAiCall` (`lib/ai-guard.ts`) hace, en este orden:

1. Exige identidad (sesión o invitado con cookie firmada); si no, 401.
2. **Presupuesto global diario** (`AI_DAILY_BUDGET_USD`, por defecto USD 15): si se pasó, 503 para todos, incluida la allowlist de admin.
3. **Sub-tope de invitados** (`AI_GUEST_DAILY_BUDGET_USD`, por defecto USD 3, dentro del global): si los invitados gastaron eso, 429 para todo invitado.
4. **Cupo por cuenta y bucket** (`AI_LIMITS` en `lib/ai-rate-limit.ts`, ventana de 24 h y de 1 h, contado en `ai_usage_log` por `user_id`). Cuenta TODAS las filas (también `pending` y `error`).

Los cupos están en `ai_usage_log.user_id`: para un invitado es su `guest_<id>`. Borrar la cookie no da un invitado nuevo por sí solo: hay que volver a entrar con el código del grupo (`/api/classrooms/join`), y eso está acotado por:

- 60 invitados nuevos por grupo y por día (`CLASSROOM_DAILY_NEW_GUEST_LIMIT`, `lib/classroom-guest-cap.ts`);
- 300 entradas por hora por IP (`lib/tope-de-escrituras.ts`, en memoria: vale por instancia, no distribuido);
- y, sobre todo, el sub-tope de USD 3 de invitados por día para todo el proyecto.

Conclusión: el cupo por id de invitado NO acota (fabricar otro cuesta un join); lo que acota el costo de los invitados es el sub-tope en dólares. Ver «Decisiones para Mauro».

## Tabla por ruta

Cupos de `AI_LIMITS` (por día / por hora). `—` = bloqueado (0). Tope de salida = `maxOutputTokens` de la llamada. Todas las llamadas a `generateObject` / `generateText` / `streamText` del código tienen tope de salida (verificado recorriendo cada llamada).

| Ruta | Quién la usa | Bucket y cupo (invitado / alumno / docente) | Tope de entrada | Tope de salida | Riesgo |
|---|---|---|---|---|---|
| `POST /api/generate-quiz` | invitado (tarea de su grupo), alumno, docente, autodidacta | `quiz_generation` 3/3 · 30/10 · 60/20; autodidacta 0 · 12/10 · 12/6 | cantidad 1 a 50; **LS289: materia 300, contexto 20 000, 200 temas, 300 previas, 300 000 de JSON** (antes: sin tope) | 8000 (x2 con el reintento) | Medio. Es la ruta más cara; el invitado queda acotado por el grupo (materia y temas salen del programa del grupo, `acotarPedidoDelInvitado`) |
| `POST /api/teacher/quizzes/[id]/regenerate-question` | docente | `quiz_generation` 60/20 | **LS289: nota del docente 1000** (antes sin tope); el resto sale de la base | 8000 | Bajo |
| `POST /api/teacher/diagnosticos/[id]/cuestionarios` | docente | `quiz_generation` 60/20 | zod + `validarCuestionario` contra el programa | 8000 | Bajo |
| `POST /api/teacher/grupos/[id]/reparto/[repartoId]/generar` | docente | `quiz_generation` 60/20 | solo `practicaId` (todo sale de la base) | 8000 | Bajo |
| `POST /api/teacher/quizzes/[id]/corregir-tipos` | docente | `quiz_generation` 60/20 | preguntas en pantalla: hasta 200; **LS289: y hasta 300 000 caracteres** (si no, se usan las guardadas) | 1200 por pregunta | Bajo |
| `POST /api/explain-error` | invitado, alumno | `feedback` 15/8 · 60/25 · 60/25 | LS280 (rama `ls/ls280-alumno-ia-seguridad`, no está en esta base): hoy sin tope de largo | 4000 | **Medio hasta que entre LS280** |
| `POST /api/quiz/revancha` | invitado, alumno | `feedback` | LS280 (idem) | 2000 (x2) | Medio hasta LS280 |
| `POST /api/quiz/pista` | invitado (tareas), alumno | `hint` 20/12 para todos; una pista por pregunta e intento | LS280 (idem) | 200 y 800 | Bajo; medio hasta LS280 |
| `POST /api/quiz/grade-short-answer` | invitado, alumno | `grading` 40/20 · 150/60 | respuesta 2000, pregunta 4000, 30 respuestas aceptadas de 1000 | 2000 | Bajo |
| `POST /api/ayuda/como-hago` | docente | `ayuda` — · — · 20/10 | pregunta 300 | 600 | Bajo |
| `POST /api/teacher/programs/[id]/separar-tema` | docente | `program_extraction` — · — · 20/8 | el tema sale de la base; `pedazos` validados | 800 | Bajo |
| `POST /api/teacher/programs/extract` | docente | `program_extraction` 20/8 | archivo hasta 5 MB, tipo y cabecera verificados, texto recortado | 8000 | Bajo |
| `POST /api/teacher/programs/guide` | docente | `program_extraction` 20/8 | **LS289: temas semilla 100 de 500, rechazados 200 de 500, nota 1000** (antes: sin tope, y un cuerpo roto daba 500); el archivo sale de la base | 8000 | Bajo |
| `POST /api/curriculum/parse-program` | alumno de Superior, docente | `program_upload` — · 8/4 · 20/8 | archivo hasta 5 MB, tipo y cabecera verificados | 2500 y 4000 | Bajo |
| `POST /api/teacher/banco/examen-viejo/leer` | docente | `extraccion_examen` 5/3 | archivo hasta 4 MB | 8000 | Bajo |
| `POST /api/teacher/banco/examen-viejo/aceptar` | docente | `importar_banco` | zod: hasta 20 preguntas (`MAX_PREGUNTAS_POR_EXAMEN`), enunciado y explicación 2000 | 600 por pregunta | Bajo |
| `POST /api/teacher/correcciones/[answerId]/sugerir` | docente | `grading` 150/60 | la respuesta sale de la base (tope `LARGO_MAXIMO_RESPUESTA` 6000 al guardarla) | 3000 | Bajo |
| `POST /api/teacher/ensayos/rubrica` | docente | `grading` | consigna 2000, guía 2000, materia 100 | 1500 | Bajo |
| `POST /api/autodidacta/[id]/trabajo-practico` | alumno con cuenta (no invitado) | `autodidacta` 12/10 | temas deben ser del programa; respuestas con tope por consigna y firma de las consignas | 4000 | Bajo |
| `lib/programas-compartidos-lectura-server.ts` | alumno al abrir un programa compartido | pasa por `guardAiCall` | el archivo ya está acotado por la subida | — | Bajo |

## Lo que se arregló en esta revisión (con test)

1. `resolveQuizRequest` (`lib/quiz-generation.ts`): topes de entrada de lo que va al prompt de la ruta más cara (tests en `lib/quiz-generation.entrada.test.ts`; 9 casos rojos antes del arreglo, y uno que confirma que un programa grande pero razonable pasa).
2. `POST /api/teacher/programs/guide`: topes de entrada en el esquema y un cuerpo roto o fuera de tope da 400 (antes 500) antes de buscar el archivo y de abrir uso (`route.entrada.test.ts`, 6 casos rojos antes).
3. `regenerate-question`: la nota del docente se recorta a 1000, y `corregir-tipos`: las preguntas en pantalla pasan por un tope de peso. Los dos tests se escribieron junto con el arreglo (no se vieron en rojo), pero cubren exactamente lo que cambió.

## Decisiones para Mauro (no se tocaron)

1. **Cupo por IP de invitados.** Hoy el cupo por invitado se renueva con un nuevo join; lo frena el límite de 60 invitados por grupo por día y los USD 3 diarios de invitados. Un atacante con un código de grupo puede gastar esos USD 3 y dejar sin IA a los invitados legítimos de TODOS los grupos hasta el día siguiente (el tope es global, no por grupo). Opciones: sub-tope por grupo además del global, o un cupo por IP en la base (hoy los topes por IP son en memoria y por instancia).
2. **Reintento de `generate-quiz`.** Una generación que falla el primer intento llama otra vez al modelo (hasta 2 x 8000 tokens de salida) y el cupo cuenta una sola. El costo real puede ser el doble del contado; no se toca porque cambia comportamiento.
3. **Tope de peso de `generate-quiz` ya es generoso** (300 000 caracteres de unidades/previas, 20 000 de contexto): cubre un programa de 40 unidades con 20 temas. Si Mauro prefiere más estricto, son constantes en `TOPES_DE_ENTRADA` de `lib/quiz-generation.ts`.
4. **LS280 pendiente.** Mientras no entre, `explain-error`, `revancha` y `pista` (abiertas a invitados) no tienen tope de largo de entrada: es lo único de riesgo medio de la tabla.
5. `generate-quiz` sigue dando 500 ante un cuerpo que no es JSON (`await req.json()` sin atajo antes del guard); es cosmético (no abre uso), no se tocó para no cambiar los 29 tests de caracterización.
