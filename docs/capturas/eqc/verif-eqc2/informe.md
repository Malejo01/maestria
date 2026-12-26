# Segunda verificación en pantalla (EQC1.4, 1.6, 1.7, 1.9, 1.10)

26/12, staging en :3400, 390x844 y 1280x800, datos `eqc-f-` (borrados). Sin IA real (explicación, práctica y pista simuladas).

## Lo que está mal

### P1. Sin red, la respuesta aparece tachada como mal aunque esté bien
- Ve (390, `29-sin-red-al-verificar-390.png`): eligió 1/2 (correcta) y la opción queda con borde de error y una cruz. Abajo dice "Sin calificar · No cuenta como error en tu nota".
- Por qué frena: a los 13 se lee la cruz, no el texto. Cree que se equivocó. El nombre accesible además dice "(tu respuesta, incorrecta)". "Reintentar la corrección" queda bajo el pliegue.
- Causa (confirmada): en una tarea el navegador no tiene la respuesta correcta y `components/quiz-answer-inputs/multiple-choice-input.tsx:66` toma como incorrecta toda respuesta enviada que no coincida. Líneas 82, 91, 99 y 141 pintan y nombran. Mismo patrón en `true-false-input.tsx:42` (por código, no visto en pantalla); revisar missing-word, matching, ordering y multiple-response.
- Cambio: pasar `sinCorregir` (isCorrect === null) a los tipos. Opción elegida con `border-accion bg-superficie-suave`, letra en lugar de la cruz, nombre " (tu respuesta, sin calificar)". Subir "Reintentar la corrección" arriba del texto o hacer scroll al panel.
- Esfuerzo bajo/medio. Impacto alto.

### P2. El diagnóstico promete una cosa y al final dice otra
- Ve (`24-aviso-diagnostico-390.png`, `32-resultado-diagnostico-390.png`): antes "Al final ves cómo te fue"; al terminar "Cuando tu profe lo cierre, vas a ver cómo te fue".
- Causa: `lib/textos.ts:1051`.
- Texto: "Esto es un diagnóstico: respondé lo que sepas, sin ayuda. No lleva nota."
- Esfuerzo mínimo. Impacto medio.

### P2. "Retomar" y el aviso del diagnóstico no tienen salida
- Ve (`19-retomar-390.png`, `24-aviso-diagnostico-390.png`): solo "Seguir/Empezar de nuevo" o "Empezar", y reportar. Escape no hace nada. En retomar, el Atrás del navegador (con una sola entrada en el historial) sacó de la app.
- Por qué frena: quien tocó la tarjeta sin querer siente que está obligada a empezar.
- Causa: `components/quiz-borrador.tsx:172-179` y `components/quiz-engine.tsx:1601-1609`.
- Cambio: botón `Boton variante="secundario"` "Volver a mis tareas" debajo, con la misma salida que la X (no borra el borrador ni gasta intento).
- Esfuerzo bajo. Impacto medio.

### P2. "Por tema": "Flojo" y "Tu mejor vez: 10 de 10" para el mismo tema
- Ve (`36-1-tab-390.png`): "Fracciones equivalentes · Flojo" y más abajo "Tu mejor vez: 10 de 10". Los dos son ciertos (promedio y mejor intento), pero parecen contradecirse.
- Cambio: bajo "Tu mejor nota por tema", en `lib/textos.ts`: "La vez que mejor te salió cada tema. Arriba ves cómo venís en general."
- Esfuerzo mínimo. Impacto medio.

### P2. El aviso de la nota corregida queda pisado por los adornos
- Ve (`30-resultados-tras-reconectar-390.png`): la estrella decorativa cae sobre "Al guardar...".
- Causa: `components/results-screen.tsx`, `p[data-resultado-actualizado]` y los `Sparkles` absolutos que le siguen.
- Cambio: `px-8` en ese `p`, o no mostrar los adornos cuando hay aviso.
- Esfuerzo mínimo. Impacto medio.

### P3
- Un nombre sin espacios muy largo se sale de la tarjeta en "Ya estás en el curso" (`11-...-390.png`): `break-words` en `components/entrada/link-de-grupo.tsx:273`. Con espacios se ajusta bien.
- La tarjeta de una práctica dice solo "Práctica", sin el tema (`33-`, `34-`). Propuesta: "Práctica: Suma de fracciones".
- "Errores que se repiten" no nombra el tema hasta tocar "Ver" (`36-2-tab-390.png`).
- "Ya estás en el curso, como X" no ofrece "No soy yo" (celular compartido).
- Esa pantalla y la de entrada dicen "Al entrar al grupo aceptás..." aunque ya está adentro, y el resto dice "curso" (legal: es de A).
- Consola: `/api/student/diagnosticos/<id>/resultado` responde 404 en Mis tareas antes del cierre.

## Lo que anduvo y se entiende
- EQC1.7: la cuenta nueva entra sin que le pregunten el rol (queda ALUMNO); al reabrir lee "Ya estás en el curso" con "Ir a mis tareas" (cuenta e invitada); "¿Sos vos?" claro; nombre largo con espacios bien; sin sesión y link roto tienen salida.
- EQC1.4: explicación cortada muestra "Probar de nuevo" y funciona; el texto de salida es cierto con y sin cuenta (queda "1 de 3 respondidas" tras recargar); la primera respuesta se respeta y se avisa.
- EQC1.6: un solo botón de reportar en pregunta, retomar, aviso y resultados, sin tapar controles. Código bloqueado: "No pudimos abrirlo", probar de nuevo, salir (foco vuelve a la tarjeta) y empezar otra vez funcionan.
- EQC1.10: resultados 6,7, tarjeta 6,7, Mi progreso 6,7, base 6,67. El aviso se entiende.
- EQC1.9: cada tarjeta dice la tarea; el título largo se ve entero a 390 y 1280.

## No probado
Otros tipos de pregunta, tema oscuro, teclado completo, seguir sin red hasta el final, diagnóstico cerrado por el docente.

## Los 3 de mejor impacto/esfuerzo
1. Que sin red no se tache la respuesta (P1).
2. Texto del aviso del diagnóstico.
3. "Volver a mis tareas" en retomar y en el aviso.

## Datos (ya borrados, verificado con SELECT)
Usuarios `eqc-f-doc`, `eqc-f-alu`, `eqc-f-alu2` y cuatro invitados `eqc-f-`; programa 4590; grupos 1351 y 1352; cuestionarios 2007-2010; asignaciones 1595-1598. El resto cayó en cascada.
