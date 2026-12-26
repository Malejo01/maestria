# EQC1.0-B · Recorrido del invitado (26/12/2026, staging, :3400)

Estado: TERMINADO. Conteo: P0 0 · P1 1 · P2 7 · P3 7. IA simulada (USD 0). Capturas en esta carpeta (el número es el orden; el sufijo, el ancho).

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
- **Vocabulario en curso:** el vacío dice «practicar el temario de tu grupo» (48-grupo-sin-tareas-390) y el resto de la pantalla «curso». Causa: `components/alumno/mis-aulas.tsx:436-444` no pasa `vacio.detalle` por `vocabularioDe`; texto en `lib/textos.ts:2782`. S.
- **«Este link ya no sirve» sin salida:** sugiere entrar con el código y no hay enlace ni campo; HTML sin estilos del sistema ni tema oscuro (54-link-personal-malo-390). `app/(aula)/aula/p/[token]/route.ts:12-15`. Propuesta: agregar enlace «Ir al inicio» a `/`. S.

## P2 agregados

### P2-6 · Un nombre largo se sale del botón de entrar
- **Qué ve** (link del grupo, 390; 63-nombre-real-largo-390, 50-nombre-largo-link-390): al volver a abrir el link, «Entrar al curso como María de los Ángeles Fernández Rodríguez» se corta por los dos lados.
- **Por qué frena:** es el botón para volver a entrar y no se lee. No genera scroll horizontal, por eso no lo detectan los specs de desborde.
- **Causa (confirmada):** `components/ui/button.tsx:9` (`whitespace-nowrap`); `components/entrada/link-de-grupo.tsx`, `<Boton ancho ...>` con `boton.entrarComo(nombreConocido)`.
- **Propuesta:** `className="whitespace-normal py-3"` en ese botón y en los `GRUPO.soyYo(p.nombre)`.
- Esfuerzo: S. Impacto: medio.

### P2-7 · Desde otro aparato, /aulas dice «Todavía no estás en ningún grupo»
- **Qué ve** (390 y 1280; sin cookie, abriendo /aulas, por ejemplo desde un marcador): «Mis tareas» vacío, «Si tu profe te pasó un código, escribilo acá abajo», y en la barra «Ingresar».
- **Por qué frena:** un invitado que ya entraba cree que perdió las tareas; si escribe el código y su nombre, le preguntan «¿Ya entraste antes?» y recién ahí se entera del link personal.
- **Causa (confirmada):** `components/alumno/mis-aulas.tsx:436-438` (sin `viewer` usa `detalleInvitado`, `lib/textos.ts:2770`).
- **Propuesta:** para `viewer === null`: «¿Ya habías entrado desde otro celular o navegador? Abrí el link de tu profe ahí, o pedile tu link personal. Si es la primera vez, escribí el código.»
- Esfuerzo: S. Impacto: medio.

## De invitado a cuenta
- Se ofrece solo en la franja superior («Estás como invitado. Creá tu cuenta para no perder tu progreso.») y en el aviso de tope de práctica. No está en resultados. La franja no dice que sin cuenta no se entra desde otro aparato (se dice solo antes de entrar y en «¿Ya entraste antes?»). Cubierto por la propuesta de P2-1.

## Lo que anduvo bien
- Entrada con curso y particular, «¿Sos alguno de estos?», nombre vacío y solo espacios, código inexistente y mal formado (con campo para corregir), código malo desde Mis tareas, sumarse a un segundo grupo sin recargar.
- Volver a abrir el link y la raíz reconocen al invitado; nombre repetido pregunta bien; el link personal entra en otro navegador al mismo alumno.
- Sin red al verificar: «Sin calificar · No cuenta como error en tu nota» y «Reintentar la corrección».
- Números: 3,33 en la base = «3,3 de 10» con 1 de 3; 10 de 10; 0,0 de 10; intentos y mejor nota coinciden entre resultados, Mis tareas, «Ver cómo me fue» y `quiz_attempts`.
- Tope de 3 y permiso apagado: mensajes claros y desaparecen los botones (también en Mi progreso).
- Teclado en 1280: 2 tabs hasta «Empezar tarea»; 1 y Enter responden toda la tarea.
- axe sin violaciones en Mis tareas (claro y oscuro), Mi progreso oscuro, cuestionario verificado, resultados y entrada oscura. Sin desborde horizontal de página. El papel picado respeta movimiento reducido (`results-screen.tsx:233-244`).
- Consola: solo los errores provocados; no vi avisos de hidratación.

## Lo que NO probé
- «Crear mi cuenta» / Google (link externo) ni el traspaso invitado a cuenta (lo cubre `e2e/ls65`).
- IA real; el error de práctica extra se simuló en el navegador, así que P2-3 no está ejecutado contra un fallo real del servidor.
- Otros tipos de pregunta (los mira qa), diagnóstico, simulacro, grupo cerrado, sesión de invitado vencida, tope de entradas por hora, práctica de varios temas hasta generar.
- Link directo a una tarea: no hay un link público propio de tarea; existe `/aulas?tarea=N` (desde avisos), que no probé aparte.
- Oscuro a 390; axe y teclado a 390; lector de pantalla; el zoom del navegador.

## Datos creados (staging, para limpiar)
- Docentes: `eqc-b-doc-curso`, `eqc-b-doc-part`.
- Invitados (3): `guest_938b1e519f235a779dff529fa4f22471` (Tomás), `guest_e3138b2e076a273a17861ea9dfef7224` (nombre largo; renombrado por SQL), `guest_3e2c38ca0d81e63d7a927661f46350e5` (Lucía).
- Materias 4424, 4426, 4428 · grupos 1296, 1298, 1300 · cuestionarios 1937, 1939, 1940, 1941, 1946, 1947, 1948, 1950 · asignaciones 1542, 1548, 1555, 1556, 1557.
- Invitación 1360 · intentos 6502, 6503, 6504, 6510 · practicas_extra 64, 65.
- `ai_usage_log` 3334, 3335, 3336 (insertadas a mano para ver el tope; model `eqc-b-simulado`): conviene borrarlas, figuran en el tablero de uso.
- Links personales creados para los invitados de arriba (caen con ellos).
- La práctica de invitados del grupo 1296 quedó prendida otra vez.

## Los 3 de mejor impacto/esfuerzo
1. P1-1: decir la verdad al salir del cuestionario (un texto).
2. P2-1: «Entraste como {nombre}» y cómo volver (dos textos y una línea).
3. P2-6 y P2-2: botón que parte renglón, y no cachear el error de la explicación (un par de líneas cada uno).
