# EQC1.0-C · Todos los tipos de pregunta, respondidos por el alumno

Staging local :3400, 26/12. Spec: `e2e/eqc1-tipos-del-alumno.spec.ts` (sin commitear). Sin IA real.

13 preguntas: los 12 tipos (la respuesta corta dos veces: una se corrige sin IA, la otra la necesitaría). La API aceptó los 12 en una tarea.

- Alumna con cuenta, 390x844, con el dedo, todo bien.
- Invitado, 1280x800, solo teclado, todo mal (emparejamiento, varias correctas y huecos, a medias).
- Cada estado se midió y capturó a los dos anchos. Capturas: `NN-tipo-390.jpg` y `NN-tipo-1280.jpg` (antes | bien | mal), `resultados-*.jpg` (bien | mal), `mi-progreso-*.jpg` (solo la alumna). Son de la segunda corrida; los arreglos pueden haber entrado al server a mitad de ella.

## Hallazgos (P0: 0 · P1: 1 · P2: 4 · P3: 3)

Ninguno es «de A». El lead avisó que P1, contraste, lista cortada, «561/2», «Ocultar» y el número suelto ya están arreglados o en curso (EQC1.3 y EQC1.8); no los volví a verificar.

### P1 · Lo sin calificar cuenta como error y queda en «Errores que se repiten»
- Ensayo y corta sin calificar. 390, alumna con todo lo calificable bien.
- Pasa: Mi progreso dice «Errores que se repiten (1)»; queda en `student_misconceptions` como «Error en la práctica». Repetido en dos corridas.
- Esperado: nada.
- Causa (confirmado): `components/quiz-overlay.tsx:56` usa `!a.isCorrect`; `:89` suma el punto débil; `app/(app)/history/historial-cliente.tsx:182` lo pasa a la base.
- El nombre del tema que queda es el de la última respuesta del mismo id de tema (en la tarea de prueba todas comparten `t1`).
- Sospecha, sin ejecutar: en un diagnóstico (todo sin calificar en el navegador) entrarían todos los temas y se cortaría la racha local (`quiz-overlay.tsx:61-63`).

### P2 · «Correcta: …» con contraste insuficiente (axe serious)
- Emparejamiento y ordenamiento mal respondidos, 390 y 1280.
- `components/quiz-answer-inputs/matching-input.tsx:78`, `ordering-input.tsx:122` (`text-logrado` sobre `bg-flojo/10`). Confirmado.

### P2 · La pareja elegida se lee cortada en la lista
- Emparejamiento, 390: la opción necesita 312 px y entran 276.
- `components/quiz-answer-inputs/matching-input.tsx:60`. Confirmado.

### P2 · Calculada: 280,5 pesos se escribe «561/2 (280,5)»
- Mal respondida, 390 y 1280: junto al campo «561/2 (280,5)», en «Respuesta correcta» y en la lista de resultados «280,5».
- `components/quiz-answer-inputs/numeric-input.tsx:204` (`respuestaNumerica`, `lib/numeros.ts:133`). Confirmado.

### P2 · Teclado: al cerrar «Explicar con IA» el foco cae en `<body>`
- Probado en varias correctas, 1280. No lo cubre EQC1.3/EQC1.8 según el aviso.
- Sospecha de causa: `components/quiz-engine.tsx:1408`, el botón pasa a `disabled` mientras carga y el diálogo no tiene a quién devolver el foco.

### P3
- «Ocultar» de la pista de atajos mide 43x18. Opción múltiple y verdadero/falso, 1280. `components/quiz-atajos.tsx` (~125-137).
- Mi progreso: el número queda solo en un renglón antes del enunciado. `components/alumno/progreso/detalle-del-intento.tsx:93`.
- Corta sin calificar en una tarea: no muestra la respuesta esperada ni explicación. No filtrar la clave está bien; el comentario `components/quiz-engine.tsx:1217` dice lo contrario.

## Lo que anduvo
- «Verificar» deshabilitado sin respuesta y a medias (parejas y huecos); en ordenamiento arranca habilitado (el orden inicial es una respuesta).
- Un solo avance por «Siguiente»; foco en «Siguiente» después de verificar; foco en la pregunta al pasar; en resultados, en el título.
- Sin desbordes a 390 ni errores de consola o de hidratación. Sin «Revancha» en la tarea.
- Coma y punto decimal se leen bien.
- Nota y aciertos iguales en pantalla, Mi progreso y base. Alumna: 10 por ahora, 12/12, 1 sin calificar. Invitado: 0,0, 0/11, 2 sin calificar. `question_type`, `is_correct` por fila, como se esperaba.

## Lo que respondió mal el invitado y lo correcto mostrado

| Tipo | Respondió | Correcta |
| --- | --- | --- |
| multiple_choice | B | A |
| true_false | Verdadero | Falso |
| numeric | 2,5 | 7/2 (3,5) |
| short_answer | fotosíntesis, respiración, digestión | fotosíntesis |
| multiple_response | A, C | A, B, D |
| matching | Raíz→Sostiene, Tallo→Guarda el polen, Hoja bien | Raíz→Absorbe, Tallo→Sostiene, Hoja→Capta |
| ordering | Neolítico antes que Paleolítico | Paleolítico, Neolítico, Metales, Antigua |
| gapselect | precio, oferta, demanda | precio, cantidad, demanda |
| ddwtos | evapora, precipita, condensa | evapora, condensa, precipita |
| missing_word | relativismo | etnocentrismo |
| calculated | 250,75 | 280,5 |
| essay | «no sé» | En corrección |
| short_answer (sin IA) | melanina | Sin calificar |

## Tabla

| Tipo | Dedo | Teclado | Devolución | Resultados | Revancha | Mi progreso | axe |
| --- | --- | --- | --- | --- | --- | --- | --- |
| multiple_choice | ok | ok | ok | ok | no se ofrece | ok | ok |
| true_false | ok | ok | ok | ok | no se ofrece | ok | ok |
| numeric | ok | ok | ok | ok | no se ofrece | ok | ok |
| short_answer | ok | ok | ok | ok | no se ofrece | ok | ok |
| multiple_response | ok | ok (foco al cerrar explicación: P2) | ok | ok | no se ofrece | ok | ok |
| matching | ok, lista cortada (P2) | ok | ok | ok | no se ofrece | ok | serious (P2) |
| ordering | ok | ok | ok | ok | no se ofrece | ok | serious (P2) |
| gapselect | ok | ok | ok | ok | no se ofrece | ok | ok |
| ddwtos | ok | ok | ok | ok | no se ofrece | ok | ok |
| missing_word | ok | ok | ok | ok | no se ofrece | ok | ok |
| calculated | ok | ok | «561/2» (P2) | ok | no se ofrece | ok | ok |
| essay | ok | ok | En corrección | aparte, ok | no se ofrece | ok, pero suma «error» (P1) | ok |

## Estado del spec
Los dos casos en rojo. No corrió con la última versión.

| Caso | Última corrida | Por qué |
| --- | --- | --- |
| alumna, 390, dedo | rojo | app: errores que se repiten (P1) y lista cortada (P2) |
| invitado, 1280, teclado | rojo | error del spec al abrir la explicación desde resultados (dos textos iguales). Corregido, sin volver a correr. Además tenía anotados contraste, «Ocultar», «561/2» y el foco |

- La aserción de la pestaña «Errores que se repiten» sin número se agregó después de la última corrida.
- El control de «lista cortada» mide el `<select>`: si el arreglo deja el `<select>` y repite el texto completo debajo, va a seguir marcando y hay que ajustarlo.
- No corrí `tsc` (poca memoria).
- Se corren con `E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc1-tipos-del-alumno.spec.ts`; `EQC_CAPTURAS` cambia la carpeta de capturas. Cada caso arma y borra sus datos; duran unos 3-6 min (no llegué a partirlos en casos de 1 min).

## Lo que no probé
- Explicación desde resultados: abrió la de la primera incorrecta; no se revisaron las demás, lo que se le manda a la IA por tipo, ni el foco al cerrarla.
- Explicación desde Mi progreso, y «Explicar con IA» en tipos distintos de varias correctas.
- «Practicar otra vez con preguntas nuevas» y la revancha en práctica libre con otros tipos.
- El invitado en Mi progreso se verificó en la primera corrida (base y detalle); sin captura final.
- El selector nativo del teléfono y el teclado en pantalla (las listas se eligieron con `selectOption`); teléfono real, Safari, modo oscuro, lector de pantalla.
- La alumna solo con teclado y el invitado solo con el dedo.
- Corta corregida por IA de verdad, ensayo corregido por la docente, tarea con intentos por delante (clave oculta).

## Datos en staging (todos borrados)
Consulta final por prefijo `eqc-c`: 0 usuarios, materias, cuestionarios, intentos y errores.

| Corrida | Usuarios | Materia / cuestionario / grupo / tarea |
| --- | --- | --- |
| 1 | `eqc-c-docente-my4p411o`, `eqc-c-alumna-my4p411o` | 4431 / 1953 / 1303 / 1551 |
| 1 | `eqc-c-docente-my4p9a1t` y su invitado | no anotados |
| 2 | `eqc-c-docente-my4pm6mz`, `eqc-c-alumna-my4pm6mz` | 4436 / 1958 / 1306 / 1558 |
| 2 | `eqc-c-docente-my4pqtnv`, `guest_ac15067b5af10ba1c53bba0ada054dd8` | 4441 / 1960 / 1308 / 1560 |

## Segunda pasada (26/12, con EQC1.3 y EQC1.8 integrados en :3400)

El spec quedó en 6 casos (alumna e invitado, por tres grupos de tipos).

| Grupo | Alumna, 390, todo bien | Invitado, 1280, todo mal |
|---|---|---|
| 1-5 opciones y escritas | verde | se cortó en la explicación de resultados (error del spec, corregido después; sin volver a correr) |
| 6-9 emparejar, ordenar, huecos | verde | ídem |
| 10-13 palabra, calculada, ensayo, sin IA | roja solo por la insignia «Entregada» | última corrida: roja solo por el foco en `<body>` al cerrar las explicaciones 1 y 2 de resultados |

- Verificado arreglado: lo sin calificar no entra en «Errores que se repiten»; la opción larga elegida se lee entera a 390; sin avisos de contraste, «Ocultar» ni «561/2» en lo que llegó a correr.
- De la app, según el lead ya corregido en lo que está integrando (sin verificar acá): el foco al cerrar la explicación y la insignia «Entregada». El spec los vuelve a exigir a los dos.
- El color-contrast de la ventana de explicación era de medir a mitad de la transición: con la espera no volvió a salir.
- Sin correr: los 6 casos con lo último, y com9f-reportar-desde-el-cuestionario, reportar-sin-tapar, docente-e-invitado y ls39-invitado.
