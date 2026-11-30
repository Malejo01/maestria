# Modelos por uso (2026-11-30)

Sólo medición (tanda AH · AH4): **no se cambió ningún modelo por defecto.** 3 casos por uso y modelo, con los mismos prompts que arma la app. Generado por `scripts/qa/comparar-por-uso.ts`.

Descartado = esquema inválido, validador de calidad (pista que revela la respuesta, devolución sin sus 4 secciones, generación con menos preguntas que las pedidas, lectura con casi ningún tema) o error del proveedor. Costo = `estimateCostUsd` con los tokens reales de cada llamada. Gasto total medido: USD 0.0149 gastados de un techo de USD 0.20.

### Generación de cuestionarios

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 7,0 s | 46,8 s | US$0,0030 | — |
| claude-haiku-5-5 | — | — | — | — | — | sin clave válida de Claude (AI Gateway rechazó la clave) |

### Pista

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 1,5 s | 1,7 s | US$0,0002 | — |
| claude-haiku-5-5 | — | — | — | — | — | sin clave válida de Claude (AI Gateway rechazó la clave) |

### Devolución del error

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 2,2 s | 6,2 s | US$0,0008 | — |
| claude-haiku-5-5 | — | — | — | — | — | sin clave válida de Claude (AI Gateway rechazó la clave) |

### Lectura de programa

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 2,7 s | 3,3 s | US$0,0009 | — |
| claude-haiku-5-5 | — | — | — | — | — | sin clave válida de Claude (AI Gateway rechazó la clave) |
