# Calidad en otras materias (AX4)

Medición de la tanda AX: Lengua, Historia, Biología, Física e Inglés, 2 pedidos de 10 por materia (uno de secundario y uno del ingreso, Superior 1.º). Generación Haiku 5.5 con esfuerzo bajo, sin respaldo; verificador Sonnet; juez Opus con la etiqueta ampliada (clave mal, más de una correcta, explicación contradice, contenido falso, fuera del temario, nivel inadecuado). Un «error» es cualquiera de los seis en true. Todo contra staging, con Gemini en 0.

Los datos crudos están en esta carpeta: `otras-materias-set-2026-12-07.json` (línea de base), `otras-materias-ax3-2026-12-07.{md,json}` y `otras-materias-ax3b-2026-12-07.{md,json}`, y `claves-ax3-matematica-2026-12-07.{md,json}` (matemática). La vuelta AX2 fue el primer contenido de este mismo archivo, que queda en el historial de git.

## Antes y después

| Vuelta | Qué era | Preguntas | Con algún error | Claves mal | Sin verificar | Costo por cuestionario de 10 (generación + verificador) |
|---|---|---|---|---|---|---|
| Línea de base | Sin verificador | 100 | 8 (8,0 %) | 0 (0,0 %) | s/d | s/d |
| AX2 | Verificador Sonnet, prompts de siempre | 99 | 7 (7,1 %) | 1 (1,0 %) | 0 | US$0,0687 |
| AX3 | Coherencia que también mira el contenido + reglas por materia | 100 | 5 (5,0 %) | 1 (1,0 %) | 7 | US$0,0663 |
| AX3b | Lo anterior + plazo propio para la coherencia (6 s) + segunda ronda de reglas | 100 | 8 (8,0 %) | 0 (0,0 %) | 0 | US$0,0745 |

Con 100 preguntas por vuelta, la diferencia entre 5 y 8 errores es ruido: no hay evidencia de que AX3 ni AX3b mejoren o empeoren a AX2 ni a la línea de base.

### Por materia (errores sobre 20 preguntas; Lengua en AX2: 3 de 19)

| Materia | Línea de base | AX2 | AX3 | AX3b | Tipo de error que domina en AX3b |
|---|---|---|---|---|---|
| Lengua | 4 (20 %) | 3 (15,8 %) | 1 (5 %) | 4 (20 %) | Contenido falso (clasificar palabras por el acento) y nivel inadecuado (preguntas que repiten el texto) |
| Historia | 2 (10 %) | 3 (15 %) | 1 (5 %) | 2 (10 %) | Contenido falso (la Campaña del Desierto bajo Roca; Pavón y la reforma de 1860) |
| Biología | 1 (5 %) | 0 (0 %) | 1 (5 %) | 2 (10 %) | Contenido falso (propiedades laterales de biomoléculas) |
| Física | 0 (0 %) | 1 (5 %) | 2 (10 %) | 0 (0 %) | Sin errores en la última vuelta |
| Inglés | 1 (5 %) | 0 (0 %) | 0 (0 %) | 0 (0 %) | Sin errores |

### Por tipo de error, última vuelta (AX3b, 100 preguntas)

Contenido falso 6, más de una correcta 2, nivel inadecuado 2, explicación contradice 1, clave mal 0, fuera del temario 0 (una pregunta puede sumar en varios).

### Matemática (control, 3 pedidos, 30 preguntas, con los cambios de AX3)

0 claves mal y 0 defectos (la línea de base de esos mismos pedidos: 2 claves mal de 20, 10 %). Costo por cuestionario de 10: US$0,0754. Los prompts de matemática no cambiaron (hash igual al de antes) y el verificador no la empeoró. Hubo 1 «sin verificar» en 30 y 8 rehechas.

## Costo

- Verificador Sonnet en otras materias: ≈ US$0,07 por cuestionario de 10 (US$0,066 a 0,075 según la vuelta), contra ≈ US$0,02 de AS0 con verificador Haiku y esfuerzo bajo. Son 3 a 4 veces más, y siguen siendo centavos (1.000 cuestionarios por mes ≈ US$70).
- Gasto de la tanda AX: ≈ US$5,60 de los 8 de tope (incluye el juez Opus, que es lo más caro).

## Conclusión

1. **La meta de claves (< 2 %) se cumple en todas las materias**, pero ya se cumplía sin verificador en este set (0 claves mal sobre 100). Con el verificador hubo 1 clave mal en AX2 y en AX3 y 0 en AX3b. Donde el verificador sí mueve la aguja es en matemática (10 % de claves mal sin verificador contra 0 % con él).
2. **La meta de < 2 % de errores en cada materia no se cumple en Lengua, Historia ni Biología.** Se quedan entre 5 y 20 % según la vuelta. Casi todo es contenido falso en el enunciado o en la explicación con la clave bien: clasificaciones gramaticales mal hechas, un hecho atribuido al período equivocado, una propiedad química lateral inexacta. Física e Inglés están en 0 a 10 %, dentro del ruido de 20 preguntas.
3. **Las reglas de prompt no bajaron el contenido falso de forma medible.** Cada ronda corrigió los casos que había visto y apareció otro distinto (por ejemplo, «historia» dicha esdrújula en lugar de «murciélago»). Es el comportamiento esperable de un generador chico que no verifica lo que afirma.
4. **La coherencia con revisión de contenido sí detecta cosas** (los rechazos subieron: 17 rehechas y 7 descartadas en AX3b contra 12 y 4 en AX2), pero deja pasar otras. Con el plazo de 4 s dio 7 «sin verificar» (5 en Física); con 6 s para la coherencia se resolvió (0 en AX3b).
5. **Limitación de la medición:** el juez es otro modelo y también puede equivocarse, así que qa tiene que mirar a mano las preguntas marcadas y una muestra de las que no. Cien preguntas por vuelta no alcanzan para distinguir 5 % de 8 %.

## Propuesta para Mauro (no implementada)

- **Verificar contenido con más esfuerzo sólo en Lengua, Historia y Biología:** una tercera llamada de «revisor de contenido» con Sonnet o Opus y esfuerzo medio, sólo para esas materias y sólo en las preguntas que lleguen. Sube el costo y el tiempo por cuestionario (no medido); habría que decidir si es aceptable.
- **Que la docente revise lo sensible:** marcar en el borrador las preguntas de esas materias («revisá este dato») y que la docente confirme antes de publicar. Es lo que haría una profesora con material nuevo, y no cuesta modelo.
- **Generar con un modelo más grande en esas tres materias** (Sonnet en vez de Haiku): más caro, y habría que medir si baja el contenido falso.
- **Dejar como está** y avisar en la ayuda que, en Lengua, Historia y Biología, conviene leer cada pregunta antes de publicar.

Cualquiera de las tres primeras necesita otra medición con un set más grande (≥ 200 por materia) para poder decir algo con confianza.
