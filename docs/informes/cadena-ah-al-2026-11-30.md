# Informe general · Cadena AH → AJ → AI → AG → AK → AL (30/11/2026)

Encargo: paso 0 (agentes y encargos a `main`, #199) → [AH](../tandas/tanda-ah-2026-11-29.md) → [AJ](../tandas/tanda-aj-2026-11-30.md) → [AI](../tandas/tanda-ai-2026-11-30.md) → [AG](../tandas/tanda-ag-2026-11-29.md) (AG0–AG9) → [AK](../tandas/tanda-ak-2026-11-30.md) → [AL](../tandas/tanda-al-2026-11-30.md), sin parar entre tandas. Base: `main` en `206f8fd` (AE + AD + AF por #198, migraciones 051–053 en producción, #199). Reglas: [reglas-equipo.md](../tandas/reglas-equipo.md); ningún merge a `main` salvo #199. Un equipo nuevo de 3 teammates por tanda; cada tanda sale de la integración de la anterior; una rama y una PR por ítem; al final, `cadena-ah-al/integracion` con todo junto y una sola PR contra `main`.

Topes de modelos: AH USD 0,50 · AJ USD 15 en Claude + USD 0,50 en Gemini · AI 0 · AG 0 · AK 0,30 · AL 0. Mails solo a `delivered@resend.dev` o `ADMIN_EMAILS`. Migraciones desde la 054, solo en staging y con válvula.

Staging: proyecto Neon `noisy-smoke-23995229`, branch `staging` (`br-winter-hall-ambi8pet`), `deployment_env = staging`.

Claves al arrancar (solo presencia, sin valores): en `.env.local` están `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM`, `AI_GATEWAY_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` y `ADMIN_EMAILS`; **no** está `ANTHROPIC_API_KEY`. `.env.staging.local` hereda esas de `.env.local` (lo arma `scripts/dev-staging.mjs`). Claude va entonces por el **AI Gateway de Vercel**.

## Avance (retomar desde la primera fila sin PR)

| Tanda | Ítem | Rama | PR | Estado |
|---|---|---|---|---|
| — | Paso 0 · agentes y encargos | `cadena/01-agentes` | [#199](https://github.com/Malejo01/maestria/pull/199) | mergeada (`206f8fd`) |
| AH | AH1 · ingreso con email y código | `tanda-ah/ah1-email` (desde `main`) | [#200](https://github.com/Malejo01/maestria/pull/200) | PR abierta; revisor: 1 bloqueante resuelto (Google sin email verificado); e2e 7/7 |
| AH | AH2 + AH3 · registro de modelos y respaldo | `tanda-ah/ah2-ah3-modelos` (sobre AH1) | [#201](https://github.com/Malejo01/maestria/pull/201) | PR abierta; revisor sin bloqueantes, 4 a corregir resueltos |
| AH | AH4 · medir por uso | `tanda-ah/ah4-medir` (sobre AH2) | [#202](https://github.com/Malejo01/maestria/pull/202) | PR abierta; Gemini medido; Claude medido después, en AJ4 (ver abajo) |
| AH | AH5 · secretos | — | #181 | hecho en el paso 0 del 29/11 |
| AH | Cierre · informe (= integración de AH) | `tanda-ah/integracion` | [#203](https://github.com/Malejo01/maestria/pull/203) | **AH cerrada** |
| AJ | AJ1 + AJ5 · `run-agents.ts` y corrida semanal | `tanda-aj/aj1-run-agents` (sobre AH) | [#204](https://github.com/Malejo01/maestria/pull/204) | PR abierta; revisor sin bloqueantes |
| AJ | AJ2 + AJ3 · 5 personas, 3 arreglos y pistas | `tanda-aj/aj3-calidad` (sobre AJ1) | [#205](https://github.com/Malejo01/maestria/pull/205) | PR abierta; rodeos de pistas **[BLOQUEADO]** (decisión de producto) |
| AJ | AJ4 · pistas y devoluciones, evaluador con Claude, AH4 con Claude | `tanda-aj/aj4-pistas-devoluciones` (sobre AJ3) | [#206](https://github.com/Malejo01/maestria/pull/206) | PR abierta; pistas **[BLOQUEADO]**; devoluciones con 18 % de contenido falso |
| AJ | Cierre · informe (= integración de AJ) | `tanda-aj/integracion` | [#207](https://github.com/Malejo01/maestria/pull/207) | **AJ cerrada** |
| AI | AI1 · base de los mails (puerta, preferencias, baja, 054) | `tanda-ai/ai1-base` (sobre AJ) | [#209](https://github.com/Malejo01/maestria/pull/209) | PR abierta; revisor sin bloqueantes |
| AI | AI3 · «tu alumno practicó» | `tanda-ai/ai3-practico` (sobre AI1) | [#210](https://github.com/Malejo01/maestria/pull/210) | PR abierta |
| AI | AI4 · aviso de los lunes por mail | `tanda-ai/ai4-semanal` (sobre AI3) | [#211](https://github.com/Malejo01/maestria/pull/211) | PR abierta |
| AI | AI2 · bienvenida en 3 mails + cron diario | `tanda-ai/ai2-bienvenida` (sobre AI4) | [#212](https://github.com/Malejo01/maestria/pull/212) | PR abierta |
| AI | AI5 · medición en /admin/embudo | `tanda-ai/ai5-medicion` (sobre AI2) | [#213](https://github.com/Malejo01/maestria/pull/213) | PR abierta |
| AI | AI6 · e2e y capturas | `tanda-ai/ai6-recorrido` (sobre AI5) | [#214](https://github.com/Malejo01/maestria/pull/214) | PR abierta; e2e 5 de 5 |
| AI | Cierre · informe (= integración de AI) | `tanda-ai/integracion` | [#215](https://github.com/Malejo01/maestria/pull/215) | **AI cerrada** |
| AG | AG8 · práctica sin cuenta (055) | `tanda-ag/ag8-practica-sin-cuenta` (sobre AI) | [#216](https://github.com/Malejo01/maestria/pull/216) | PR abierta; 1 bloqueante del revisor resuelto; issue #22 comentado |
| AG | AG1–AG7, AG9 y pendientes de UX | `tanda-ag/ag-navegacion-y-primeras-veces` (sobre AG8) | [#217](https://github.com/Malejo01/maestria/pull/217) | PR abierta; AG7: 2 bloqueantes resueltos; e2e ac8, af7, accesibilidad en verde |
| AG | Cierre · informe (= integración de AG) | `tanda-ag/integracion` | [#218](https://github.com/Malejo01/maestria/pull/218) | **AG cerrada** |
| AK | AK0–AK4 y hallazgos de diagnóstico (056) | `tanda-ak/ak-evaluacion-y-practica` (sobre AG) | [#219](https://github.com/Malejo01/maestria/pull/219) | PR abierta; 1 bloqueante del revisor resuelto; e2e AK4 en verde |
| AK | Cierre · informe (= integración de AK) | `tanda-ak/integracion` | [#220](https://github.com/Malejo01/maestria/pull/220) | **AK cerrada** |
| AL | AL0 · las respuestas correctas ya no viajan al alumno (057) | `tanda-al/al0-respuestas` (sobre AK) | [#221](https://github.com/Malejo01/maestria/pull/221) | PR abierta; revisor: 3 bloqueantes resueltos, 2.ª pasada limpia |
| AL | AL1–AL5 · errores, accesibilidad, rendimiento, humo, deuda | `tanda-al/al1-al5-calidad` (sobre AL0) | [#222](https://github.com/Malejo01/maestria/pull/222) | PR abierta; revisor sin bloqueantes; AL4 en el CI **[BLOQUEADO]** |
| AL | Cierre · informe, AL6 y roadmap (= integración de AL) | `tanda-al/integracion` | [#223](https://github.com/Malejo01/maestria/pull/223) | **AL cerrada** |
| — | **Integración final de la cadena** | `cadena-ah-al/integracion` (= `tanda-al/integracion`) | [#224](https://github.com/Malejo01/maestria/pull/224) → `main` | **sin mergear: la revisa y mergea Mauro** |

## Equipos

- **AH** (cerrado): `programador-ah`, `programador-ah-2`, `qa-ah`, `ux-ui-ah`.
- **AJ** (cerrado): `programador-aj`, `programador-aj-2`, `qa-aj`, `ux-ui-aj`, `evaluador-aj` (evaluador externo a ciegas mientras no hubo clave de Claude).
- **AI** (cerrado): `programador-ai`, `programador-ai-2`, `qa-ai`, `ux-ui-ai`.
- **AG** (cerrado): `programador-ag`, `programador-ag-2`, `qa-ag`, `ux-ui-ag`.
- **AK** (cerrado): `programador-ak`, `programador-ak-2`, `qa-ak`, `ux-ui-ak`.
- **AL** (cerrado): `programador-al`, `programador-al-2`, `qa-al`, `ux-ui-al`, y un subagente redactor para AL6.

## Migraciones nuevas (para producción, en orden)

1. **054 · mails al docente** (AI1): `npx tsx scripts/run-migration-054.ts` (pide el id del proyecto Neon; o `CONFIRM_PRODUCTION=<id>`). Aditiva; sin ella no sale ningún mail. Corrida en staging el 30/11.
2. **055 · práctica de invitados por grupo** (AG8): `npx tsx scripts/run-migration-055.ts` (pide confirmación). Aditiva (`classrooms.practica_invitados DEFAULT true`); sin ella todo queda prendido y la opción no aparece. Corrida en staging el 30/11.
3. **056 · temas abiertos a la práctica por grupo** (AK1): `npx tsx scripts/run-migration-056.ts` (pide confirmación). Aditiva (`classrooms.practica_temas JSONB NULL`, NULL = todo el temario); sin ella todo el temario queda abierto como hoy. Corrida en staging el 30/11.
4. **057 · respuestas reveladas** (AL0): `npx tsx scripts/run-migration-057.ts` (pide confirmación). Aditiva (tabla `respuestas_reveladas`). **Correrla antes o junto con el deploy de AL0**: sin ella todo funciona, pero `/corregir` no fija la primera selección y la clave de una tarea se puede pedir pregunta por pregunta. Corrida en staging el 30/11.

## Variables para Vercel

Todas opcionales; ninguna cambia nada sin valor. Detalle en [tanda-ah](tanda-ah-2026-11-29.md#variables-para-vercel).

- `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM` (AH1, ya existían), `MAESTRIA_MAILS_CODIGO_DIA` (AH1, default 300).
- `MAESTRIA_MODELO_<USO>`, `MAESTRIA_MODELO_RESPALDO` (AH2/AH3), `ANTHROPIC_API_KEY` o una `AI_GATEWAY_API_KEY` real de Vercel.
- `MAESTRIA_QA_MAX_USD`, `MAESTRIA_MODELO_EVALUAR_CALIDAD` (AJ1/AJ5: sólo para los scripts de QA; no hacen falta en Vercel). A decisión de Mauro: `MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5` (ver AJ4).
- **`MAESTRIA_MAILS_ACTIVOS`** (AI: el interruptor general de los mails al docente; apagado por defecto, **se prende a mano**), `MAESTRIA_MAILS_TOPE_CORRIDA` (200), `MAESTRIA_WHATSAPP_CONTACTO`, `MAESTRIA_MAILS_RESPONDER_A`. `MAESTRIA_MAILS_DESTINO_PRUEBA` es sólo para staging/e2e (no en Vercel de producción).

## Crons nuevos (vercel.json)

- `/api/cron/mails-docente`, `0 13 * * *` (10 h AR), AI2/AI3. No hace nada sin `MAESTRIA_MAILS_ACTIVOS=1`.

## Gasto de modelos

| Hora | Tanda · ítem | Llamadas | USD |
|---|---|---|---|
| 12:42 (AR) | AH · AH4, 1.ª corrida real (`comparar-por-uso.ts --real --casos=3 --con-sonnet`): Gemini 12 llamadas; Claude rechazado por el Gateway (0) | 12 | 0,0149 |
| 12:44 (AR) | AH · prueba mínima del Gateway (rechazada, sin costo) | 1 | 0 |
| ~13:00 (AR) | AH · AH4, 2.ª corrida real (tabla de base, ANSI limpio): Gemini | 12 | 0,0149 |
| | **Total AH** | | **0,0298** de 0,50 |
| 12:59–13:09 (AR) | AJ · AJ4, pistas por nivel «antes» (`medir-pistas-por-nivel.ts`, 90 casos + 8 reintentos, Gemini) | 98 | 0,0191 |
| 13:13 (AR) | AJ · AJ2, prueba de 1 cuestionario por persona (`run-agents.ts --sin-evaluador`, Gemini) | ~10 | 0,0126 |
| 13:16–13:25 (AR) | AJ · AJ2, 10 cuestionarios por persona + export a ciegas (Gemini) | ~100 | 0,1181 |
| 13:12–13:33 (AR) | AJ · AJ4, pistas «después» de la 1.ª iteración (Gemini) | 99 | 0,0264 |
| 13:37–13:44 (AR) | AJ · AJ3 «después», 6 cuestionarios por persona + export a ciegas (Gemini) | ~70 | 0,1032 |
| ~13:38–13:53 (AR) | AJ · AJ4, devoluciones por nivel (`medir-devoluciones-por-nivel.ts`, 90 casos + 9 reintentos, Gemini) | 99 | 0,0755 |
| 13:54–14:09 (AR) | AJ · AJ4, pistas iteración 2 (Gemini; 3 casos cayeron por 503 «high demand») | 133 | 0,0355 |
| 14:13–14:33 (AR) | AJ · AJ4, devoluciones «después» (Gemini, 90 casos + reintentos; 3 cayeron por la API) | 109 | 0,0829 |
| 16:06–16:20 (AR) | AJ · AJ3, pistas «después» sobre los 28 casos problemáticos (`--casos=…`, Gemini) | 32 | 0,0106 |
| | **Total AJ · Gemini** | | **0,4839** de 0,50 |
| 15:53–16:01 (AR) | AJ (pedido de Mauro) · AH4 con Claude, 1.ª corrida (`--con-sonnet`, techo 0,40: cortó antes de la lectura de programa). Claude ≈ 0,39 · Gemini ≈ 0,015 | ~33 | 0,4071 |
| 16:01–16:06 (AR) | AJ (pedido de Mauro) · AH4 con Claude, 2.ª corrida completa (techo 0,80; es la tabla que queda). Claude ≈ 0,39 · Gemini ≈ 0,02 | 36 | 0,4126 |
| 16:02–16:03 (AR) | AJ · calibración del evaluador Claude (`calibrate.ts`, Opus 5) | 2 | 0,1695 |
| ~16:05–16:08 (AR) | AJ · pruebas de `evaluar-con-claude.ts` (`--limite=2`, Opus 5, los 3 modos) | 4 | 0,1214 |
| 16:08–16:25 (AR) | AJ · AJ4, Claude evalúa las pistas «antes», iteración 1 e iteración 2 (89 + 89 + 87; Opus 5, effort high) | 27 | 1,8833 |
| 16:08–16:20 (AR) | AJ · AJ4, Claude evalúa las 90 devoluciones «antes» (Opus 5, effort high) | 9 | 1,4898 |
| 16:08–16:33 (AR) | AJ · AJ2, Claude evalúa las 225 preguntas «antes» (5 personas; Opus 5) | 45 | 3,2493 |
| 16:12–16:13 (AR) | AJ · AJ3, Claude evalúa las 26 pistas de AJ3 (Opus 5, effort high) | 3 | 0,2061 |
| 16:20–16:28 (AR) | AJ · AJ4, Claude evalúa las 87 devoluciones «después» (Opus 5, effort high) | 9 | 1,0815 |
| 16:24–16:37 (AR) | AJ · AJ4, prueba: 90 devoluciones con Claude Haiku (`MAESTRIA_MODELO_EXPLICAR_ERROR`; costo estimado, contado a su tope) | 90 | ≤ 0,30 |
| 16:34–16:50 (AR) | AJ · AJ3, Claude evalúa las 140 preguntas «después» (Opus 5) | 28 | 1,9599 |
| 16:37–16:42 (AR) | AJ · AJ4, Claude evalúa las 90 devoluciones de Haiku (Opus 5, effort high) | 9 | 1,0982 |
| | **Total AJ · Claude** (incluye ≈ 0,035 de Gemini dentro de AH4) | | **≈ 12,38** de 15 |
| | **Total AI** (tope 0) | | **0** |
| | **Total AG** (tope 0) | | **0** (todo con el proveedor simulado; ad4-salto no se corrió) |
| | **Total AK** (tope 0,30) | | **0** (todo con el proveedor simulado) |
| 17:27–18:12 (AR) | **Sin registrar, encontrada en AL** · `comparar-gemini-claude.ts --real` (40 generaciones con cada modelo; pisó la medición Y4 del 23/11; [resultados](../calidad/gemini-vs-claude-2026-11-30-sin-registrar.md)). Gemini ≈ 0,16 · Claude Haiku ≈ 0,16 (estimado del propio informe) | 80 | ≈ 0,31 |
| | **AJ corregido con esa corrida:** Gemini ≈ 0,64 (**pasa el tope de 0,50**) · Claude ≈ 12,54 de 15 | | |
| | **Total AL** (tope 0) | | **0** (proveedor simulado; `ad4-salto` no se corrió) |

## Decisiones tomadas por el lead — para revisar

- **AH2 · Claude por el AI Gateway.** No hay `ANTHROPIC_API_KEY`; sí `AI_GATEWAY_API_KEY`. `anthropic/*` va por el Gateway y, si algún día aparece `ANTHROPIC_API_KEY`, directo con `@ai-sdk/anthropic` (tiene prioridad). *Descartado:* exigir `ANTHROPIC_API_KEY` y dejar AH2/AH3 sin proveedor de Claude.
- **AH2 + AH3 en una sola PR.** El respaldo vive dentro de `lib/modelos-ia.ts` y separar los dos ítems en commits limpios no era posible sin partir el módulo. *Descartado:* dos PR con un archivo partido a mano.
- **AH3 · 401/403 no disparan el respaldo** (decisión de programador-ah-2, aprobada): una clave mal puesta tiene que verse, no taparse con Claude. *Alternativa:* incluirlos (una línea).
- **AH3 · el respaldo se prende solo si hay clave de Claude.** Si Mauro carga `AI_GATEWAY_API_KEY` en Vercel, el respaldo a Haiku queda activo sin más (es lo que pide el encargo). Para no tenerlo todavía: `MAESTRIA_MODELO_RESPALDO=ninguno`.
- **AH · dependencias:** `@ai-sdk/anthropic` pasó de `devDependencies` a `dependencies` y se declaró `@ai-sdk/gateway` (3.0.104, la misma que ya trae `ai`), porque ahora los importa código de la app.
- **AJ · evaluador externo mientras no hubo clave** (agentes a ciegas, calibrados con `calibrate.ts --importar-hallazgos`). *Descartado:* esperar la clave.
- **AJ · re-evaluar con Claude lo ya generado** cuando llegó la clave, en vez de regenerar (mismo material antes y después, sin más Gemini). *Descartado:* correr `run-agents.ts` completo otra vez (pasaba el tope de Gemini).
- **AJ · no reetiquetar el caso 339 del fixture** para que Claude pase el control de calibración (precisión 67 %, 1 hallazgo discutible).
- **AJ · pistas al prompt de la iteración 1** (la 2 inventaba material de clase) + reglas de AJ3; los rodeos en V/F y en preguntas de recuerdo quedan [BLOQUEADO] a decisión de producto. *Descartado:* agregar por mi cuenta una llamada más por pista.
- **AJ · AJ3 incluye las pistas** (pedido de Mauro); AJ4 queda con devoluciones, el evaluador con Claude y AH4 con Claude.
- **AJ · ningún modelo por defecto cambiado:** Haiku para devoluciones (6 % de contenido falso contra 18 %) queda como variable a decisión de Mauro.
- **AJ · AH4 con Claude se commitea en AJ4**, no en la rama de AH4 (#202), para no reescribir la pila de PR de AH.
- **AI · la baja pide un clic de confirmación** (los escáneres de links darían de baja sin querer); el one-click de Gmail/Outlook sigue por `List-Unsubscribe-Post`. *Descartado:* baja al abrir el link.
- **AI · entorno desconocido = no producción** para mails (manda a menos gente). *Descartado:* tratarlo como producción.
- **AI · ventana de 14 días** en la bienvenida: el día que se prende, nadie con alta vieja recibe «Tu primer paso». *Descartado:* mandarle a toda la base.
- **AI · «tu alumno practicó» cuenta prácticas extra** como primer intento. *Alternativa:* sólo tareas asignadas.
- **AI · orden de ramas AI1 → AI3 → AI4 → AI2 → AI5 → AI6**: el cron de AI2 también junta los pendientes de AI3.
- **AG · dos PR en vez de una por ítem:** AG8 aparte (migración y seguridad) y AG1–AG7 + AG9 + pendientes juntos, porque dos programadores editaron en paralelo las mismas pantallas. *Descartado:* partir bloques de un mismo archivo a mano por ítem.
- **AG · navegación del docente** Hoy · Alumnos/Grupos · Materias · Tareas (la propuesta de AG1). *Descartado:* «Más» en la barra.
- **AG8 · la muestra de /probar reusa la corrección y el componente de respuesta, no el QuizEngine** (que guarda intentos y llama a la IA).
- **AG8 · el servidor reescribe materia, unidades y temas del invitado desde la base** y descarta el contexto libre.
- **AG · «Aprobar todas» con 0 revisadas pide confirmación**, no bloquea.
- **AK · una sola PR para AK0–AK4** (mismas pantallas y rutas editadas en paralelo).
- **AK · los diagnósticos van aparte** de tareas y práctica, y **el alumno no ve el resultado de un diagnóstico por ninguna vía** (el docente sí). *Alternativa:* mostrárselo cuando el docente lo cierre.
- **AK · «Nota de tareas» = promedio del mejor intento de cada tarea.** *Alternativa:* promedio de todos los intentos.
- **AK · el límite de temas abiertos aplica sólo a la práctica del grupo** (no a «otro cuestionario» ni «a reforzar»).
- **AK · el `mode` se muestra como Teoría / Ejercicios / Teoría y ejercicios** (sólo textos) para que «práctica» signifique sólo «sin nota».
- **AL0 · migración 057** para fijar la primera selección (el revisor mostró que sin estado en el servidor `/corregir` entregaba la clave con cualquier selección). *Descartado:* un token firmado en el cliente (se pedían varios).
- **AL0 · la práctica que el alumno se genera solo sigue con las respuestas** (sin nota ni tarea); **sin responder = no acertada**; **corta sin veredicto firmado = sin calificar**; `/api/quiz/attempt/[id]` sin la clave mientras queden intentos.
- **AL2 · contraste con la clase en cada lugar**, sin tocar el token `texto-suave`.
- **AL3 · sin Server Components ni cambio en la carga de la sesión** al final de la cadena (es lo que sigue). **AL5 · las dependencias sin uso quedan en `package.json`.**
- **AL · dos PR de código** (AL0 aparte; AL1–AL5 juntos por archivos compartidos). Detalle en [tanda-al](tanda-al-2026-11-30.md#decisiones-tomadas-por-el-lead--para-revisar).

## Hallazgos para Mauro

- **🔴 AL0 · Hasta esta cadena, la clave de cada tarea viajaba al navegador del alumno.** Cerrado en #221; **la 057 tiene que estar en producción con el deploy** para que también quede cerrado el pedido de la clave pregunta por pregunta.
- **AL · Una corrida de modelos sin registrar** (≈ US$0,31, en AJ): con ella AJ pasa su tope de Gemini (≈ 0,64 de 0,50). No se pudo saber quién la lanzó. [Detalle](tanda-al-2026-11-30.md#hallazgo-una-corrida-de-modelos-sin-registrar).
- **AL1 · Producción sin errores en 7 días** (Sentry y Vercel). Los issues abiertos son de dev.
- **AL3 · Con sesión, ninguna pantalla llega a 60 en celular** (primer pintado de 7–8 s). [Tabla](../calidad/rendimiento-celular-2026-11-30.md).
- **🔴 AJ4 · Pistas que regalan la respuesta ([BLOQUEADO], bloqueante del encargo).** Con Claude Opus 5 como juez, 31 de 89 pistas del prompt actual regalan o dejan servida la respuesta (sobre todo verdadero/falso: 12 de 18, y opción múltiple de puro recuerdo). AJ3 eliminó el material de clase inventado (24 → 0) pero no los rodeos. Opciones: (a) un chequeo con modelo por pista; (b) pista de estrategia, no de contenido, en V/F y preguntas de recuerdo; (c) ajustar la promesa. [Detalle](../calidad/pistas-por-nivel-2026-11-30-claude.md).
- **🔴 AJ4 · Devoluciones con contenido falso: 18 %** (Gemini, concentrado en Superior), y el arreglo de prompt no lo bajó. Con Haiku y el mismo prompt: 6 %, pero explica menos a fondo. [Detalle](../calidad/devoluciones-por-nivel-2026-11-30-claude.md).
- **AJ2/AJ3 · Claude es más severo que el evaluador externo** (Lengua 4 % de preguntas sin hallazgos con los dos); AJ3 bajó los defectos graves en 4 de 5 personas, pero casi todo sigue teniendo algún hallazgo menor. [Claude antes](../calidad/qa-2026-11-30-claude.md) · [después](../calidad/qa-2026-11-30-claude-despues.md).
- **AJ1 · Calibración de Claude:** pasa en Superior; en el control de Secundario falla por 1 hallazgo discutible (`quiz_answers.339`, falta «p > 0» en la consigna). Revisar el fixture.
- ~~**🔴 AH/AJ · No hay clave de Claude válida.**~~ **Resuelto a las 15:50:** Mauro cargó `ANTHROPIC_API_KEY`; AH4 y AJ se corrieron con Claude. Lo que sigue es el texto original. La `AI_GATEWAY_API_KEY` de `.env.local` tiene formato de clave de Google (empieza con `AQ.`), no de Vercel (`vck_…`), y el Gateway responde «Unauthenticated request to AI Gateway». No hay `ANTHROPIC_API_KEY`. Consecuencia: la parte de Claude de AH4 quedó **[BLOQUEADO]** y AJ (que necesita a Claude como evaluador) también, salvo lo que se puede dejar listo sin gastar. **Lo que falta, exacto:** `ANTHROPIC_API_KEY` (de la consola de Anthropic, en el workspace con el crédito promocional que vence el 4/12) en `.env.local`; o una `AI_GATEWAY_API_KEY` real de Vercel (y ahí el gasto sale del Gateway, no del crédito de Anthropic, salvo BYOK). Con la clave: `npx tsx scripts/qa/comparar-por-uso.ts --real --casos=3 --con-sonnet` rellena AH4, y AJ se corre como dice su informe.
- **AH3 · Ojo al cargar la clave mala en Vercel:** si esa misma `AI_GATEWAY_API_KEY` se carga en producción, el respaldo queda «prendido» y cada falla de Gemini intentará Claude, fallará y devolverá el error de siempre (una fila de más en `ai_usage_log`). No rompe nada, pero no sirve: o clave válida, o `MAESTRIA_MODELO_RESPALDO=ninguno`.

- **AH · ¿De qué saldo sale Claude por el AI Gateway?** No hay `ANTHROPIC_API_KEY`, solo `AI_GATEWAY_API_KEY`. El Gateway del equipo no tiene uso en los últimos 30 días y el MCP de Vercel no tiene permiso para leer sus presupuestos (403). Si el Gateway no está con BYOK (la clave de Anthropic cargada en Vercel), el gasto de Claude sale del saldo del Gateway de Vercel y **no** del crédito promocional de Anthropic que vence el 4/12. Revisar en Vercel → AI Gateway → BYOK, o cargar `ANTHROPIC_API_KEY` (el registro de AH2 la prefiere si está).
- **AH · `scripts/qa/run-agents.ts` no existía** aunque el roadmap decía «ya tiene todas las piezas»: hay evaluador (`scripts/qa/lib/evaluator.ts`, con `@anthropic-ai/sdk` y `ANTHROPIC_API_KEY`), rúbrica, personas, calibración y presupuesto, pero no el script que las junta. Lo escribe AJ1.

## Cola de UX (no bloqueante)

- AH1: los enlaces legales aparecen dos veces en `/sign-in` (dentro de la tarjeta y en el pie); ya pasaba antes.
- AH1: en el paso del código, Google sigue arriba como opción principal; se podría ocultar mientras se está en el camino del email.
- AH1: modo oscuro, el 429 y los errores de red de `/sign-in` sin recorrer en el navegador.
- AI: los interruptores de /cuenta/avisos se ven como casillas; el ítem «Avisos por mail» del menú no tiene línea de detalle (los otros sí).
- AG: ver la [cola de AG](tanda-ag-2026-11-29.md#cola-de-ux-siguiente-tanda) (la barra no cambia de nombre hasta recargar tras «Cómo das clases»; tablas del grupo en 390; «Agregar alumno» repetido en Hoy; buscador en /autodidacta y en el filtro de materias; /ayuda y /precios dinámicas).
- AL: ver la [cola de AL](tanda-al-2026-11-30.md#cola-de-ux) («Sumarme a otro grupo» salta en `/aulas`; el foco al abrir un cuestionario; probar ordenar/huecos/emparejar en el navegador).
- AK: ver la [cola de AK](tanda-ak-2026-11-30.md#cola-de-ux) (contador por tema, «Tareas: 1 de 2 entregadas», pestaña «Práctica» con guardado por casilla, temas flojos mezclados, ficha larga a 390).

## Pasos manuales de Mauro

1. ~~Clave de Claude~~ (hecho, 15:50).
2. Verificar en Resend el dominio del remitente y cargar `AUTH_RESEND_KEY`/`AUTH_EMAIL_FROM` en Vercel (AH1).
3. AJ4: elegir (a), (b) o (c) para las pistas de V/F y de recuerdo; leer 10 devoluciones de Gemini y 10 de Haiku y decidir `MAESTRIA_MODELO_EXPLICAR_ERROR`.
4. AJ1: revisar el caso 339 del fixture de calibración.
5. Si se carga `ANTHROPIC_API_KEY` en Vercel, el respaldo a Haiku (AH3) queda activo; para no tenerlo todavía, `MAESTRIA_MODELO_RESPALDO=ninguno`.
6. Quedan ≈ USD 2,4 del tope de Claude de AJ (contando la corrida sin registrar) (crédito que vence el 4/12): sirven para repetir AJ4 cuando se decidan pistas y devoluciones.
7. **AI · mails al docente:** aprobar los textos ([tanda-ai](tanda-ai-2026-11-30.md#los-textos-de-los-mails-para-que-mauro-los-apruebe-antes-de-prenderlo)), correr la 054 en producción, verificar Resend, y recién entonces `MAESTRIA_MAILS_ACTIVOS=1` en Vercel (probarlo antes con su propia cuenta de ADMIN_EMAILS).
8. **AG:** aprobar las 15 preguntas de muestra de «Probá cómo es» ([tanda-ag](tanda-ag-2026-11-29.md#las-15-preguntas-de-muestra-para-que-mauro-las-apruebe)), correr la 055 en producción y revisar el issue #22. Para que un docente con sesión pueda pagar desde /precios hacen falta `MERCADOPAGO_ACCESS_TOKEN` (o el link fijo) y los precios cargados; si no, ve «Escribinos para pasar a pago».
9. **AK:** correr la 056 en producción; revisar las decisiones de AK (diagnóstico sin resultado para el alumno; definición de «Nota de tareas»). En staging, un docente sembrado vence su plan enseguida si se reusa (visto en el e2e; sin investigar).
10. **AL:** correr la **057 antes o junto con el deploy** (`npx tsx scripts/run-migration-057.ts`); para la prueba de humo en el CI, una branch de Neon clonada de staging, marcada `staging` y anonimizada, como secreto `DATABASE_URL_STAGING_CI`; decidir `topic_mastery`; mirar los 34 hallazgos de `npm audit`; resolver en Sentry MAESTRIA-1Y (ya arreglado).
11. **Revisar y mergear la PR final** `cadena-ah-al/integracion` → `main` (todo AH → AL junto). Las migraciones 054 → 057, en orden, **justo antes de mergear**: son aditivas y no le cambian nada al código que hoy está en `main`, y así el deploy (automático al mergear) ya las encuentra.
