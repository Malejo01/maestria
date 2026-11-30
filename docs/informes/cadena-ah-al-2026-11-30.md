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
| AH | AH4 · medir por uso | `tanda-ah/ah4-medir` (sobre AH2) | [#202](https://github.com/Malejo01/maestria/pull/202) | PR abierta; Gemini medido; **Claude [BLOQUEADO]** (sin clave válida) |
| AH | AH5 · secretos | — | #181 | hecho en el paso 0 del 29/11 |
| AH | Cierre · informe (= integración de AH) | `tanda-ah/integracion` | (esta PR) | **AH cerrada** |

## Equipos

- **AH** (cerrado): `programador-ah`, `programador-ah-2`, `qa-ah`, `ux-ui-ah`.

## Migraciones nuevas (para producción, en orden)

## Variables para Vercel

Todas opcionales; ninguna cambia nada sin valor. Detalle en [tanda-ah](tanda-ah-2026-11-29.md#variables-para-vercel).

- `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM` (AH1, ya existían), `MAESTRIA_MAILS_CODIGO_DIA` (AH1, default 300).
- `MAESTRIA_MODELO_<USO>`, `MAESTRIA_MODELO_RESPALDO` (AH2/AH3), `ANTHROPIC_API_KEY` o una `AI_GATEWAY_API_KEY` real de Vercel.

## Gasto de modelos

| Hora | Tanda · ítem | Llamadas | USD |
|---|---|---|---|
| 12:42 (AR) | AH · AH4, 1.ª corrida real (`comparar-por-uso.ts --real --casos=3 --con-sonnet`): Gemini 12 llamadas; Claude rechazado por el Gateway (0) | 12 | 0,0149 |
| 12:44 (AR) | AH · prueba mínima del Gateway (rechazada, sin costo) | 1 | 0 |
| ~13:00 (AR) | AH · AH4, 2.ª corrida real (tabla de base, ANSI limpio): Gemini | 12 | 0,0149 |
| | **Total AH** | | **0,0298** de 0,50 |

## Decisiones tomadas por el lead — para revisar

- **AH2 · Claude por el AI Gateway.** No hay `ANTHROPIC_API_KEY`; sí `AI_GATEWAY_API_KEY`. `anthropic/*` va por el Gateway y, si algún día aparece `ANTHROPIC_API_KEY`, directo con `@ai-sdk/anthropic` (tiene prioridad). *Descartado:* exigir `ANTHROPIC_API_KEY` y dejar AH2/AH3 sin proveedor de Claude.
- **AH2 + AH3 en una sola PR.** El respaldo vive dentro de `lib/modelos-ia.ts` y separar los dos ítems en commits limpios no era posible sin partir el módulo. *Descartado:* dos PR con un archivo partido a mano.
- **AH3 · 401/403 no disparan el respaldo** (decisión de programador-ah-2, aprobada): una clave mal puesta tiene que verse, no taparse con Claude. *Alternativa:* incluirlos (una línea).
- **AH3 · el respaldo se prende solo si hay clave de Claude.** Si Mauro carga `AI_GATEWAY_API_KEY` en Vercel, el respaldo a Haiku queda activo sin más (es lo que pide el encargo). Para no tenerlo todavía: `MAESTRIA_MODELO_RESPALDO=ninguno`.
- **AH · dependencias:** `@ai-sdk/anthropic` pasó de `devDependencies` a `dependencies` y se declaró `@ai-sdk/gateway` (3.0.104, la misma que ya trae `ai`), porque ahora los importa código de la app.

## Hallazgos para Mauro

- **🔴 AH/AJ · No hay clave de Claude válida.** La `AI_GATEWAY_API_KEY` de `.env.local` tiene formato de clave de Google (empieza con `AQ.`), no de Vercel (`vck_…`), y el Gateway responde «Unauthenticated request to AI Gateway». No hay `ANTHROPIC_API_KEY`. Consecuencia: la parte de Claude de AH4 quedó **[BLOQUEADO]** y AJ (que necesita a Claude como evaluador) también, salvo lo que se puede dejar listo sin gastar. **Lo que falta, exacto:** `ANTHROPIC_API_KEY` (de la consola de Anthropic, en el workspace con el crédito promocional que vence el 4/12) en `.env.local`; o una `AI_GATEWAY_API_KEY` real de Vercel (y ahí el gasto sale del Gateway, no del crédito de Anthropic, salvo BYOK). Con la clave: `npx tsx scripts/qa/comparar-por-uso.ts --real --casos=3 --con-sonnet` rellena AH4, y AJ se corre como dice su informe.
- **AH3 · Ojo al cargar la clave mala en Vercel:** si esa misma `AI_GATEWAY_API_KEY` se carga en producción, el respaldo queda «prendido» y cada falla de Gemini intentará Claude, fallará y devolverá el error de siempre (una fila de más en `ai_usage_log`). No rompe nada, pero no sirve: o clave válida, o `MAESTRIA_MODELO_RESPALDO=ninguno`.

- **AH · ¿De qué saldo sale Claude por el AI Gateway?** No hay `ANTHROPIC_API_KEY`, solo `AI_GATEWAY_API_KEY`. El Gateway del equipo no tiene uso en los últimos 30 días y el MCP de Vercel no tiene permiso para leer sus presupuestos (403). Si el Gateway no está con BYOK (la clave de Anthropic cargada en Vercel), el gasto de Claude sale del saldo del Gateway de Vercel y **no** del crédito promocional de Anthropic que vence el 4/12. Revisar en Vercel → AI Gateway → BYOK, o cargar `ANTHROPIC_API_KEY` (el registro de AH2 la prefiere si está).
- **AH · `scripts/qa/run-agents.ts` no existía** aunque el roadmap decía «ya tiene todas las piezas»: hay evaluador (`scripts/qa/lib/evaluator.ts`, con `@anthropic-ai/sdk` y `ANTHROPIC_API_KEY`), rúbrica, personas, calibración y presupuesto, pero no el script que las junta. Lo escribe AJ1.

## Cola de UX (no bloqueante)

- AH1: los enlaces legales aparecen dos veces en `/sign-in` (dentro de la tarjeta y en el pie); ya pasaba antes.
- AH1: en el paso del código, Google sigue arriba como opción principal; se podría ocultar mientras se está en el camino del email.
- AH1: modo oscuro, el 429 y los errores de red de `/sign-in` sin recorrer en el navegador.

## Pasos manuales de Mauro

1. **Clave de Claude** (urgente, antes del 4/12): `ANTHROPIC_API_KEY` del workspace con el crédito promocional en `.env.local`. Destraba AH4 (Claude) y AJ.
2. Verificar en Resend el dominio del remitente y cargar `AUTH_RESEND_KEY`/`AUTH_EMAIL_FROM` en Vercel (AH1).
