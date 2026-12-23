# CB3 · Revisar el contenido en Química, Naturales y Geografía

Modelo real (Sonnet, el verificador de producción) contra staging, SOLO la llamada de coherencia. Fecha 2026-12-20. Gasto medido: US$0,1923 (tope US$0,2000).

Materias: Química, Ciencias Naturales, Geografía. n = 35. Verdad: la etiqueta existente (en CB1 la final, con la relectura de Opus; en BN2 la de su informe). Las dos condiciones corren sobre la misma pregunta a la vez.

| | Antes (coherencia sin contenido, plazo 4 s) | Después (coherencia con contenido, plazo 6 s) |
|---|---|---|
| Preguntas medidas | 35 | 35 |
| Con algún error (verdad) | 3 | 3 |
| Errores atrapados | 0 de 3 (0,0 %) | 1 de 3 (33,3 %) |
| Falsos «mal» (sobre las sin defecto) | 1 de 32 (3,1 %) | 1 de 32 (3,1 %) |
| Vencidas | 0 de 35 | 0 de 35 |
| Latencia p50 / p90 | 1,5 s / 1,9 s | 1,6 s / 3,0 s |
| Costo por llamada | US$0,0025 | US$0,0030 |
| Tokens de salida (promedio) | 72 | 68 |

## Errores conocidos

- n:nat-1-1 (Ciencias Naturales): antes ok · después ok
- b:sonnet-qui-i-1 (Química): antes ok · después ok
- b:sonnet-alu-c-9 (Ciencias Naturales): antes ok · después mal (coherencia)

## Cambios de veredicto (antes → después)

- b:sonnet-alu-c-9: ok → mal; verdad: con error. Motivo: Sin rotación, la Tierra seguiría orbitando: habría un día y una noche por año (~6 meses cada uno), no una cara siempre iluminada.

## Veredicto: NO se integra (no se tocó `lib/education-context.ts`)

- **Aceptación 1, atrapar los 2 errores de BN2 y los de contenido de CB1: no se cumple.** Atrapó 1 de 3. Sí: la Tierra sin rotación (`b:sonnet-alu-c-9`, Naturales). No: «dentro de un grupo ... al descender en el período» (`b:sonnet-qui-i-1`, Química) ni el de CB1 `n:nat-1-1` (Archaea/Bacteria, opción A mezcla dos dominios). Son los dos tipos de error que la revisión de contenido genérica no ve: una palabra cambiada (grupo/período) y una opción mal redactada.
- **Aceptación 2, como mucho 1 falso «mal» más: se cumple.** Los falsos «mal» son 1 de 32 antes y 1 de 32 después, y es la misma pregunta (`n:nat-1-4`, la conservación de la masa); no suma ninguno.
- **Plazo.** Con contenido la coherencia ya tiene 6 s (factor 1,5 de `materiaConRevisionDeContenido`). Con 35 preguntas: 0 vencidas en las dos condiciones, p50 1,5 → 1,6 s y p90 1,9 → 3,0 s; el máximo observado queda a la mitad del plazo de 6 s. El plazo de 6 s alcanza; no hace falta tocar nada, y el de 4 s también habría alcanzado (p90 3,0 s). Costo por llamada: US$0,0025 → US$0,0030 (+20 %).
- **Límites.** n = 35 y una corrida por condición (la variación del modelo entre corridas no está medida); no hubo relectura de Opus (el tope de US$0,2 se gastó casi entero en las 70 llamadas: US$0,1923); la verdad es la etiqueta existente. Las `REGLAS_*` de exactitud actúan en la **generación**, no en el verificador, así que esta medición no las evalúa: solo mide el efecto de entrar en la revisión de contenido.
- **Siguiente paso posible (fuera de CB3):** si se quieren las reglas de Química y Naturales en la generación, hacerlo sin sumar la revisión de contenido del verificador (que cuesta +20 % por llamada y atrapó 1 de 3), y medir el efecto sobre los errores de generación con la muestra de BN2/CB1, no con el verificador.
