# Guion de la demo institucional (10 minutos)

Para Mauro, lunes 21/12. Público: la rectora y la secretaria de un instituto terciario. En este archivo no va el nombre del instituto: en la pantalla sale el que cargues en `/admin/instituciones`.

> Versión del 20/12 a la noche, cerrada con el recorrido oficial con IA real (BV7, staging): 3/3, sin pedidos de cuenta ni de pago, sin errores de consola, USD 0,03. En producción el modelo puede ser otro y los tiempos cambiar un poco: por eso el paso 3 de «Antes de la reunión».

## Antes de la reunión (15 minutos antes)

1. Abrí `/i/<slug>` en **tu celular** (sin sesión: ventana de incógnito) y en **la compu del proyector**, también en incógnito. **Nunca con tu sesión de Google:** con una cuenta, la materia sigue las reglas de «Me preparo solo» (lo gratis y el pase); sin cuenta, el portal es libre.
2. En la compu, otra pestaña con tu sesión normal en `/teacher/institucion/seguimiento?i=<slug>` (la vista docente de ejemplo). Zoom del navegador al 100 % a 1366×768.
3. Practicá una vez una materia corta en el celular: así la IA ya «despertó» y la primera generación de la reunión no tarda de más.
4. Tené a mano el link para mandárselo por WhatsApp a las dos si quieren probar en su celular.

## La demo, paso a paso

| Min. | Qué mostrás | Qué decís (idea, no texto fijo) |
|---|---|---|
| 0–1 | **La portada** (`/i/<slug>`) en el proyector: nombre, descripción, carreras → años → materias | «Esto es lo que ve un alumno del instituto: todas las materias, con los programas de ustedes. No necesita cuenta.» |
| 1–2 | Le pasás el celular a la **rectora** (o que abra el link en el suyo). Elige su carrera, un año y una materia de Matemática | «Toque la materia que quiera.» Te pide «¿Cómo te llamás?»: pone su nombre y entra. |
| 2–4 | En la materia: **«Practicá lo que quieras»** — todo el programa, una unidad o un tema; cuestionario (ya viene en 5 preguntas) → «Empezar» | «Las preguntas salen del programa de la materia, de los temas que elija.» **La primera pregunta tarda unos 20 s** (medido el domingo: 19 s; el sábado, 22 s): mientras, contá que las arma la IA con el programa de ellos, no de un banco genérico. |
| 4–5 | Responde (opción → «Verificar» → «Siguiente»). **Resultado**: cuántas bien y, con «Ver», cuáles; abajo «Volver a la materia», «Elegir otra materia» y «Volver a hacer este cuestionario» | «Le explica cada error y le dice qué reforzar, por tema.» Si le fue mal, la pantalla dice «Vamos de a poco», no la reta. |
| 5–6 | «Volver a la materia»: el **progreso** por unidad y tema. Arriba, «Volver a <instituto>» para elegir otra materia (no vuelve a pedir el nombre) | «Cada alumno ve su avance materia por materia.» Después de la primera práctica aparece «Guardá tu progreso con Google»: es opcional y se cierra. |
| 6–7 | La **secretaria**, en la compu: otra materia (Ciencias Sociales y su Didáctica), «Una unidad» → **Trabajo práctico** → «Empezar» | «También arma trabajos prácticos: un caso de clase para describir, interpretar y proponer. Lo corrige con una rúbrica: logrado, en proceso, inicial.» Las consignas tardan **unos 10 a 18 s** (domingo: 9,5 s; sábado: 18 s) y la corrección **unos 7 s** (domingo: 6,6 s): para la demo alcanza con escribir dos renglones en una consigna y entregar. |
| 7–9 | Cambiás a la pestaña de la **vista docente de ejemplo** (cartel grande «Ejemplo» arriba) | «Esto es lo que va a ver cada docente: por materia y curso, quién practicó, cuánto, y en qué temas está bien o flojo. Hoy son datos inventados; con el piloto, son los de sus alumnos.» Materia → curso (la tabla ya viene ordenada: primero quienes más necesitan ayuda) → tocá un alumno para ver su ficha; Escape la cierra. |
| 9–10 | **Qué sigue** | «Proponemos un piloto gratis hasta las mesas de marzo: el link a los alumnos, ustedes ven cómo lo usan, y después hablamos.» |

## Si pasa X, hacé Y

| Si… | Hacé… |
|---|---|
| La portada no carga | Probá el otro dispositivo; si ninguno, mostrá las capturas de `docs/capturas/bv7/` (portada, materia, resultado, vista docente). |
| Dice «Esta página no existe» | El portal está apagado: en `/admin/instituciones` prendé el portal del instituto, o revisá que la variable `MAESTRIA_PORTAL_INSTITUCION=1` esté en Vercel (si la agregaste después del deploy, hace falta un Redeploy). |
| Falta una materia | No está publicada o no está asignada: en `/admin/programas` publicala y en `/admin/instituciones` asignala. Se ve al recargar. |
| La IA tarda más de 40 s | Decí «está armando las preguntas del programa» y mostrá mientras la vista docente; volvé después. Si falla, «Reintentar». |
| La IA falla dos veces | Seguí con la vista docente y las capturas; anotá la hora para revisarlo en Sentry. |
| Se cae el wifi | Compartí internet desde tu celular. Si no hay, capturas. |
| Te pide pagar o crear cuenta | Estás con tu sesión de Google: abrí el link en una ventana de incógnito. |
| Quieren otra persona en la misma compu | En la portada, «No soy {nombre}». |

## Lo que no hay que prometer

- La vista docente con datos reales todavía no existe (es la segunda etapa).
- No hay precios del piloto: es gratis hasta marzo; lo demás lo decidís vos después.
