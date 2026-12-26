# Tercera verificación en pantalla (EQC1.12, 5.1, 6.1, 7.1, 7.2)

26/12, loopB2/integracion en :3400, 390x844 y 1280x800, datos `eqc-g-` (borrados). Rutas de IA cortadas; la práctica por tema se simuló.

No encontré P1.

## P2

### 1. La pestaña vieja dice «Tarea entregada» y no se guardó (EQC6.1)
- Ve (`4-pestana-vieja-verificar-390.png`, `4-pestana-vieja-final-390.png`): Ana a medias en una pestaña, Beto entra en otra. En la de Ana, «Verificar» dice bien que entró otra persona, pero ofrece «Reintentar la corrección» (nunca va a andar) y «Ver resultados». Eso lleva a «Tarea entregada», «La nota puede cambiar cuando tu docente corrija lo que falta», «Nota por ahora 5,0», «Practicar otra vez», y en el medio «Este resultado es de otra cuenta. No lo guardamos con la tuya».
- Por qué frena: se contradice. A los 13 se lee el título: «ya entregué». «Cuenta» no se entiende (son invitados) y el docente no va a corregir nada.
- Lo que sí está bien: la base no anotó nada a nombre de Beto y sus tarjetas están limpias.
- Cambio: ante el 409 de otra persona, una sola pantalla en lugar de la corrección y de los resultados. Título «Esta pantalla quedó de antes», texto «En este celular ahora está otra persona. Esta tarea no se entregó.», botón «Ir a mis tareas». Textos hoy en `lib/textos.ts:3337`, `6391`, `6392`; el 409 llega en `components/quiz-engine.tsx:585`.
- Esfuerzo medio. Impacto medio (hacen falta dos pestañas).

### 2. Con un nombre largo sin espacios, el diálogo «¿No sos…?» se rompe
- Ve (`2-nombre-largo-dialogo-390.png`): el título pierde el «¿No sos», el texto se corta y «Seguir» y «Volver» quedan fuera de la pantalla, sin su rótulo.
- Causa: `components/sistema/confirmar-accion.tsx:71-74` no parte palabras. El enlace y el «Ya estás» sí quedaron bien.
- Cambio: `[overflow-wrap:anywhere]` y `min-w-0` en título y detalle (sirve para todos los que usan el componente).
- Esfuerzo mínimo. Impacto bajo (nombre raro), pero no hay cómo tocar los botones a la vista.

## P3
- «¿No sos Ana?» se entiende y no asusta. Para un chico, «Seguir / Volver» no dice qué hace cada uno: «Entrar con otro nombre» / «Soy Ana» (`lib/textos.ts`, `OTRA_PERSONA.seguir` y `volver`; `4-no-sos-ana-390.png`).
- Después de «Seguir», el foco queda en la página y no en «¿Cómo te llamás?».
- Práctica extra que falla: vuelve bien y avisa (`5-extra-fallida-tareas-aviso-390.png`), pero cada falla gasta una de las 3. Con tres fallas lee «Por hoy ya pediste 3 prácticas» sin haber hecho ninguna. Es decisión de producto (EQC1.11).
- En `4-pestana-vieja-final-390.png` el iconito del aviso queda suelto a la izquierda del texto.
- Diagnóstico hecho: la tarjeta dice «Sin intentos disponibles · Usaste tu único intento» además de «Ya lo rendiste». Alcanza con lo último.
- Numérica mal: «Respuesta correcta» aparece dos veces (chip y panel).
- Consola: `/api/student/diagnosticos/<id>/resultado` sigue dando 404 en Mis tareas.

## Lo que anduvo
- **EQC7.1:** opción múltiple, verdadero o falso, emparejar, huecos y numérica sin red quedan neutras (sin cruz ni rojo, nombre «sin corregir»), en claro y oscuro. «Reintentar la corrección» se ve sin desplazar en los cinco. Al volver la red pinta bien (verde, o cruz en la numérica mal).
- **EQC7.2:** «Volver a mis tareas» en «Retomar» y en el aviso; lo empezado sigue («1 de 3») y el intento del diagnóstico no se gasta. «No lleva nota», «Práctica: Suma de fracciones», la línea de «Tu mejor nota por tema» y el nombre largo en el link están.
- **EQC5.1:** «atrás» en preguntas abre «¿Salís?»; con salida, reporte, explicación o «Empezás de nuevo» abierto cierra solo eso; en «Retomar» y en el aviso sale; en resultados cierra como «Continuar»; el doble «atrás» no saca.
- **EQC6.1:** con una tarea a medias de Ana, Beto entra y todas sus tarjetas están sin empezar; la base no le anota nada de ella. «Volver» no cambia nada.
- **EQC1.12:** desde resultados y desde Mis tareas vuelve a donde estaba y dice «No pudimos armar la práctica».
- **Recorrido completo** de una cuenta nueva (link, guía, tarea, explicación que falla, resultados, diagnóstico, práctica, progreso, oscuro): sin nada roto.

## No probado
Atrás en un Android real, «¿No sos Ana?» con un resultado de Ana sin enviar, los otros siete tipos, teclado completo.

## Datos
Docente, programa, grupo, cuestionarios y alumnos `eqc-g-`, borrados y verificados con SELECT.
