# Modelos por uso (2026-11-30)

Sólo medición (tanda AH · AH4): **no se cambió ningún modelo por defecto.** 3 casos por uso y modelo, con los mismos prompts que arma la app. Generado por `scripts/qa/comparar-por-uso.ts`.

Descartado = esquema inválido, validador de calidad (pista que revela la respuesta, devolución sin sus 4 secciones, generación con menos preguntas que las pedidas, lectura con casi ningún tema) o error del proveedor. Costo = `estimateCostUsd` con los tokens reales de cada llamada. Gasto total medido: USD 0.4126 gastados de un techo de USD 0.80.

### Generación de cuestionarios

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 6,5 s | 7,6 s | US$0,0040 | — |
| claude-haiku-5-5 | 3 de 3 | 0 | 28,3 s | 52,9 s | US$0,0042 | — |
| claude-sonnet-5-5 | 3 de 3 | 0 | 41,4 s | 59,3 s | US$0,0948 | — |

### Pista

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 1,2 s | 1,3 s | US$0,0003 | — |
| claude-haiku-5-5 | 3 de 3 | 0 | 3,0 s | 4,4 s | US$0,0004 | — |
| claude-sonnet-5-5 | 3 de 3 | 0 | 1,9 s | 2,1 s | US$0,0050 | — |

### Devolución del error

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 1,9 s | 2,0 s | US$0,0009 | — |
| claude-haiku-5-5 | 3 de 3 | 0 | 7,1 s | 8,1 s | US$0,0010 | — |
| claude-sonnet-5-5 | 3 de 3 | 0 | 7,6 s | 11,8 s | US$0,0155 | — |

### Lectura de programa

| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite | 3 de 3 | 0 | 1,7 s | 1,7 s | US$0,0009 | — |
| claude-haiku-5-5 | 3 de 3 | 0 | 4,6 s | 5,9 s | US$0,0008 | — |
| claude-sonnet-5-5 | 3 de 3 | 0 | 3,4 s | 3,5 s | US$0,0097 | — |

## Lectura (30/11, con Claude; corrida pedida por Mauro antes de cerrar AJ)

- Con `ANTHROPIC_API_KEY` cargada, **Haiku 5.5 y Sonnet 5.5 funcionan en los cuatro usos** (3 de 3, ningún descarte). El [BLOQUEADO] de AH4 queda resuelto.
- **Costo:** Haiku cuesta lo mismo que Gemini flash-lite en los cuatro usos (US$0,0004–0,0042 por llamada). Sonnet, entre 10 y 25 veces más.
- **Tiempo:** Gemini es el más rápido en generación (p50 6,5 s contra 28 s de Haiku y 41 s de Sonnet) y en devoluciones (1,9 s contra 7 s). En pista y lectura de programa, Claude está a la par o mejor (Gemini tuvo una cola de 154 s en la pista en la 1.ª corrida).
- **Calidad:** esta tabla no la mide. La medición de AJ4 sí, para devoluciones: con Claude Opus 5 como juez, las de Haiku tienen contenido falso en 6 % contra 18 % de Gemini, pero explican del todo la confusión en menos casos ([devoluciones evaluadas por Claude](devoluciones-por-nivel-2026-11-30-claude.md)).
- **Recomendación:** no cambiar ningún modelo por defecto (regla de la cadena). Dos cambios por variable, sin deploy de código, para que Mauro decida: `MAESTRIA_MODELO_RESPALDO` queda en Haiku por defecto si la clave está en Vercel (sirve: anda en los cuatro usos); y `MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5` si prefiere menos errores a cambio de devoluciones más lentas y algo menos finas.

Gasto de esta corrida: USD 0,4126 (la tabla de arriba) + USD 0,4071 de una 1.ª corrida que cortó el techo de 0,40 antes de la lectura de programa.
