# LS374 · Los correos que salen de la app

Se revisaron las plantillas de `lib/email/plantillas.ts` (bienvenida 1 a 3, «Tu alumno respondió», semanal y resumen del lunes, invitados sin entrar, examen cerca), el mail del código de ingreso (`lib/ingreso-email.ts`) y la alerta de gasto de IA (`lib/gasto-ia.ts`). Todo con renderizado local: no se mandó ningún mail.

## Las cinco preguntas

| Pregunta | Resultado |
|---|---|
| ¿Texto plano además de HTML? | Sí, en las tres familias. `armarMail` devuelve `texto` y `html`, y la puerta (`enviar-server.ts`) los manda juntos. El código de ingreso y la alerta de gasto también tienen los dos. |
| ¿Se escapa lo que viene del usuario? | Sí en el HTML: todo párrafo, el WhatsApp, el mensaje citado, el preheader y los `href` pasan por `escaparHtml` (la alerta de gasto escapa hasta los nombres de docente). El código de ingreso va sin escapar pero lo genera `randomInt`, son solo dígitos. Había tests (QA y LS287). **Hueco corregido:** en el texto plano un nombre con salto de línea armaba una línea propia («Entrá a cobrar tu premio: https://...») dentro de la lista de alumnos. |
| ¿Links absolutos con la URL base? | Sí. Todos los botones salen de `urlDelSitio()` (`NEXT_PUBLIC_SITE_URL` o el dominio por defecto, sin barra final) o de un `wa.me`; el link de baja y el de un clic también (`lib/email/baja.ts`). Faltaba un candado: ahora `tests/mails-links-absolutos.test.ts` falla si alguien arma un `urlDelBoton` con una ruta suelta. |
| ¿Enlace de baja donde corresponde? | Todas las plantillas de docente lo llevan en HTML y en texto, y la puerta agrega las cabeceras `List-Unsubscribe` y `List-Unsubscribe-Post` (un clic). No lo llevan, a propósito, el código de ingreso (transaccional, lo pidió la persona) y la alerta de gasto (va solo a admins). |
| ¿Asunto corto y sin datos de otra persona? | El asunto de «Tu alumno respondió» lleva el primer nombre del alumno y el tema: es el alumno del propio docente, pero el nombre se ve en la pantalla de bloqueo (decisión abajo). **Hueco corregido:** el tema lo escribe el docente y el asunto llegaba a 150 caracteres; los clientes de mail cortan hacia los 70 y se perdía lo importante. |

## Corregido (un test cada uno, en `lib/email/plantillas.test.ts`)

1. **Asunto del mail práctico:** tope de 78 caracteres (`LARGO_DEL_ASUNTO`) acortando el tema con «…»; el nombre del alumno queda entero. Si ni así entra (nombre larguísimo), va sin tema. Un tema corto queda igual que antes. El tope general de 150 de `asuntoDeUnaLinea` (LS287) no cambia: lo usa también el resumen del lunes.
2. **Texto plano:** cada párrafo es una sola línea (`\s+` colapsado). Antes un nombre de invitado o de alumno con `\n` podía fabricar una línea con un link falso en la versión de texto. El mensaje citado de la bienvenida 3 conserva sus saltos (no es un párrafo).
3. **Candado de links absolutos** (`tests/mails-links-absolutos.test.ts`): 9 casos, uno por cada `urlDelBoton` de `lib/`.

## Para decidir

- **Nombre del alumno en el asunto.** Es el alumno del propio docente (nunca de otra persona ajena), pero los asuntos se leen en notificaciones y pantallas bloqueadas. Si se prefiere, pasar a «Tu alumno respondió» sin nombre y dejar el nombre en el cuerpo. No lo cambié: es un cambio de producto, y hay tests y textos (`MAILS_DOCENTE.mail.practico.asunto`) que lo fijan.

## Verificación

`npx vitest run lib/email lib/mail lib/aviso-semanal lib/gasto-ia lib/ingreso-email tests/mails-links tests/sistema`: 425 verdes en 25 archivos; `tsc` y eslint limpios.
