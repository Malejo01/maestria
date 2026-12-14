# BI5: recorrido de Agus (390 px) y de Laura (1280 px) con IA real

Fecha: 9/12/2026. Lo hizo el agente ux-ui contra el servidor de staging (`scripts/qa/dev-staging-claude.sh`), con Haiku 5.5 para todo y Sonnet como verificador. Los programas son los ficticios de `qa-fixtures/programas-terciario/` (BI0). Las personas son usuarios anonimizados de staging: Agus es `stg-user-0005`, alumna adulta de profesorado, y Laura es `stg-user-0006`.

**Resultado:** Agus llega al diagnóstico, a la práctica, al trabajo práctico y a «Practicar este tema». Aparecieron **dos bloqueantes**: el PDF del programa no se leía, y sin el precio del pase un código del 100 % no regalaba nada. Los dos se arreglan en BI7a y BI7b. **Gasto de IA real: USD 0,84** (el tope de BI5 era 1,50).

Las capturas están en [`docs/capturas/bi5/`](../capturas/bi5/): `NN*.png` son de Agus y `laura-*.png` de Laura. Los videos (`.webm`, unos 44 MB) quedaron solo en la máquina local: no se suben al repo.

## Datos que se crearon en staging

- **Código `BI5-PRUEBA`:** 100 %, pase de alumno, forma pase, 5 usos, vence el 31/3/2027. Se usó 1. No había usuario admin en `/sign-in/dev`, porque los mails están anonimizados, así que se creó con un script de un solo uso con `--env=staging`. El script verifica `deployment_env = 'staging'` antes de escribir.
- **Materias:** la 470 (Agus, Didáctica de la Matemática, examen el 17/2/2027) y la 472 (Laura, Psicología Educacional, examen el 2/3/2027).
- **Canje:** fila 21 de `pagos`, con el pase de la materia 470 vigente hasta el 24/2/2027. El botón «Activar mi pase» no se pudo apretar en el navegador por el bloqueante 2: el canje se probó llamando a la misma función del servidor con el precio cargado solo en ese proceso.

## Pasos de Agus (390 × 844)

| # | Paso | Clics | Tiempo | Qué trabó |
|---|---|---|---|---|
| 1 | Link con código → Google → rol → bienvenida → mayor de 18 | 8 | unos 12 s solo de bienvenida | La bienvenida habla de «tu profe» y del «código del grupo». Google se elige dos veces. «Soy docente» aparece como botón principal |
| 2 | Subir el programa y crear la materia | 3 | DOCX: 5,9 s de lectura y 5 s de creación | **El PDF falla con 422.** El nombre propuesto sale del archivo («didactica de la matematica»). No se ven los temas que leyó |
| 3 | Pase con el código | 1 | — | Sin precio cargado, «te cubre el 100 %» lleva a «Ese plan todavía no tiene precio» |
| 4 | Diagnóstico de 20 preguntas | 43 | **34 s hasta la primera pregunta** | Solo dice «Armando las preguntas…». El resultado tiene cuatro botones. Aparece la barra de símbolos en preguntas de texto. Los 4 temas finales no se evalúan |
| 5 | Practicar la Unidad 2 (5 preguntas) | 13 | 13 s | «Practicá lo que quieras» está al final de una página de unos 8.000 px |
| 6 | Trabajo práctico de la Unidad 1 | 4 más escribir | 15 s para las consignas y 11,5 s para la corrección | «Qué cambió» queda lejos del encabezado |
| 7 | «Practicar este tema» | 11 | 19 s | «Pasó de Flojo a Regular» se entiende. La lista para reforzar queda desactualizada |
| 8 | Simulacro corto (10 preguntas) | 2 | 32 s hasta «Empezar» | Lo cortó la automatización en la pregunta 7: no es un bug de la app |
| 9 | Otro día (reloj del navegador +1) | 0 | — | El servidor sigue en la fecha real: queda para probar con el servidor en otra fecha |

## Lectura de los programas

| Programa | Formato | Esperado | Leyó |
|---|---|---|---|
| Didáctica de la Matemática | DOCX | 4 unidades, 24 temas | 4 y 24; los nombres coinciden uno por uno |
| Didáctica de la Matemática | PDF | 4 y 24 | **0 (error 422)** → BI7a |
| Psicología Educacional | DOCX | 3 unidades, 14 temas | 3 y 14, en 3,9 s |

## Gasto de IA real

| Concepto | Llamadas | USD |
|---|---|---|
| Verificador Sonnet | 260 | 0,682 |
| Generación Haiku | 14 | 0,150 |
| Corrección y calificación Haiku | 9 | 0,003 |
| Lectura de programas | 6 (3 con error) | 0,002 |
| **Total** | **289** | **0,837** |

Un diagnóstico de 20 preguntas cuesta unos USD 0,11, y el 80 % de eso es el verificador. Una práctica de 5 cuesta unos USD 0,04. Un trabajo práctico, menos de USD 0,03. La mitad de las generaciones fueron reintentos de la automatización: un recorrido limpio costaría unos USD 0,50.

## Hallazgos y qué se hizo con cada uno

| # | Hallazgo | Gravedad | Dónde se resuelve |
|---|---|---|---|
| 1 | El PDF del programa no se lee (`parse-program` usaba `pdf-parse` como v1), y cada fallo gastaba el tope de subidas | Bloqueante | BI7a |
| 2 | Sin `MAESTRIA_PRECIO_PASE_ALUMNO`, un código del 100 % no se puede canjear | Bloqueante | BI7b (y Mauro confirma la variable en producción) |
| 3 | El diagnóstico recorta a 20 temas sin avisar | Importante | BI7d avisa cuántos quedaron sin evaluar; el recorte se mantiene, porque ya estaba decidido |
| 3.1–3.2 | Bienvenida «de tu profe», Google dos veces, rol docente como botón principal | Importante | BI7c |
| 3.3 | Página de unos 8.000 px con un plan de 60 filas repetidas | Importante | BI7d |
| 3.4–3.5 | Nombre de la materia sacado del archivo; no se ven los temas leídos | Importante | BI7e |
| 3.6 | El código del link vive solo en `sessionStorage` | Importante | BI7c |
| 3.7 | Esperas de hasta 34 s sin decir cuánto tardan | Importante | BI7d |
| 3.8 | Cuatro botones en el resultado del diagnóstico | Importante | Queda para «Lo que sigue» |
| 3.9 | «Qué cambió» bajo el pliegue; la lista para reforzar contradice las barras | Importante | BI7d |
| 3.10 | Barra de símbolos matemáticos en preguntas de texto | Importante | Queda para «Lo que sigue» |
| — | Frase del pase duplicada | Menor | BI7b |
| — | «Unidad 1 · Unidad 1: …» | Menor | BI7d |
| — | Tope de 6 generaciones por hora: con un reintento, Agus queda bloqueada | Menor | Para Mauro: es un cupo y no se toca en el loop |
| — | El diagnóstico muestra nota (4,5/10) aunque el modo dice «No lleva nota» | Menor | Para Mauro |
| — | Muchas preguntas cortas de una palabra en un profesorado | Menor | Queda para medir |

## Lo que no se probó

- El clic real de «Activar mi pase»: se repite después de BI7b.
- El simulacro completo.
- El nivel «Logrado» del trabajo práctico.
- El modo oscuro.
- El recorrido con teclado.
- El día siguiente con el servidor en otra fecha.
