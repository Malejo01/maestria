# Medición final de claves sobre un set nuevo (tanda BN2)

Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging. Gasto estimado: US$0,7019 (tope US$1,1000). Juez con esfuerzo medio. Plazo del verificador: 4,0 s la llamada a ciegas y 4,0 s la coherencia (6,0 s en Lengua, Historia, Biología y Física, donde también revisa el contenido).

«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.

| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sonnet | 5 | 50 | 0 (0,0 %) | 3 (6,0 %) | 5 | 2 | 0 | 6,8 s / 7,9 s | 15,9 s / 28,5 s | US$0,0702 |

## Por materia y por tipo de error

«Con algún error» = cualquiera de los seis tipos en true (una pregunta puede sumar en varios). Meta: menos de 2 %.

### Sonnet

| Materia | Juzgadas | Con algún error | Clave mal | Más de una correcta | Explicación contradice | Contenido falso | Fuera del temario | Nivel inadecuado |
|---|---|---|---|---|---|---|---|---|
| Matemática | 10 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Lengua | 10 | 1 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Historia | 10 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Química | 10 | 1 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Ciencias Naturales | 10 | 1 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (10,0 %) | 0 (0,0 %) | 0 (0,0 %) |
| Total | 50 | 3 (6,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 3 (6,0 %) | 0 (0,0 %) | 0 (0,0 %) |

## Consignas en tuteo (BF5)

Heurística determinista: imperativo tuteado frecuente (observa, elige, indica, calcula, lee, completa, responde, selecciona) sin tilde final, sobre el enunciado de cada pregunta que llegó. No hay preguntas en inglés en este set.

- Sonnet: 5 de 50 consignas en tuteo (10,0 %). Meta: 0 %.
  - alu-c: «Lucía observa que el Sol sale por el este cada mañana. ¿Qué movimiento de la Tierra explica mejor este hecho?»
  - alu-c: «Si la Tierra tardara más tiempo en dar una vuelta completa sobre su eje, los días durarían más horas.»
  - alu-c: «Mariana observa que, al atardecer, el Sol parece hundirse detrás de los cerros. ¿Qué movimiento de la Tierra explica mejor esta observación?»
  - alu-c: «Un grupo de amigos observa la Luna durante varias noches seguidas y ve que su forma cambia. ¿Qué explica mejor estos cambios de forma?»
  - alu-c: «Un grupo de alumnos observa que, en el hemisferio sur, las estaciones del año llegan en momentos opuestos a los del hemisferio norte. ¿Qué e»

## Pedido de práctica del alumno

El pedido de práctica del alumno (`alumno: true`) se corre con `verificador.soloVerificadas` (como BE1 para quien no es DOCENTE): sin preguntas «sin verificar» (la columna debe dar 0 en ese pedido).


## Preguntas con error que llegaron igual

- Sonnet · len-s: «Leé el siguiente fragmento: "Las bibliotecas escolares deberían extender su horario por la tarde. Muchos estudiantes no tienen acceso a libr» — Contenido falso · La opción correcta afirma que el autor 'luego refuta' el contraargumento, pero el fragmento termina sin refutación alguna.
- Sonnet · qui-i: «Dentro de un mismo grupo de la tabla periódica, el radio atómico aumenta al descender en el período, debido a la incorporación de nuevas cap» — Contenido falso · El enunciado confunde términos: se desciende en un grupo, no 'en el período'; la explicación tiene que corregir esa imprecisión.
- Sonnet · alu-c: «Si la Tierra dejara de girar sobre su eje, el día y la noche seguirían alternándose igual que ahora.» — Contenido falso · La explicación es inexacta: sin rotación, pero con traslación, habría igual un ciclo día/noche de un año, no una cara siempre iluminada.
