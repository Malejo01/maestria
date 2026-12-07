# Calidad en otras materias con el verificador prendido (tanda AX, corrida AX3: código de antes)

Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging. Gasto estimado: US$1,4174 (tope US$3,0000). Juez con esfuerzo medio. Plazo del verificador: 4,0 s para las dos llamadas (el código de antes).

«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.

| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sin verificador (línea de base del set) | 10 | 100 | 0 (0,0 %) | 8 (8,0 %) | s/d | s/d | s/d | s/d | s/d | s/d |
| Sonnet | 10 | 100 | 1 (1,0 %) | 5 (5,0 %) | 11 | 4 | 7 | 7,1 s / 8,9 s | 20,0 s / 29,3 s | US$0,0663 |

## Por materia y por tipo de error

«Con algún error» = cualquiera de los seis tipos en true (una pregunta puede sumar en varios). Meta de la tanda AX: menos de 2 % en cada materia.

### Sonnet

| Materia | Juzgadas | Con algún error | Clave mal | Más de una correcta | Explicación contradice | Contenido falso | Fuera del temario | Nivel inadecuado |
|---|---|---|---|---|---|---|---|---|
| Lengua | 20 | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Historia | 20 | 1 (5,0 %) | 1 (5,0 %) | 0 (0,0 %) | 1 (5,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Biología | 20 | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Física | 20 | 2 (10,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 1 (5,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Inglés | 20 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Total | 100 | 5 (5,0 %) | 1 (1,0 %) | 1 (1,0 %) | 1 (1,0 %) | 4 (4,0 %) | 0 (0,0 %) | 0 (0,0 %) |


## Preguntas con error que llegaron igual

- Sonnet · len-i: «En la palabra "murciélago", la tilde se explica por ser una palabra esdrújula, porque su sílaba tónica es la antepenúltima.» — Contenido falso · La explicación está redactada como un borrador con dudas en voz alta y silabea mal ('ciél' en vez de 'cié').
- Sonnet · his-i: «La afirmación "La Campaña del Desierto, impulsada durante la presidencia de Julio A. Roca, se orientó principalmente a someter a los pueblos» — Clave mal · Explicación contradice · Contenido falso · El enunciado atribuye la campaña a la presidencia de Roca (fue Avellaneda), y la propia explicación la fecha en 1878-1879, contradiciendo la clave 'Verdadero'.
- Sonnet · bio-i: «Un laboratorio analiza una muestra desconocida y observa que, tras una hidrólisis completa, se obtienen únicamente monosacáridos de glucosa » — Contenido falso · El enunciado afirma que el glucógeno es 'insoluble en agua', cuando en realidad forma dispersión coloidal/es relativamente soluble.
- Sonnet · fis-s: «Un bloque de 8 kg se apoya sobre una mesa horizontal. Se lo arrastra con una fuerza horizontal constante de 30 N y el bloque se desliza con » — Contenido falso · Situación físicamente inconsistente: con las mismas superficies μ es único (el primer caso daría 0,375); la explicación afirma erróneamente que el coeficiente puede ser distinto según la masa.
- Sonnet · fis-i · sin verificar: «En un sistema aislado donde sólo actúan fuerzas conservativas, la energía mecánica total se mantiene constante, pero la energía cinética de » — Más de una correcta · Al hablar de 'cada partícula' de un sistema, la afirmación admite lectura verdadera (una partícula puede mantener su Ec si otra compensa).

## Conclusión

SIN los cambios de AX3: el script corrió desde la carpeta principal y los imports `@/` se resolvieron contra su código (error de medición). Vale como otra muestra del código de antes. Resultado: 5 de 100 con algún error (5,0 %), 1 clave mal, 7 preguntas sin verificar (5 en `fis-i`; con el plazo de 4 s de siempre).
