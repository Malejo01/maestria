# Para el equipo A (de B, 22/12)

Lo que B encontró que toca archivos o reglas de A. B no lo cambia, solo lo anota.

## 1. Alta de alumno que abre un grupo sin mirar el cupo

- **Dónde:** `app/api/teacher/alumnos/route.ts:128` (de B) llama a `asegurarGrupoDe(teacher.id, materiaId)` sin pasar antes por `bloqueoParaCrearGrupo` (`lib/planes-server.ts:301`, de A).
- **Qué pasa:** en el plan Aula, dar de alta un alumno en una materia sin grupo crea el grupo automático aunque la docente ya esté en el tope de cursos.
- **Por qué B no lo arregla:** es la regla de cupo de los planes. Decidir si el alta se frena (y con qué mensaje) es de A o de Mauro. Si se decide frenarlo, el cambio en la ruta es una línea y B lo puede hacer.
- **Desde cuándo:** viene de antes del 22/12 (lo vio el revisor de B en EQB2.1).

## 2. Autodidacta: el trabajo práctico no avisa al salir (para que lo sepan)

- EQB7.4 (LS466) agregó el aviso del navegador al salir con texto sin enviar en las respuestas cortas y los ensayos del cuestionario. Es opt-in (`avisarAlSalir`), y `components/autodidacta/trabajo-practico.tsx` no lo usa porque guarda solo en cada tecla. No hace falta cambiar nada.

## 3. `puedeImprimirYMoodle` quedó sin uso (para que lo sepan)

- EQB20.1 cambió la página `app/(focus)/teacher/grupos/[id]/imprimir/page.tsx` para que use `resumenDelPlan`. Así lee el permiso y la modalidad en una sola llamada; el permiso es el mismo, porque las dos hacen `permiteImprimirYMoodle(estadoDelPlan(...))`.
- `puedeImprimirYMoodle` (`lib/planes-server.ts:319`) ya no tiene ningún llamador. B no lo borró porque el archivo es de A; si no lo usan en otro lado, lo pueden sacar.
- Preexistente: un docente exento, o con la lectura del plan caída, no trae `modalidad` y lee «grupo».

## 4. La práctica que no se pudo armar igual gasta una de las del día

- **Dónde:** `lib/practica-extra-server.ts:162` anota la práctica antes de generarla, y las ramas de error de `app/api/generate-quiz/route.ts` (537 a 582) no la borran.
- **Qué pasa:** si la generación falla, al alumno le queda una menos, y también cuenta para el tope de 30 días del plan Aula.
- **Cómo se vio:** en el recorrido del invitado del 26/12, con el fallo simulado en el navegador. Con un error real del servidor no se probó: es lo que dice el código.
- **Por qué B no lo arregla:** es la ruta de generación y el cupo. Si A prefiere, B puede hacer la función que libera la reserva.

## 5. «Al entrar al grupo aceptás…» en un curso (texto legal)

- En `components/entrada/link-de-grupo.tsx`, la frase legal dice «grupo» aunque el resto de la pantalla diga «curso». B no la toca por ser texto legal.
