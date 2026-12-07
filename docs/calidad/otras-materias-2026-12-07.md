# Calidad en otras materias con el verificador prendido (AX2)

Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging. Gasto estimado: US$1,4762 (tope US$3,0000). Juez con esfuerzo medio. Plazo del verificador: 4,0 s.

«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.

| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sin verificador (línea de base del set) | 10 | 100 | 0 (0,0 %) | 8 (8,0 %) | s/d | s/d | s/d | s/d | s/d | s/d |
| Sonnet | 10 | 99 | 1 (1,0 %) | 7 (7,1 %) | 12 | 4 | 0 | 6,8 s / 8,5 s | 22,6 s / 28,6 s | US$0,0687 |

## Por materia y por tipo de error

«Con algún error» = cualquiera de los seis tipos en true (una pregunta puede sumar en varios). Meta de AX3: menos de 2 % en cada materia.

### Sonnet

| Materia | Juzgadas | Con algún error | Clave mal | Más de una correcta | Explicación contradice | Contenido falso | Fuera del temario | Nivel inadecuado |
|---|---|---|---|---|---|---|---|---|
| Lengua | 19 | 3 (15,8 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 2 (10,5 %) | 0 (0,0 %) | 1 (5,3 %) |
| Historia | 20 | 3 (15,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 3 (15,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Biología | 20 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Física | 20 | 1 (5,0 %) | 1 (5,0 %) | 0 (0,0 %) | 1 (5,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Inglés | 20 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Total | 99 | 7 (7,1 %) | 1 (1,0 %) | 0 (0,0 %) | 1 (1,0 %) | 6 (6,1 %) | 0 (0,0 %) | 1 (1,0 %) |


## Preguntas con error que llegaron igual

- Sonnet · len-s: «Lea el fragmento: «Los guías recomiendan aclimatarse varios días antes del ascenso y no subir nunca solo.» Si una persona decide subir sin g» — Contenido falso · El enunciado equipara 'subir sin guía' con 'subir solo', cosa que el texto no dice (se puede subir acompañado y sin guía).
- Sonnet · len-i: «En la palabra "murciélago", el diptongo formado por las vocales i y e no se considera de tipo ascendente, por lo que la regla de acentuación» — Contenido falso · La explicación define mal el diptongo ('dos vocales cerradas o abiertas en una misma sílaba') y el enunciado es confuso respecto de 'ascendente'.
- Sonnet · len-i: «Según las reglas generales de acentuación del español, ¿cuál de las siguientes palabras requiere tilde para estar escrita correctamente?» — Nivel inadecuado · Ítem de tildación muy elemental (nivel primario) para el nivel Superior indicado.
- Sonnet · his-s: «La Convención Nacional, dominada por los jacobinos, fue la asamblea que proclamó la República en 1792, antes del período conocido como el Te» — Contenido falso · Inexactitud: en 1792, al proclamarse la República, la Convención estaba dominada por los girondinos; los jacobinos la controlaron recién desde junio de 1793.
- Sonnet · his-i: «Un texto plantea que: "Las provincias del litoral y del interior conservaron sus legislaturas y su autonomía para regular la aduana local, p» — Contenido falso · El enunciado afirma que las provincias conservaron autonomía para regular la aduana local, cuando la Constitución de 1853 nacionalizó las aduanas (art. 9).
- Sonnet · his-i: «Un gobierno nacional de la década de 1870 impulsa una campaña militar contra los pueblos indígenas de la pampa y la Patagonia, con el objeti» — Contenido falso · La explicación ubica la campaña de 1879 'en el marco de la presidencia de Julio A. Roca', cuando se realizó durante la presidencia de Avellaneda, siendo Roca ministro de Guerra.
- Sonnet · fis-s: «Un móvil que se desplaza con velocidad positiva y aceleración negativa de módulo constante siempre está disminuyendo su rapidez hasta que, e» — Clave mal · Explicación contradice · Contenido falso · La afirmación es verdadera; la clave 'Falso' y la explicación ('la aceleración negativa solo frena si la velocidad es negativa') son erróneas y hasta se contradicen a sí mismas.

## Conclusión

(La completa el lead.)
