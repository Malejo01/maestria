# Verificación en pantalla de EQC8.2 y EQC9 (26/12)

Staging, :3400, datos ficticios `eqc-v9-` borrados por id al final (0 usuarios, grupos, programas e intentos). Sin IA ni mails. No se abrió WhatsApp.

## Resultado por punto

| Punto | Resultado |
|---|---|
| 1. «Para hoy», «Ver quién», planilla, impresión | Funciona: «2 no entregaron», y quien entró después se marca y no cuenta. Hallazgos B, C y D |
| 2. «Copiar tu link» | Funciona a 360, 390 y 1280, claro y oscuro, con teclado (Enter, flecha, Escape; el foco vuelve al botón). Con un grupo copia directo. Se copió el link del grupo elegido. Hallazgos F y G |
| 3. «Recordarle» | Nombra las dos materias pendientes (una tarea de cada una). Hallazgo E |
| 4. Ficha con dos materias | «Armarle una tarea nueva» llega a la materia floja con su tema marcado; si en el diálogo se cambia de materia, llega a esa y sin temas de la otra. Hallazgos A y H |
| 5. Docente de curso | Pantallas de curso bien, salvo el diálogo «Mandarle una tarea» (hallazgo B) |

## Hallazgos (lo visto en pantalla)

### A · P2 alta · El diálogo «Mandarle una tarea» se corta con nombres largos
390 y 1280. `p4-mandar-par-390.png`, `p4-cambiado-par-1280.png`. Título, botones de materia y «Mandarle la tarea a…» quedan cortados a la derecha (a 1280, 814 px de contenido en 518). Se llega solo arrastrando de costado. Con «Matemática · Martes y jueves» no se corta.
Causa (deducida del código): `components/ui/button.tsx:9` trae `whitespace-nowrap`, y el `fieldset` de `components/docente/mandar-a-un-alumno.tsx:321` no tiene `min-w-0`.
Propuesta: `min-w-0` en los dos `fieldset`; en los botones de materia y en el principal, `h-auto min-h-11 max-w-full whitespace-normal break-words py-2 text-left`. Esfuerzo chico.

### B · P2 · A la docente de curso el diálogo le habla de «grupo»
390. `p5-mandar-cur-390.png`. «En qué grupo», «el resto del grupo no la ve», «está mandada a todo el grupo», en una cuenta que dice «Cursos», «+ Curso» y «Quitar de mis cursos».
Causa: `lib/textos.ts:7458`, `:7459`, `:7466` no pasan por `vocabularioDe` (lectura del código).
Propuesta: con modalidad curso, «En qué curso», «La recibe esta persona; el resto del curso no la ve si no se la mandaste.» y «Ya la tiene: está mandada a todo el curso». Esfuerzo chico.

### C · P3 · Al resumen de la planilla le falta un punto
`p1-quien-hizo-par-390.png`, `p1-quien-hizo-cur-1280.png`. «Quién falta (2): 2 no la abrieron 1 entró después del vencimiento.»
Causa: `lib/textos.ts:2618` devuelve la frase sin punto y `planilla-de-tarea.tsx:316` le pega la siguiente.
Propuesta: agregar el punto al final de `faltanResumen` (revisar sus tests). Texto: «Quién falta (2): 2 no la abrieron. 1 entró después del vencimiento.»

### D · P3 · Quien entró tarde sigue sumando en los filtros, y el impreso no lo explica
Arriba dice «Quién falta (2)» y los filtros «No la hicieron (3)» y «Sin empezar (3)». La fila sí dice «Entró después del vencimiento», así que se entiende al leerla. En el impreso (`p1-impresion-par.png`) figura «2 de 4» con «5 alumnos» y ninguna aclaración; el impreso tampoco dice quién falta en cada tarea.
Causa: `planilla-de-tarea.tsx:298` usa `cuantas` y el resumen usa `porEstado`; `lib/informe-para-imprimir.ts:70`.
Propuesta: en el impreso, «2 de 4 · 1 entró después del vencimiento». Los filtros pueden quedar así, porque filtran filas.

### E · P3 · El mensaje de dos materias se lee trabado
«Hola eqc-v9-, te recuerdo las tareas de eqc-v9- Repaso de movimiento para el miércoles 30/12 y de eqc-v9- Repaso de proporciones para el miércoles 30/12:» y el link. Sin comillas, el título se confunde con la frase («las tareas de Repaso de movimiento»), y la fecha se repite.
Propuesta (`lib/textos.ts:1410-1411`): «te recuerdo las tareas «Repaso de movimiento» y «Repaso de proporciones», las dos para el miércoles 30/12:»; con fechas distintas, «…«A» (para el jueves 31/12) y «B» (para el sábado 2/1):».
Deducido, sin probar: el mensaje trae un solo link, el del grupo de la primera tarea. Para un alumno con cuenta debería alcanzar; no se probó qué ve alguien sin cuenta.

### F · P3 · Con un solo grupo, el botón salta de lugar al copiar
390. `p2-copiado-uno-390.png`. Pasa de 301 px en su propia línea a «Copiado» (107 px) al lado de «Calendario de exámenes», 56 px más arriba.
Propuesta: ancho fijo del contenedor (`max-sm:basis-full`) en `copiar-tu-link.tsx:58`.
Deducido: «Copiado» no vuelve solo al texto original (no hay temporizador).

### G · P3 · El botón dice «materia» y el menú pregunta «grupo»
«Copiar link de la materia (para todos)» abre «¿De qué grupo es el link?» (`lib/textos.ts:1881`). Propuesta: «¿De cuál es el link?».

### H · P3 · Cambiar de materia en el diálogo cambia el destino de «Armarle una tarea nueva»
Al cerrar el diálogo, el botón de la ficha apunta a la materia elegida ahí y no lo dice. La pantalla de armar sí muestra la materia. Se anota; no propongo cambio.

## Lo que anduvo bien
- La cuenta coincide entre «Para hoy», la tarjeta, el resumen y el impreso: 2 faltan, 2 de 4.
- «Ver quién» cae en la tarea con «Quién falta» ya abierto y los dos nombres.
- El menú del link nombra «Materia · Grupo», entra a 360 y se lee en oscuro.

## No probado
Lector de pantalla, «Recordarle» con alumno sin cuenta o con docentes distintas, invitados sin entrar en la tarea vencida, la impresión en papel (solo la emulación), y el diálogo a 390 en oscuro.
