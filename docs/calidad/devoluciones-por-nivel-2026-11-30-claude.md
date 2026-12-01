# Devoluciones del error por nivel — evaluadas por Claude (30/11/2026)

Las devoluciones ya generadas por `scripts/qa/medir-devoluciones-por-nivel.ts` (30 casos ficticios por nivel), exportadas a ciegas y evaluadas por **Claude Opus 5** (effort high) con `scripts/qa/evaluar-con-claude.ts --tipo=devoluciones`. Por devolución: **explica la confusión** (sí / parcial / no), **es correcta** (lo que dice es verdad y coherente con la respuesta correcta) y **adecuada al nivel**.

| Corrida | Modelo | Evaluadas | Explica: sí | parcial | no | **Con contenido falso** | Nivel inadecuado |
|---|---|---|---|---|---|---|---|
| Antes (13:38) | gemini-3.1-flash-lite | 90 | 71 (79 %) | 14 | 5 | **17 (19 %)** | 1 |
| Después de AJ4 (14:13) | gemini-3.1-flash-lite | 87 (3 cayeron por la API) | 73 (84 %) | 11 | 3 | **16 (18 %)** | 2 |
| Prueba (16:24), mismo prompt | claude-haiku-5-5 (`MAESTRIA_MODELO_EXPLICAR_ERROR`) | 90 | 58 (64 %) | 26 | 6 | **5 (6 %)** | 0 |

Por nivel (falsas): Gemini antes 6 / 3 / 8, después 2 / 6 / 8, Haiku 2 / 1 / 2 (Primario / Secundario / Superior).

## Lectura

- **El arreglo de AJ4 en el prompt** (diagnóstico verdadero, nada falso, títulos literales, regla de 1.º/2.º año) mejoró un poco el diagnóstico (79 % → 84 %) pero **no bajó el contenido falso** (≈ 18 %, concentrado en Superior). Ejemplos que siguen: «el Sol es una bola de fuego», «los símbolos químicos vienen generalmente del latín o griego», «12 es la masa atómica del carbono».
- **Haiku con el mismo prompt** dice muchas menos cosas falsas (6 %) pero explica menos a fondo qué confundió el alumno (más «parcial»). Costo por llamada parecido a Gemini (AH4: US$0,0010 contra 0,0009) y más lento (p50 7 s contra 2 s).
- **Cautela:** el juez es Opus 5 evaluando a otro modelo de Claude; puede haber preferencia propia. Antes de decidir, conviene que Mauro lea 10 de cada una (están en el scratchpad de la sesión y se regeneran con los comandos de abajo).
- La calibración de Claude como evaluador (`calibrate.ts`) es sobre cuestionarios, no sobre devoluciones: estos números son una opinión de Claude con criterio fijo, no una medición calibrada.

## Para repetir

```bash
npx tsx scripts/qa/medir-devoluciones-por-nivel.ts --env=staging --ciego=<dir>           # Gemini (~US$0,08)
MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5 npx tsx scripts/qa/medir-devoluciones-por-nivel.ts --env=staging --ciego=<dir>   # Haiku (necesita ANTHROPIC_API_KEY en el entorno)
npx tsx scripts/qa/evaluar-con-claude.ts --tipo=devoluciones --entrada=<dir> --salida=<dir2> --effort=high --max-usd=2   # ~US$1,1–1,5
```
