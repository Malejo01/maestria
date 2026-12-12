# LS317 · El campo de respuesta corta que queda vacío (11/12/2026)

Síntoma (e2e BP, Sofi y Agus, IA real): en el diagnóstico de «Me preparo solo» con `devolucion: 'al_final'`, la pregunta 2 de 14 es corta; Playwright hace click en «Escribí tu respuesta…», escribe «1» y el campo queda vacío, con «Siguiente» deshabilitado.

**Resultado: no se pudo reproducir en el motor.** No se cambió código de la app.

## Qué se probó

`components/quiz-engine-respuesta-corta-diagnostico.test.tsx` (3 casos, quedan como regresión). Monta `QuizEngine` entero con la config del e2e (`autodidacta: { tipo: 'diagnostico' }`, `devolucion: 'al_final'`), con una cuenta que mira (`useViewerId` devuelve un id, así que el borrador local se escribe de verdad) y teclado real (`user-event`):

1. Aviso del diagnóstico → «Empezar» → pregunta 1 de opción múltiple → «Siguiente» → pregunta 2 corta.
2. Click en el campo y `keyboard('1')`: el valor es «1», el botón «Terminar» se habilita.
3. El campo es el mismo elemento después de escribir (no se remontó).
4. Lo mismo con `matchMedia` de escritorio prendido (puntero fino, 768 px o más), o sea con los atajos de teclado activos: la «1» no se la come ningún atajo.

Todo en verde sin tocar el código.

## Lo que se descartó leyendo el código

| Sospecha | Por qué no |
|---|---|
| Remonte por `key` (`${currentIndex}:${question.id}`) | La clave solo cambia al cambiar de pregunta. Después de montar, nada vuelve a llamar a `startQuiz` ni a `updateQuestions` (solo la edición del docente, en la vista previa). |
| Borrador (`quiz-borrador.tsx`, `retomarQuiz`) | `useBorradorParaRetomar` solo devuelve algo con `currentIndex === 0` y sin respuestas; en la pregunta 2 es `null`. `useGuardarBorrador` solo escribe en `localStorage`. `retomarQuiz` solo corre con el botón «Seguir». |
| Efecto de LS157 (foco a la pregunta) | Corre una vez al montar y no roba el foco si ya hay un control enfocado. |
| `BarraMatematica` | Solo inserta símbolos al apretar sus botones; su efecto de cursor no hace nada si no hay un cursor pendiente. |
| Atajos de teclado (L2) | `accionDeTecla` devuelve `null` para cualquier tecla que no sea Enter si el foco está en un textarea (probado con los atajos prendidos). |
| `handleAnswerChange` | Ignora el cambio solo si la pregunta ya fue enviada o se está editando; en un diagnóstico no ocurre. |
| La corrección de la corta (`gradeShortAnswer`) | Corre al enviar, no al escribir. |
| Layout: `QuizOverlay` | Se monta una vez, desde `AppGuards`, como hermano del caparazón. Sin `key` propio. `OnboardingGate` solo corre `resetQuiz()` al montarse, no por cambios de sesión. |

## Qué no cubre jsdom (y por dónde seguir)

- El helper `contestar` del e2e (`e2e/bp-ayudas.ts`) ya dice que «el campo se vuelve a montar un instante después de aparecer la pregunta». En una corrida contra `next dev` eso es lo esperable por Fast Refresh (LS193b ya clasificó recargas así como «infra»). Pero el síntoma contado es persistente: el reintento (`toPass`, 30 s) escribe de nuevo y tampoco queda. Un remonte único se arreglaría en el segundo intento, así que algo más estaría pasando en el navegador real.
- Lo que no entra en jsdom: foco y puntero reales (el textarea tapado por la barra de acción fija o por una capa de Radix; «el click llega, el foco no»), la sesión de Auth.js real y el KaTeX real.
- Para decidirlo, la corrida con IA real debería, cuando el campo queda vacío: sacar una captura, y guardar `document.activeElement` (etiqueta y rol), si el nodo del textarea es el mismo antes y después de escribir, y si hay un `[role="dialog"]` abierto. Y repetirla contra un `next build && next start`, no contra `next dev`, para descartar Fast Refresh.
- Si las pruebas dicen que el campo sí recibe foco y el valor desaparece en el navegador, el siguiente sospechoso es una escritura a la store entre dos teclas (por ejemplo, `startQuiz` de otra pantalla que queda montada debajo del overlay). Hoy ninguna lo hace.
