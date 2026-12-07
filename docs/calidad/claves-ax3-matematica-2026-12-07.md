# Matemática con el verificador Sonnet (tanda AX, control: código de antes)

Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging. Gasto estimado: US$0,3903 (tope US$1,0000). Juez con esfuerzo medio. Plazo del verificador: 4,0 s para las dos llamadas (el código de antes).

«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.

| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sin verificador (línea de base del set) | 3 | 20 | 2 (10,0 %) | 3 (15,0 %) | s/d | s/d | s/d | s/d | s/d | s/d |
| Sonnet | 3 | 30 | 0 (0,0 %) | 0 (0,0 %) | 8 | 4 | 1 | 7,2 s / 7,3 s | 30,2 s / 36,7 s | US$0,0754 |


## Claves mal que llegaron igual

Ninguna.

## Conclusión

SIN los cambios de AX3 (corrió desde la carpeta principal): sirve de control del código de antes, no de los cambios. 3 pedidos, 30 preguntas: 0 claves mal y 0 defectos; sin verificador, 2 claves mal de 20 en esos pedidos. 1 sin verificar. Costo por cuestionario de 10: US$0,0754.
