# EQC1.0-B · Recorrido del invitado (26/12/2026, staging, :3400)

Estado: EN CURSO. IA simulada (USD 0). Capturas en esta carpeta (el número es el orden; el sufijo, el ancho).

## Hallazgos

### P1-1 · «Se pierde lo que respondiste» no es cierto
- **Qué ve** (cuestionario, 390; 12-salir-dialogo-390, 14b-reabre-tras-salir-390, 22-resultados-mixto-completo-390): toca la X, el diálogo dice «Se pierde lo que respondiste hasta ahora». Vuelve a tocar «Empezar tarea» y aparece «Tenés un cuestionario empezado · 1 de 3 respondidas · Quedó guardado en este dispositivo». Además el servidor conserva la primera respuesta de cada pregunta: si elige «Empezar de nuevo» y contesta distinto, la nota sale con la primera (probado: contesté bien una pregunta que antes había errado y salió 3,3 con 1 de 3).
- **Por qué frena:** el texto miente en las dos direcciones; el chico cree que puede arrancar de cero y no puede.
- **Causa (confirmada):** `lib/textos.ts:1809` (detalle fijo); `components/quiz-engine.tsx:1514-1520` «Salir» solo cambia de vista, no descarta el borrador; aviso de primera respuesta recién al verificar (`quiz-engine.tsx:1241`).
- **Propuesta:** `ATAJOS.salir.detalle` = «Lo que respondiste queda guardado en este dispositivo y podés seguir después. En las tareas vale tu primera respuesta.» En práctica (sin nota) solo la primera oración. Revisar también `CUESTIONARIO_EMPEZADO.confirmar.detalle` para tareas: «Arrancás desde la primera pregunta, pero en las tareas vale tu primera respuesta.» Cambiar el comentario LS46 y `e2e/ls39-invitado` si fija el texto.
- Esfuerzo: S. Impacto: alto.

### P2-1 · La primera vez no dice quién sos, ni cómo volver, ni qué pasa si te vas
- **Qué ve** (Mis tareas, 390; 05/06/07-*-390): tras el nombre cae en Mis tareas con un diálogo de 3 pasos (app, «Mis tareas», pista). Su nombre no aparece en ninguna parte de la pantalla (solo en la pantalla del link). «Para volver, abrí este mismo link desde este mismo dispositivo» se dijo una sola vez, antes de entrar.
- **Por qué frena:** en un celular compartido no sabe si está en su cuenta; en la compu no sabe que tiene que pedir su link personal.
- **Causa (confirmada):** `components/alumno/mis-aulas.tsx:463-492` (no usa `viewer.displayName`); `lib/textos.ts:145` única mención; `PRIMERA_VEZ.pasos[1]` (`lib/textos.ts:7822`) no tiene `textoInvitado`.
- **Propuesta mínima (sin pantallas nuevas):** bajo el h1, para invitado, una línea `nota text-texto-suave`: «Entraste como {nombre}. Para volver, abrí el link de tu profe en este mismo dispositivo.»; y en el paso 2 `textoInvitado`: «Ahí aparece lo que tenés para hacer y hasta cuándo. Para volver, abrí el mismo link en este celular. Desde otro aparato, pedile a tu profe tu link personal.»
- Esfuerzo: S. Impacto: alto.

### P2-2 · Si falla la explicación, «Explicar con IA» repite el error sin volver a pedirla
- **Qué ve** (cuestionario, 390; 19/20-explicacion-*-390): «No se pudo cargar la explicación. Por favor intentá de nuevo.»; cierra, toca otra vez y ve lo mismo aunque el servidor ya responda.
- **Por qué frena:** le piden reintentar y no hay forma hasta pasar de pregunta.
- **Causa (confirmada):** `components/quiz-engine.tsx:929` guarda el texto del error como explicación; `:845` si hay explicación solo abre el modal. (Lo mismo con el corte de cupo, `:878`.) En resultados no pasa (no lo cachea).
- **Propuesta:** no guardar el error en `detailedExplanation` (estado aparte, o limpiarlo al cerrar el modal).
- Esfuerzo: S. Impacto: medio.

### P2-3 · Una práctica que no se pudo armar igual gasta una de las 3
- **Qué ve** (Mis tareas, 390; 34-avisos-390): después de un fallo y un intento, «Te queda 1 por hoy».
- **Causa (confirmada en código y base: filas practicas_extra 64 y 65):** `lib/practica-extra-server.ts:162` inserta la reserva antes de generar y nadie la borra si la generación falla (`app/api/generate-quiz/route.ts:537-582`). También cuenta para el tope de 30 días del plan Aula. (El fallo fue simulado en el navegador; con un 502 real el camino de código es el mismo: sospecha no probada en ejecución.)
- **Propuesta:** borrar la reserva en las ramas de error de `generarPracticaExtra`. Es en la ruta de generación: **posible «es de A»** (generación); la función de liberar puede ir en `lib/practica-extra-server.ts`.
- Esfuerzo: S. Impacto: medio.

### P2-4 · La tarjeta no avisa que hay una tarea a medias
- **Qué ve** (Mis tareas, 390; 13-tras-salir-390, 15-recarga-en-cuestionario-390): tras salir o recargar a mitad, el cuestionario desaparece y la tarjeta sigue diciendo «Empezar tarea · Te quedan 2 de 2 intentos».
- **Por qué frena:** cree que perdió todo (y el diálogo se lo confirmó).
- **Causa (confirmada):** `components/alumno/tarjeta-de-tarea.tsx` no mira el borrador local (`lib/borrador-cuestionario.ts`).
- **Propuesta:** si hay borrador de esa asignación, botón «Seguir la tarea» (`MIS_TAREAS_ALUMNO.seguir`) y en la segunda línea «1 de 3 respondidas».
- Esfuerzo: M. Impacto: medio-alto.

### P2-5 · «Flojo» para un chico de 13 años
- **Qué ve** (Mi progreso, 390; 29-mi-progreso-390): etiqueta naranja «Flojo» en su tema, aun con un 10 en el último intento (suma todos los intentos).
- **Por qué frena:** en Argentina «flojo» se lee como «vago/malo».
- **Causa (confirmada):** `lib/textos.ts:7789` (`estados.a_reforzar`), `:404` (CHIP_TEMA), `:2750`. Es vocabulario decidido (E9): decide el consejo.
- **Propuesta:** «A reforzar» en las tres, solo en las pantallas del alumno.
- Esfuerzo: S. Impacto: medio.

### P3
- **Botones muertos:** «Empezar tarea» apagado en la programada y «Hacer otro intento» apagado junto a «Sin intentos disponibles» (25-mis-tareas-sin-intentos-390). `tarjeta-de-tarea.tsx` (`!vencida` + `disabled={!disponible}`). Propuesta: dibujar el botón solo si `disponible`; en la programada, quitar «sin empezar» (`intentos(0,null)`). S.
- **«¿Sos alguno de estos?» con un solo nombre** (03-entrada-particular-390): plural raro. `lib/textos.ts:158`. Propuesta: con uno, «¿Sos vos?». S.
- **«Al entrar al grupo aceptás…» en una pantalla que dice «curso»** (02-entrada-curso-390): `components/entrada/link-de-grupo.tsx` (`LegalNotice action="entrar al grupo"`). Frase legal: **es de A**.
- **Dos contadores distintos en la misma pantalla:** «Te quedan 3 prácticas hoy» y por tarea «Te queda 1 por hoy» (34-avisos-390). Son topes distintos sin explicación. Propuesta: en la tarjeta, «Te queda 1 de esta tarea por hoy». `lib/textos.ts:3463`. S.
- **El botón flotante de reportar tapa contenido a 390** (07-mis-tareas-una-390, 22 y 27): flecha de la unidad, «Hasta el…», tarjeta de incorrectas. S-M.
