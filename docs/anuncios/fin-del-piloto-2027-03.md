# Ensayo del fin del piloto (L68-5)

Con `MAESTRIA_PILOTO_GRATIS_HASTA=2027-03-15` (último día gratis, hora de Argentina). Sin esa variable el piloto no termina.
Sale de `lib/fin-del-piloto.l68.test.ts` y de la lectura del código; el recorrido en el navegador (`e2e/l68-fin-del-piloto.spec.ts`) todavía no se corrió.

## Qué ve cada una

| | 28/2 | 1/3 | 16/3 |
|---|---|---|---|
| Docente, «Hoy» | Aviso «Tus cursos del instituto van a contar en tu plan», con «Ver planes» (primer día que sale) | El mismo aviso | Sin aviso |
| Docente, plan | Los cursos del instituto no cuentan | Igual | Cuentan sus alumnos y sus tareas |
| Link de un curso armado en enero | Sirve hasta el 15/3 | Igual | Vencido; «Hoy» lo avisa (7 días) y puede armar uno nuevo (dura 30 días) |
| Coordinación | Su pantalla de siempre, sin aviso | Igual | Igual, sin aviso |
| Alumno con cuenta, materia del instituto | Sin límite, sin caja del pase | Igual | Lo gratis de siempre (1 diagnóstico y 2 prácticas en total); el pase o el canje de un código. Sin aviso previo |
| Invitado del portal | Sin límite | Igual | Sin límite (con `MAESTRIA_BASICO_TOPE=1`, cupo por mes) |
| Visitante, `/institutos` | «El piloto es gratis hasta el 15/3.» | Igual | Sin esa línea |

## Para revisar (precios y pagos: anotado, sin tocar)

1. **El alumno llega al 16/3 sin prácticas gratis.** Los usos se anotan también durante el piloto, y sin el tope del básico lo gratis se cuenta sobre toda la historia. Quien practicó 2 veces o más ve «Ya usaste las dos prácticas gratis de esta materia.», aunque haya practicado muchas más y sin que antes le avisaran que contaban.
2. **Con `MAESTRIA_BASICO_TOPE=1` pasa lo mismo en marzo.** Lo practicado del 1 al 15/3 gasta el cupo de marzo; se renueva el 1/4.
3. **La docente en el plan gratis puede quedar frenada el mismo 16/3.** El tope de tareas mira los últimos 30 días, y lo generado para el curso durante el piloto pasa a contar (leído en `lib/planes-server.ts`). El aviso dice «las tareas que generes para ellos» desde el 16/3.
4. **El alumno y la coordinación no tienen aviso previo.** Solo la docente.

## Cómo repetirlo

- Tests: `RELOJ_DE_PRUEBA=2027-03-16 npx vitest run --config vitest.reloj.config.ts --maxWorkers=2` (y con 2027-02-28 y 2027-03-01).
- Navegador: los dos comandos del encabezado de `e2e/l68-fin-del-piloto.spec.ts`. Cada uno pide levantar `:3100` con su fecha.
