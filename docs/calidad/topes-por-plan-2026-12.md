# Topes de IA por plan · BG1 (diciembre 2026)

Estado: **en observación**. Nada bloquea a nadie. Los topes son provisorios hasta completar la tabla de abajo con producción.

## Cómo se mide

- Lectura (solo agregados, solo lectura): `npx tsx scripts/qa/consumo-agregado.ts` (producción, lee `.env.local`; no pide confirmación porque corre en una transacción `READ ONLY`). Con `--env=staging` lee staging; `--json` imprime solo el JSON; `--dias=28` por defecto.
- Un grupo con menos de 5 docentes se junta en «otros»; si «otros» sigue con menos de 5, se suprime.
- Observación: `MAESTRIA_TOPES_POR_PLAN=observar` (o `1`) en Vercel. Sin definir no hace nada. Prendida, `/admin` muestra la tarjeta «Topes por plan (observación)» con cuántos docentes pasarían cada tope en 7 y 28 días, por plan y uso. Se calcula a demanda sobre `ai_usage_log`; no hay migración ni escritura en cada llamada.

## Consumo real (a completar por el lead, USD por docente)

| Grupo | Docentes | Día p50 | Día p90 | Día p99 | Semana p50 | Semana p90 | Semana p99 |
|---|---|---|---|---|---|---|---|
| Todos | | | | | | | |
| Gratis (plan 0) | | | | | | | |
| Pago (planes 1 a 5) | | | | | | | |

Por uso (`endpoint`):

| Uso | Docentes | Día p50 | Día p90 | Día p99 | Semana p90 | Semana p99 |
|---|---|---|---|---|---|---|
| | | | | | | |

## Topes propuestos (provisorios, en `lib/topes-por-plan.ts`)

| Plan | Total por día | Total por semana | Por uso, por día | Por uso, llamadas por día |
|---|---|---|---|---|
| Gratis | US$ 0,25 | US$ 1 | US$ 0,15 | 30 |
| Pago | US$ 1 | US$ 4 | US$ 0,60 | 100 |

Criterio sugerido al completar: el tope total cerca del p99 diario del grupo (que lo pase solo un uso fuera de lo común), el semanal de 3 a 4 veces el diario, y por uso el p99 de ese uso. Ajustar `TOPES_PROVISORIOS` y sacar la marca de provisorio.

## Cuántos pasarían (a completar con la tarjeta de /admin)

| Plan | Uso | Activos 7 d | Pasarían 7 d | Activos 28 d | Pasarían 28 d |
|---|---|---|---|---|---|
| | | | | | |

## Decisión pendiente (Mauro)

- Si los números cierran, pasar de observación a corte (otra tanda): qué se le dice al docente y qué pasa con lo ya generado.
- No se cambian planes, precios ni cupos con esto.
