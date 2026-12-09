# BE1 · La práctica del alumno con el verificador (2026-12-09)

Medición real, con modelos de Anthropic (staging; el script no escribe en la base).

Modelos: generación claude-haiku-5-5 (esfuerzo bajo, sin respaldo) · verificador claude-sonnet-5-5.

| Variante | Corridas | Preguntas que llegan (prom.) | Primera p50 | Primera p90 | Total p50 | Total p90 | Costo por práctica de 10 | Sin verificar | Mal |
|---|---|---|---|---|---|---|---|---|---|
| antes | 12 | 10,0 | 21,4 s | 32,2 s | 21,4 s | 32,2 s | US$0,0040 | 0 | 0 |
| vivo | 12 | 10,0 | 4,8 s | 5,5 s | 13,5 s | 17,8 s | US$0,0068 | 0 | 0 |
| despues | 12 | 9,3 | 6,7 s | 7,8 s | 22,5 s | 44,7 s | US$0,0691 | 0 | 28 |

Meta (primera pregunta ≤ 12 s): se cumple (p90 7,8 s). Costo por práctica de 10: US$0,0040 antes, US$0,0691 después.

Costo total de la medición: US$0,9579 (por tokens; no incluye pensamiento ni lo que no se registra si un plazo vence).

## Cómo leerlo

- **antes**: el camino viejo de la respuesta JSON. No hay stream: la «primera» es el total.
- **despues**: lotes en paralelo + verificador con `soloVerificadas`. La «primera» es la primera pregunta que sale del servidor (lo que vería un cliente en vivo); el cliente de hoy espera el JSON completo, o sea el total.
- **vivo**: en paralelo sin verificador, para separar el costo del verificador del efecto del paralelo.
- «Sin verificar» y «Mal» cuentan veredictos del verificador (una pregunta rehecha cuenta de nuevo).

## Segunda muestra: Haiku como verificador (código con el plazo global de 25 s)

`MAESTRIA_MODELO_VERIFICAR_PREGUNTA` apuntando a Haiku, 4 pedidos × 1 corrida, variante «despues». US$0,0656.

| Verificador | Corridas | Preguntas que llegan (prom.) | Primera p90 | Total p50 | Total p90 | Costo por práctica de 10 | «Mal» por corrida |
|---|---|---|---|---|---|---|---|
| Sonnet (arriba) | 12 | 9,3 | 7,8 s | 22,5 s | 44,7 s | US$0,0691 | 2,3 |
| Haiku | 4 | 9,0 | 6,2 s | 19,4 s | 26,1 s | US$0,0164 | 5,0 |

## Lectura del lead (para Mauro)

- **La meta de latencia se cumple con los dos** (primera pregunta p90 ≤ 12 s). El total p90 bajó de 44,7 s a 26,1 s; parte es el plazo global de 25 s que se agregó tras la revisión (la muestra de Sonnet corrió antes).
- **Costo:** con Sonnet la práctica de 10 cuesta ~17 veces lo de antes (US$0,004 → US$0,069); con Haiku, ~4 veces (US$0,016).
- **Haiku marca «mal» el doble de seguido que Sonnet** (5 contra 2,3 por corrida). Con 4 corridas no alcanza para saber si es más estricto o si se equivoca más (falsos «mal» que hacen rehacer preguntas buenas). Antes de elegir Haiku haría falta medir su acuerdo con Sonnet sobre las mismas preguntas.
- **No se cambió ningún modelo por defecto** (regla del loop). La elección es una variable: `MAESTRIA_MODELO_VERIFICAR_PREGUNTA`.
