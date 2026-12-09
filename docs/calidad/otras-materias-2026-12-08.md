# Calidad en otras materias, segunda muestra sobre preguntas nuevas (tanda BE, BE3)

**Estado: esqueleto. Los números de la segunda muestra los completa el lead después de correrla.**

Qué cambió respecto de la primera muestra (AX3c, [otras-materias-ax3c-2026-12-07.md](otras-materias-ax3c-2026-12-07.md)):

- Pedidos nuevos (`PEDIDOS_OTRAS_2` en `scripts/qa/medir-claves.ts`): mismas cinco materias y misma estructura (2 pedidos de 10 por materia, uno de secundario y uno de Superior primer año), pero **ningún tema repetido**. Textos y datos ficticios (la comprensión lectora de Lengua es un texto inventado sobre una biblioteca).
- **Reglas de Inglés** (`REGLAS_INGLES` en `lib/education-context.ts`): una sola opción correcta en el contexto, sin variantes aceptables (británico/americano, contracciones, «will»/«going to»), marcador que obligue el tiempo verbal, V/F con un solo punto verificable, explicación final. Es el único cambio de generación; las otras cuatro materias reciben el mismo prompt que en AX3c.
- Inglés **no** entra en la revisión de contenido del verificador (sigue sólo Lengua, Historia, Biología y Física). Motivo: suma una llamada de coherencia por pregunta sin beneficio medido; esta muestra mide primero el efecto de las reglas solas. Si Inglés sigue con «más de una correcta», la siguiente jugada es sumarlo a la coherencia.
- Misma configuración: generación Haiku 5.5 con esfuerzo bajo, verificador Sonnet, juez Opus con esfuerzo medio, staging, Gemini en 0.

## Cómo se corrió

```
(comando exacto, fecha, commit y gasto: a completar)
```

## Resultado global

| Muestra | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| AX3c (primera, Sonnet) | 10 | 97 | 0 (0,0 %) | 4 (4,1 %) | 26 | 14 | 1 | 7,0 s / 8,9 s | 26,9 s / 33,6 s | US$0,0876 |
| BE3 (segunda, Sonnet) | 10 | | | | | | | | | |

La segunda muestra no trae «sin verificador» (se corre con `--sin-base`); la línea de base de AX3c fue 8,0 % con algún defecto.

## Por materia (con algún error)

| Materia | AX3c: juzgadas | AX3c: con error | BE3: juzgadas | BE3: con error |
|---|---|---|---|---|
| Lengua | 19 | 1 (5,3 %) | | |
| Historia | 19 | 0 (0,0 %) | | |
| Biología | 20 | 1 (5,0 %) | | |
| Física | 20 | 1 (5,0 %) | | |
| **Inglés** | 19 | 1 (5,3 %) | | |
| Total | 97 | 4 (4,1 %) | | |

## Por tipo de error (total)

| Tipo | AX3c | BE3 |
|---|---|---|
| Clave mal | 0 | |
| Más de una correcta | 2 (2,1 %) | |
| Explicación contradice | 0 | |
| Contenido falso | 1 (1,0 %) | |
| Fuera del temario | 0 | |
| Nivel inadecuado | 1 (1,0 %) | |

## Inglés en particular

En AX3c y en la corrida anterior Inglés tuvo «más de una correcta» (ej.: «whose» como sujeto de la relativa). Preguntas de Inglés con error en la segunda muestra: (a completar).

## Preguntas con error que llegaron igual

(a completar, con materia, enunciado recortado, tipo de error y nota del juez)

## Conclusión

(a completar: ¿Inglés bajó? ¿alguna materia superó 2 %? n ≈ 100 sigue dando ±3 puntos: comparar con cautela. Decisión sobre sumar Inglés a la coherencia.)
