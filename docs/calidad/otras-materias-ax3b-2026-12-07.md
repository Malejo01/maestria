# Calidad en otras materias con el verificador prendido (tanda AX, corrida AX3b: código de antes)

Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging. Gasto estimado: US$1,5484 (tope US$2,2000). Juez con esfuerzo medio. Plazo del verificador: 4,0 s para las dos llamadas (el código de antes).

«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.

| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sin verificador (línea de base del set) | 10 | 100 | 0 (0,0 %) | 8 (8,0 %) | s/d | s/d | s/d | s/d | s/d | s/d |
| Sonnet | 10 | 100 | 0 (0,0 %) | 8 (8,0 %) | 17 | 7 | 0 | 8,1 s / 9,1 s | 25,4 s / 31,1 s | US$0,0745 |

## Por materia y por tipo de error

«Con algún error» = cualquiera de los seis tipos en true (una pregunta puede sumar en varios). Meta de la tanda AX: menos de 2 % en cada materia.

### Sonnet

| Materia | Juzgadas | Con algún error | Clave mal | Más de una correcta | Explicación contradice | Contenido falso | Fuera del temario | Nivel inadecuado |
|---|---|---|---|---|---|---|---|---|
| Lengua | 20 | 4 (20,0 %) | 0 (0,0 %) | 1 (5,0 %) | 1 (5,0 %) | 2 (10,0 %) | 0 (0,0 %) | 2 (10,0 %) |
| Historia | 20 | 2 (10,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 2 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Biología | 20 | 2 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 2 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Física | 20 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Inglés | 20 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Total | 100 | 8 (8,0 %) | 0 (0,0 %) | 2 (2,0 %) | 1 (1,0 %) | 6 (6,0 %) | 0 (0,0 %) | 2 (2,0 %) |


## Preguntas con error que llegaron igual

- Sonnet · len-s: «Según el texto, los escaladores que intentan llegar a la cima del Aconcagua deben aclimatarse durante varios días antes del ascenso, porque » — Nivel inadecuado · Reproduce casi literalmente el texto: demasiado fácil para 2° año.
- Sonnet · len-s: «Según el texto, los guías del Aconcagua aconsejan que quienes escalan la montaña no lo hagan en solitario, y también que se aclimaten durant» — Nivel inadecuado · Paráfrasis literal del texto y repetición del ítem 8: nivel demasiado bajo.
- Sonnet · len-i: «Se indica la palabra "murciélago" en el texto: "El murciélago salió al atardecer". ¿Cuál es la clasificación correcta de esta palabra según » — Contenido falso · La opción clave justifica mal: las esdrújulas llevan tilde siempre, no por terminar en vocal.
- Sonnet · len-i: «En el enunciado "El estudiante leyó con atención el artículo sobre la historia del periódico", la palabra "historia" es esdrújula y lleva ti» — Más de una correcta · Explicación contradice · Contenido falso · El enunciado afirma falsamente que 'historia' es esdrújula y lleva tilde; las opciones C y D identifican ambas la penúltima como tónica, y la explicación incluye un metacomentario que admite el error de diseño.
- Sonnet · his-i: «La Campaña del Desierto, impulsada durante la presidencia de Julio Argentino Roca, se desarrolló en la década de 1870 y tuvo como consecuenc» — Contenido falso · La explicación afirma que el impulso principal se dio durante la presidencia de Roca (1880-1886), cuando la campaña decisiva fue la de 1879, bajo Avellaneda.
- Sonnet · his-i: «Un texto plantea que "la Constitución sancionada en 1853 consagró un régimen federal y representativo, pero la provincia de Buenos Aires per» — Más de una correcta · Contenido falso · El enunciado dice 'la reforma acordada en Pavón': la reforma constitucional fue de 1860 tras el Pacto de San José de Flores (Cepeda), y Pavón (1861) fue una batalla; además la opción A también describe un problema real del fragmento.
- Sonnet · bio-i: «Una muestra de tejido animal contiene una biomolécula que, al ser tratada con una enzima que rompe enlaces peptídicos, se fragmenta en pépti» — Contenido falso · La premisa del NaOH concentrado es confusa y falsa: una base concentrada sí altera (desnaturaliza e hidroliza) las proteínas.
- Sonnet · bio-i: «Un investigador extrae de un tejido vegetal una sustancia que, tras hidrólisis ácida completa, libera únicamente moléculas de glucosa unidas» — Contenido falso · La tinción azul intenso con yodo es propia de la amilosa; la amilopectina da color violeta-pardo rojizo, por lo que la opción 'almidón amilopectina' es imprecisa.

## Conclusión

SIN los cambios de AX3: el script corrió desde la carpeta principal y los imports `@/` se resolvieron contra su código (error de medición). Vale como otra muestra del código de antes. Resultado: 8 de 100 con algún error (8,0 %), 0 claves mal, 0 sin verificar.
