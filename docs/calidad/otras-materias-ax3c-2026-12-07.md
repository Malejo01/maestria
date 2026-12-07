# Calidad en otras materias con el verificador prendido (AX2)

Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging. Gasto estimado: US$1,5865 (tope US$1,7000). Juez con esfuerzo medio. Plazo del verificador: 4,0 s.

«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.

| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sin verificador (línea de base del set) | 10 | 100 | 0 (0,0 %) | 8 (8,0 %) | s/d | s/d | s/d | s/d | s/d | s/d |
| Sonnet | 10 | 97 | 0 (0,0 %) | 4 (4,1 %) | 26 | 14 | 1 | 7,0 s / 8,9 s | 26,9 s / 33,6 s | US$0,0876 |

## Por materia y por tipo de error

«Con algún error» = cualquiera de los seis tipos en true (una pregunta puede sumar en varios). Meta de AX3: menos de 2 % en cada materia.

### Sonnet

| Materia | Juzgadas | Con algún error | Clave mal | Más de una correcta | Explicación contradice | Contenido falso | Fuera del temario | Nivel inadecuado |
|---|---|---|---|---|---|---|---|---|
| Lengua | 19 | 1 (5,3 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (5,3 %) |
| Historia | 19 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Biología | 20 | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Física | 20 | 1 (5,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Inglés | 19 | 1 (5,3 %) | 0 (0,0 %) | 1 (5,3 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Total | 97 | 4 (4,1 %) | 0 (0,0 %) | 2 (2,1 %) | 0 (0,0 %) | 1 (1,0 %) | 0 (0,0 %) | 1 (1,0 %) |


## Preguntas con error que llegaron igual

- Sonnet · len-i: «En la palabra «canción», la sílaba tónica es la última, por lo que se clasifica como aguda y lleva tilde por terminar en -n.» — Nivel inadecuado · Contenido de tildación muy elemental (primaria) para un primer año de nivel superior.
- Sonnet · bio-s: «Un estudiante observa que, al apretar con fuerza una pelota de goma, la sangre de un dedo se pone blanquecina y, al soltarla, recupera su co» — Contenido falso · El enunciado sugiere erróneamente que la sangre 'llega a la mano' también por las venas y es innecesariamente enredado.
- Sonnet · fis-i: «Un barco navega con velocidad relativa al agua $\vec{v}_1 = (3\ \text{m/s};\ 4\ \text{m/s})$ y la corriente le aporta $\vec{v}_2 = (5\ \text» — Más de una correcta · La opción B da el mismo módulo correcto (8√2 ≈ 11,3) aunque añade un vector erróneo: distractor ambiguo.
- Sonnet · ing-i: «En la oración "The engineer whose design won the prize celebrated with her team", el pronombre relativo whose indica posesión y reemplaza a » — Más de una correcta · Ambiguo: el sintagma 'whose design' sí funciona como sujeto de la relativa, por lo que un alumno podría justificar 'Verdadero'.

## Conclusión

(La completa el lead.)
