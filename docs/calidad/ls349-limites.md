# LS349 · Límites de pedidos en lo que se llama sin cuenta

Alcance: las rutas que el proxy deja pasar sin sesión de NextAuth (`RUTAS_PUBLICAS` en `lib/rutas-publicas.ts`) y las páginas públicas que arman datos. «Sin cuenta» incluye al invitado (cookie firmada, que el proxy no ve como cuenta: para el tope cuenta por IP).

## Qué limita hoy, en capas
1. **Tope general de escrituras** (`lib/tope-de-escrituras.ts`, en el proxy): todo POST/PATCH/PUT/DELETE de `/api` sin cuenta, 300 por minuto por IP (con cuenta, 120 por minuto por persona). Con reglas más finas: unirse a un grupo 300 por hora por IP, bajas de mail 30 por hora, pagos 30 por hora, materias personales 20 por hora. En memoria, por instancia del servidor: frena un bucle o un abuso grueso, no un ataque distribuido.
2. **IA:** `guardAiCall` (cupo por persona y por IP en la base, presupuesto diario, y el de invitados de LS327).
3. **Propios de cada ruta:** reportes 10 por hora por usuario, invitados nuevos por grupo (60 por día), código de ingreso (20 por hora por IP, 5 por hora por email, 300 mails por día en total), latido en vivo.

## Tabla
| Ruta | Quién la llama | Qué la limita | Qué cuesta un pedido |
|---|---|---|---|
| `POST /api/classrooms/join` | anónimo | 300/h por IP + tope de invitados nuevos por grupo | escribe: una persona invitada y su membresía |
| `GET /api/classrooms/join`, `/aula/<código>` | anónimo | LS299: 300/h por IP, contador propio | 1 lectura con el docente y los nombres del grupo |
| `POST /api/ingreso/codigo` | anónimo | exenta del general; propio: 20/h por IP, 5/h por email, 300/día global | escribe un token y manda un mail |
| `POST /api/avisos-mail/baja` | anónimo (token firmado) | 30/h por IP | 1 escritura si el token es válido |
| `POST /api/pagos/mercadopago` | webhook | exenta; firma `x-signature` antes de tocar la base | sin firma, cero: 401 |
| `GET /api/cron/*` | Vercel | exenta; `CRON_SECRET` | sin secreto, cero |
| `/api/auth/*` | anónimo | exenta (Auth.js) | lo propio del ingreso con Google |
| `POST /api/generate-quiz`, `explain-error`, `quiz/grade-short-answer`, `quiz/pista`, `quiz/revancha` | invitado o cuenta | general + `guardAiCall` | IA |
| `POST /api/quiz/save-result` | invitado o cuenta | general (300/min por IP) | una transacción de escritura |
| `POST /api/feedback`, `feedback/avisos/visto`, `avisos`, `student/*` | invitado o cuenta | general; feedback además 10/h por persona | escritura chica |
| `POST /api/student/en-vivo` | alumno o invitado | exenta; `latidoPermitido` por persona | 1 escritura chica |
| `GET /informe/<token>` | familia, con el link | **sin tope hasta LS349** | 1 consulta indexada + la ficha del alumno (varias consultas) |
| `GET /api/curriculum/*` (4 rutas) | anónimo | nada | 1 consulta a la base, sin caché |

## 1000 pedidos por minuto
- **Escribir o gastar:** pasan 300 por IP y el resto da 429. Los invitados nuevos entran por unirse a un grupo, con su tope por grupo (60 por día). La IA y los mails tienen sus topes en la base. El límite del proxy es por instancia: con muchas IP distintas no frena, y ahí valen los topes de la base (IA, mails, invitados nuevos).
- **Webhook y cron:** sin firma ni secreto no llegan a la base.
- **Lecturas públicas:** `/informe/<token>` (solo con un link válido: el token es de 256 bits y un token mal formado se descarta sin consultar) y `/api/curriculum/*` no tenían ningún tope.

## Lo que se cambió
- **`/informe/<token>`:** ahora lleva 300 por hora por IP, contador propio y el texto de «Vas muy rápido». Copia el número de la vista previa del grupo (LS299). `esInformeDeFamilia` en `lib/tope-de-escrituras.ts`, enganchado en `lib/decidir-proxy.ts`; tests en `lib/tope-de-escrituras.test.ts` y `lib/decidir-proxy.test.ts`. No se tocó ningún límite existente.
- **Guardia de fuente** `tests/limites-rutas-publicas.test.ts`: toda ruta pública que escribe cae en el tope general o figura en `LIMITE_PROPIO` con su motivo. Una pública nueva y exenta, sin anotar, rompe el test; una anotación que ya no hace falta, también.

## Para Mauro (decisiones, no se aplicó nada)
1. **`/api/curriculum/*`:** son lecturas sin caché ni tope. Propuesta: `Cache-Control: public, s-maxage=3600, stale-while-revalidate` (los datos cambian con una migración o un script, no por pedido). Evita el tope y baja la carga. Hay que confirmar que ninguna de las cuatro depende de la sesión.
2. **Tope general de lecturas anónimas:** hoy las lecturas no tienen tope (solo la vista previa y el informe). Propuesta, si querés uno: 600 por minuto por IP en `GET /api/*` sin cuenta. Es una decisión porque una escuela con muchos chicos tras un mismo wifi cabe, pero el número es nuevo.
3. **Tope distribuido:** el del proxy vive en memoria de cada instancia. Si hace falta frenar un ataque con muchas IP, tendría que ir a la base (como el de ingreso); hoy lo cubren los topes de IA, mails e invitados.
