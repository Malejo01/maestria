# LS327 · El tope de IA de los invitados es global (11/12/2026)

Solo investigación y propuesta. No se cambió ningún cupo ni tope. Los números salen de leer el código (`lib/ai-guard.ts`, `lib/ai-rate-limit.ts`, `lib/ai-usage.ts`, `lib/classroom-guest-cap.ts`, `lib/tope-de-escrituras.ts`, `app/api/classrooms/join/route.ts`, `lib/planes*.ts`) y de las cuentas de abajo; no se llamó a ningún modelo. Los dólares son **estimados con la tabla de precios del repo** (modelo por defecto `gemini-3.1-flash-lite`: USD 0,25 por millón de tokens de entrada y 1,50 de salida), no medidos en producción.

## Cómo está hoy

1. `guardAiCall` suma el gasto de las **últimas 24 h** (ventana deslizante, no el día calendario) de todas las filas `is_guest`. Si llega a **USD 3** (`AI_GUEST_DAILY_BUDGET_USD`), todo invitado recibe 429 «La práctica con IA para invitados llegó al límite de hoy». El tope es **uno solo para todo el proyecto**.
2. Cada invitado tiene su cupo propio por tipo de uso, por día y por hora: generar cuestionario 3/3, devolución (explicar error y revancha) 15/8, corrección de respuesta corta 40/20, pista 20/12. Pero un invitado nuevo trae el cupo limpio, y crear uno es gratis: basta el código de un grupo y un nombre.
3. Lo que frena la fabricación de invitados:
   - 60 invitados **nuevos** por grupo y por día (`CLASSROOM_DAILY_NEW_GUEST_LIMIT`; el conteo no es atómico: una ráfaga puede pasarse).
   - 300 entradas por hora por IP (`tope-de-escrituras`), en memoria **por instancia** del servidor: con varias instancias o varias IP, no frena.
   - El cupo de alumnos del plan del docente dueño del grupo (`motivoSinLugarEnElGrupo`): cuenta lugares, invitados incluidos. Por defecto el plan gratis tiene 2 lugares; los pagos, entre 5 y 150, o 35 por curso en el plan Aula; la cuenta exenta no tiene tope. Esto hace que **un grupo de un docente gratis no pueda fabricar más que unos pocos invitados**, pero es el tope más fácil de saltar (un docente pago, o un grupo de demostración, ya lo tiene alto). No lo verifiqué contra la base: es lo que dice el código.
4. El gasto se anota **al terminar** la llamada y se lee de una caché de 60 s: una ráfaga de pedidos simultáneos pasa toda antes de que el primero sume, y el tope puede pasarse por lo que cabe en ese minuto. El desborde es de una ráfaga, no de un día.

## Cuánto puede gastar un invitado solo

Por llamada, con el tope de tokens de salida que ya tiene cada ruta y la entrada acotada que se le deja a un invitado (el temario sale del grupo, hasta 10 preguntas y 10 previas de 120 caracteres):

| Uso | Cupo diario del invitado | Costo máximo por llamada | Máximo por día |
|---|---|---|---|
| Generar cuestionario | 3 | ≈ USD 0,028 (hasta 16.000 tokens de salida: 8.000 y el reintento) | ≈ 0,084 |
| Explicar error o revancha | 15 | ≈ 0,0065 (4.000 de salida) | ≈ 0,098 |
| Corregir respuesta corta | 40 | ≈ 0,0035 (2.000 de salida) | ≈ 0,140 |
| Pista | 20 | ≈ 0,0017 (800 de salida) | ≈ 0,034 |
| **Todo junto** | 78 llamadas | | **≈ USD 0,36** |

Eso es el techo teórico (cada llamada gasta todo su tope de salida). Los casos medidos o documentados son bastante menores: el comentario de `classroom-guest-cap.ts` cuenta ≈ USD 0,011 por generación, y el informe AZ4 midió 10 llamadas variadas por USD 0,013 (≈ 0,0013 por llamada). Con eso, un invitado que agota todos sus cupos gasta ≈ USD 0,10 a 0,13.

## Cuántos invitados hacen falta para agotar los USD 3

| Escenario | Gasto por invitado y día | Invitados para llegar a USD 3 |
|---|---|---|
| Techo teórico, todos los cupos al máximo | ≈ 0,36 | **9** |
| Solo generar cuestionarios, techo teórico | ≈ 0,084 | 36 |
| Todos los cupos con costos medidos | ≈ 0,10 a 0,13 | 23 a 30 |
| Solo generar cuestionarios con USD 0,011 | ≈ 0,033 | 91 |

Y a qué velocidad: los cupos por hora (3, 8, 20 y 12) permiten gastar casi todo en la primera hora, así que 10 a 30 invitados lo agotan **en minutos**. Un solo código de grupo da hasta 60 invitados nuevos por día, o menos si el plan del docente tiene cupo chico. Con el techo teórico, con 9 entradas alcanza.

Para comparar con el uso legítimo: una clase de 35 invitados que usa la IA con normalidad (una generación, algunas devoluciones, algunas correcciones, ≈ USD 0,03 cada uno) gasta ≈ USD 1 por día. **Tres clases normales ya están en el tope.** O sea que el tope de USD 3 no solo es frágil frente a un abuso: también es justo para unas pocas clases.

## Opciones

Todas dejan el global de USD 15 y el cupo por invitado como están.

### A · Subtope por grupo, dentro del de los invitados

Cada grupo tiene su parte del gasto de invitados por día (por ejemplo USD 1,25, un poco más que una clase normal); cuando se pasa, solo los invitados de **ese grupo** quedan sin IA.
- **Cómo:** al decidir, sumar el gasto de las últimas 24 h de los invitados que son miembros del grupo (`ai_usage_log` unido con `classroom_members`). Una consulta más por llamada de invitado (se puede guardar en la misma caché de 60 s del gasto). Sin migración.
- **Efecto:** quien abusa de un código quema solo la parte de ese grupo (USD 1,25 en vez de los 3). Para dejar sin IA a todos hacen falta 3 códigos distintos, no 1.
- **Costo:** una consulta con un `JOIN`; un invitado que está en dos grupos cuenta en los dos (sobrecuenta, del lado seguro). Hay que elegir el número: si es chico, una clase legítima se corta.
- **No cubre:** a un atacante con varios códigos.

### B · Subtope por IP o por origen

Un tope de gasto por IP (hash) y día.
- **Cómo:** hay que guardar la IP (o su hash) en `ai_usage_log`: **migración nueva** y un cambio en la política de privacidad. La alternativa sin migración, en memoria, vale solo por instancia y no frena nada de verdad.
- **Efecto:** frena a quien ataca desde una IP.
- **Costo:** una escuela entera comparte la IP (el comentario de `tope-de-escrituras` ya lo dice): el tope tendría que ser alto, y entonces no frena a casi nadie. Rotar IP lo salta con facilidad (proxies, datos del celular). Es la opción más cara y la que menos garantiza.

### C · Tope por cookie firmada (o por día de la cookie)

Atar el cupo a la cookie del invitado en vez de a su id.
- **Efecto:** ninguno nuevo: la cookie ya identifica al invitado (el cupo por invitado ya existe), y el atacante pide un invitado nuevo, con cookie nueva, en cada entrada. **No se recomienda**: es el mismo agujero con otro nombre.

### D · Reservar parte del tope para invitados con docente que paga o con grupo «abierto»

Que el subtope (o una parte) valga solo para invitados de grupos de docentes con plan (no gratis), y los de docentes gratis queden con un cupo mínimo propio.
- **Efecto:** concentra el riesgo donde ya hay un responsable.
- **Costo:** es una regla de producto (quién tiene IA para invitados), no de seguridad; cambia lo que ve cada docente. No sirve contra un código filtrado de un docente pago.

### E · Controles baratos que acompañan a cualquiera de las anteriores (sin cambiar cupos)

- Sumar las filas `pending` (con un costo estimado, por ejemplo el máximo de la ruta) al gasto del tope: cierra el desborde por ráfaga (punto 4).
- Un aviso (Sentry ya recibe `captureAiBudgetCutoff` con el pozo `guest`) al llegar al 50 % del tope de invitados, para enterarse antes de que se corte.
- Hacer atómico el conteo de invitados nuevos por grupo (`countNewGuestsInClassroom`), que hoy deja pasar una ráfaga.

## Recomendación

**A, con E.** Es la única que acota el daño de un código filtrado sin migración ni datos nuevos: el atacante gasta lo de un grupo y los demás grupos siguen con IA. La elección que le toca a Mauro es **el número por grupo**: sugiero un poco más de lo que gasta una clase normal (USD 1 a 1,5 por día), y decidir al mismo tiempo si el tope global de invitados (USD 3, hoy ≈ 3 clases) está bien o si conviene subirlo ahora que cada grupo tiene su parte. B no se recomienda (migración, privacidad y poca garantía); C no sirve.

Si prefiere no tocar nada de código, el cambio más barato sigue siendo operativo: avisar a los docentes que roten el código del grupo si lo filtran (hoy solo pueden cerrar el grupo; ver LS293).
