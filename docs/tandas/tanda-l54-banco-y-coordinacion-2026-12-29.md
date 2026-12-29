# Tanda L54 · El banco servido de verdad y la coordinación · 29/12

Sale del recorrido de ux-ui por staging, sin `route.fulfill`. Lo probaron un invitado (Análisis con 5 y 10 preguntas, Sociales con 5) y cinco alumnos de un curso. Todo salió del banco y `ai_usage_log` no sumó filas. Después siguió la coordinación de punta a punta: crear el curso con link, sumar alumnos, ver los totales y cerrarlo. Los datos `eqa-ux54-` ya se borraron. No hubo ningún P1. Las capturas están en `ux54/`.

| # | Qué pasa | P | Qué se hace | Dueño |
|---|---|---|---|---|
| C662 | Cuando el curso se cierra, el alumno que entra por el link lee «Este link no sirve… Pedile a tu docente un link nuevo», y su materia no dice que el curso se cerró | P2 | En el link y en la materia: «Este curso se cerró. Tu docente ya no ve tu avance. Tus resultados siguen siendo tuyos.» | prog-l40a |
| C663 | Al cerrar el curso, la coordinación pierde sus totales y el diálogo no lo dice | P2 | Sumar al detalle del diálogo: «La coordinación deja de contar este curso en sus totales.» Si conviene conservarlos, lo decide Mauro | prog-l40d |
| C664 | La coordinación no puede saber que hay cursos con link: ve «Todavía no hay grupos», y «Temas que más cuestan» no los cuenta y habla de «grupos» | P2 | «Cursos con link abiertos: N», arriba de los totales. En temas: «No incluye los cursos con link.» | prog-l40c |
| C665 | «Esta pantalla es solo de lectura», pero tiene «Generar link» y «Quitar» | P3 | «Los grupos y los totales son solo de lectura.» | prog-l40c |
| C666 | En «Crear curso», el error del nombre sigue a la vista después de escribirlo | P3 | Se limpia al escribir | prog-l40d |

**Para Mauro:**
- **C660 (gasto):** al alumno de un curso, en Sociales, le viene marcada «Respuesta corta». Corregirla y «Pedir una pista» llaman a la IA. Al invitado le salen solo opción múltiple y V/F. ¿La práctica sin pase va sin cortas por defecto?
- **C661 (antes de una demo):** en staging, de las 9 materias publicadas, solo 2 cubren 5, 10 y 20 preguntas desde el banco. En las demás, «Empezar» llama a la IA sin avisar. Producción se mira aparte, con agregados de solo lectura.
- **C663:** ¿los totales de un curso cerrado se conservan?

## C667 · pendiente, ítem aparte después de este commit (anterior a L54)

**Escenario.** La invitada A practica en el portal. La docente la une a la invitada B, que tiene la misma materia: la de A queda archivada. Los resultados de A cambian de dueña, pero siguen en la materia archivada. B no los ve en su materia, y si después entra con su cuenta tampoco pasan a la materia de la cuenta. Visto por lectura; no está probado contra la base.

**Dónde.**
- `lib/links-personales-server.ts:365`: la unión solo cambia `user_id` en `autodidacta_resultados`, no `program_id`.
- `lib/destinatario-server.ts:80-84`: el traspaso muda los resultados solo desde materias activas de la invitada (`g.status = 'active'`).

**Arreglo propuesto.**
1. En la unión, antes de archivar: pasar los resultados de la materia repetida de A a la activa de B (mismo programa), anotando `movido_de` (con la válvula de la 079).
2. En el traspaso, para las uniones ya hechas: sacar `g.status = 'active'` de ese paso y usar para `e` la misma regla que ya tienen los usos y el mapa de borradores (la activa de la cuenta o, si no tiene ese programa, la activa de la invitada). Antes, confirmar que una invitada no puede archivar una materia a propósito: si puede, esos resultados volverían a aparecer.
3. Tests de las dos consultas, y sumar al tercer caso de `e2e/l54.spec.ts` una práctica de A que se vea en la materia de la cuenta.
