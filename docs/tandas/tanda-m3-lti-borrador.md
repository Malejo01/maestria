# M3 · LTI 1.3 con Moodle (borrador de tanda)

Fecha: 30/12/2026. **Borrador: no se arranca sin el OK de Mauro al ADR** [m3-lti-1-3-moodle.md](../decisiones/m3-lti-1-3-moodle.md), salvo lo marcado «antes». El ADR manda: acá no se cambia ninguna decisión, se parte en ítems.

## Qué bloquea

| Clave | Decisión (puntos del ADR, «Qué decide Mauro») | Recomendado |
|---|---|---|
| D1 | Pestaña nueva o embebida | Pestaña nueva |
| D2 | No unir por email; la docente vincula su cuenta | Sí |
| D3 | El alumno por LTI ocupa lugar del plan | Sí |
| D4 | Qué nota va a Moodle: la mejor o la última | La mejor |
| D5 | Texto de privacidad y acuerdo con cada instituto | Las dos cosas antes del primero |
| D6 | Con qué instituto es el piloto | Después de la prueba local |
| J | Aprobar `jose` como dependencia directa (ADR §4) | Sí |

Si D1 sale «embebida», se suma una tanda que este borrador no cubre (`frame-ancestors` por plataforma, cookies de terceros, `postMessage`) y cambian M3-6 y M3-7.

**Migraciones:** van sin número (lo reserva el lead). El ADR §7 ya no nombra la 094 (la usó el rótulo de invitaciones; corregido el 30/12). Todas llevan válvula y se corren primero en staging.

**Reglas para todos los ítems**
- Sin la migración, sin las claves o sin `LTI_ACTIVO=1`: `/api/lti/*` responde 404, no aparece ningún botón y el resto anda igual.
- Ningún token ni claim de una persona en logs, Sentry ni URL. Solo se usan URL `https` cargadas en el alta.
- Datos de prueba ficticios; nunca el Moodle real de un instituto.
- Rojo antes que verde; textos en `lib/textos.ts`.

## Se puede antes de que decida

| Ítem | Qué es | Archivos probables | Aceptación y tests |
|---|---|---|---|
| **M3-0a** Moodle local | `moodle-docker` con curso y personas ficticias; la app y Moodle con nombres de host distintos. Guía escrita | `docs/lti/moodle-local.md` | Alguien que no lo armó lo levanta siguiendo la guía y crea una actividad «herramienta externa». Sin tests de código. Necesita Docker en la máquina |
| **M3-0d** Textos en borrador | Privacidad (lo que llega de Moodle) e instructivo de registro para el instituto. No se publican | `docs/lti/` | Listos para que Mauro los lea junto con D5 |

**M3-0b y M3-0c no se pueden hacer antes:** `tests/sin-uso` falla con un archivo de `lib/` que solo importen los tests, y no se suman excepciones. Se escriben junto con M3-5 (no dependen de D1 a D6).

## Puro, se escribe junto con M3-5

| Ítem | Qué es | Archivos probables | Aceptación y tests |
|---|---|---|---|
| **M3-0b** Lectura de claims | Funciones puras sobre un payload ya verificado: rol reducido a `docente`/`alumno`, nombre solo si viene, `context.id`, `resource_link.id`, AGS, deep linking; descarta todo lo demás | `lib/lti/claims.ts` | Un caso por claim presente y ausente; la salida no tiene email, foto, legajo ni nombre del curso |
| **M3-0c** Reglas de validación sin firma | `iss` exacto, `aud`/`azp`, `exp`, `iat` (5 min, 60 s de tolerancia), `deployment_id`, versión, `message_type`, `target_link_uri` propio | `lib/lti/validar.ts` | Un caso en rojo por cada regla del ADR §4 |

## Después del OK

Orden: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. El 2 se puede hacer en paralelo con el 1.

### M3-1 · Tablas
- **Archivos:** `scripts/NNN-lti.sql`, `scripts/run-migration-NNN.ts`, `lib/lti/activo.ts`, `scripts/anonymize-staging.ts`.
- **Migración:** sí. `lti_plataformas`, `lti_despliegues`, `lti_identidades`, `lti_estados`, `lti_recursos`, `lti_envios` (ADR §7).
- **Aceptación:** con la migración o sin ella la app arranca igual; borrar una cuenta se lleva sus vínculos; la anonimización de staging cubre `sub` y los demás campos personales.
- **Tests:** `tests/migrations`, `tests/anonimizacion-staging`, válvula apagada y prendida.
- **Bloquea:** D2 (forma de `lti_identidades`).

### M3-2 · Claves y JWKS
- **Archivos:** `lib/lti/claves.ts`, `app/api/lti/jwks/route.ts`, `lib/rutas-publicas.ts`.
- **Migración:** no. Variables `LTI_CLAVE_PRIVADA`, `LTI_CLAVE_ID`, `LTI_CLAVE_PUBLICA_ANTERIOR`, `LTI_ACTIVO` (las carga Mauro; un par distinto por entorno).
- **Aceptación:** publica solo claves públicas, con la anterior si está; 404 sin clave o apagado; con tope de pedidos.
- **Tests:** la respuesta no contiene ningún componente privado; rotación; 404.
- **Bloquea:** J.

### M3-3 · Alta de la plataforma (admin)
- **Archivos:** `app/admin/lti/page.tsx`, `app/api/admin/lti/plataformas/route.ts`, `lib/lti/plataformas-server.ts`.
- **Migración:** usa la de M3-1.
- **Aceptación:** un admin carga issuer, `client_id`, las tres URL, `deployment_id` e instituto, y ve los datos nuestros para pegar en Moodle (login, launch, JWKS). Rechaza URL que no sean `https` y el par issuer + `client_id` repetido. Quien no es admin recibe 404.
- **Tests:** validación, 404, duplicado.
- **Bloquea:** ADR. Para probar con el Moodle local hace falta decidir cómo se admite su `https` (certificado local), sin abrir `http` en producción.

### M3-4 · OIDC login (`state` y `nonce`)
- **Archivos:** `app/api/lti/login/route.ts`, `lib/lti/estados-server.ts`, `lib/rutas-publicas.ts`.
- **Migración:** usa `lti_estados`.
- **Aceptación:** `iss` o `client_id` desconocidos no redirigen; `state` y `nonce` al azar, 5 minutos, `state` en cookie `SameSite=None; Secure; HttpOnly`; redirige solo a la URL registrada; con tope; lo vencido se limpia.
- **Tests:** plataforma desconocida, atributos de la cookie, redirect.
- **Bloquea:** D1.

### M3-5 · Validación del launch
- **Archivos:** `app/api/lti/launch/route.ts`, `lib/lti/token.ts` (firma `RS256` y caché de JWKS de la plataforma), usa M3-0b y M3-0c, `tests/lti/plataforma-falsa.ts`.
- **Migración:** no.
- **Aceptación:** `nonce` de un solo uso (`UPDATE ... WHERE usado_el IS NULL RETURNING`); `state` igual al de la cookie y la base; `kid` desconocido vuelve a pedir el JWKS como mucho una vez por minuto; sin respuesta usa la caché hasta 24 h; cualquier fallo muestra un mensaje sin detalle técnico y no crea nada.
- **Tests:** con la plataforma falsa: firma mala, `alg` distinto, `aud`, `azp`, vencido, `nonce` repetido, `state` ajeno, despliegue desconocido, rotación.
- **Bloquea:** J.

### M3-6 · Sesión y unión con la cuenta
- **Archivos:** `auth.ts` (proveedor de pase de un solo uso, 60 s), `lib/lti/cuentas-server.ts`, pantalla «Ya tengo cuenta», «Mi cuenta» (desvincular), `lib/baja-de-cuenta-server.ts`.
- **Migración:** puede necesitar guardar el pase (decidir en M3-1).
- **Aceptación:** (`iss`, `sub`) conocido entra a su cuenta; desconocido crea una sin email; **nunca** une por email; vincular exige entrar a la cuenta y confirmar, y al alumno se le ofrece solo antes de tener intentos; reemplaza otra sesión abierta; el rol de una cuenta existente no cambia; docente sin vincular no ve tareas; sin píxel.
- **Tests:** pase vencido y usado dos veces; dos personas en la misma computadora; cada cruce de rol; desvincular.
- **Bloquea:** D2, D5 (el texto tiene que estar publicado antes de prender).

### M3-7 · Deep Linking: elegir la tarea
- **Archivos:** `app/(app)/lti/elegir/`, `app/api/lti/deep-linking/route.ts`, `lib/lti/respuesta.ts`.
- **Migración:** usa `lti_recursos`.
- **Aceptación:** la docente vinculada ve solo sus tareas y grupos, elige uno y Moodle crea la actividad (puntaje 10); la respuesta va firmada y devuelve `data` sin cambiar; con plan vencido no elige nuevas.
- **Tests:** tarea o grupo ajenos; la firma se verifica con nuestro JWKS; plan vencido. A 390 y con teclado.
- **Bloquea:** J, D1.

### M3-8 · Entrar a una tarea desde Moodle
- **Archivos:** `app/api/lti/launch/route.ts`, `lib/lti/recursos-server.ts`, la función de cupo que usa el ingreso por código (`motivoSinLugarEnElGrupo`, en `lib/planes-server.ts`).
- **Migración:** no.
- **Aceptación:** en cada launch se comprueba que tarea y grupo sean de la docente vinculada a ese curso (no alcanza el id de `custom`); suma al alumno al grupo con las reglas del código; sin lugar, el mismo aviso; quien ya estaba no ocupa otro; la tarea vencida o cerrada se ve como hoy.
- **Tests:** `custom` manipulado; sin lugar; segunda entrada; grupo de un curso del instituto.
- **Bloquea:** D3.

### M3-9 · AGS: mandar la nota
- **Archivos:** `lib/lti/notas-server.ts`, `app/api/quiz/save-result/route.ts` (un enganche), vista de la docente («sin enviar», «reenviar»).
- **Migración:** usa `lti_envios`.
- **Aceptación:** token `client_credentials` con `private_key_jwt` y alcance `score`; manda sobre 10 al `userId = sub`; **si Moodle falla, el intento se guarda igual** y queda pendiente; se reintenta y la docente puede reenviar; no se manda dos veces una nota peor si D4 es «la mejor»; las respuestas cortas pendientes de corrección salen con `gradingProgress` que lo diga.
- **Tests:** falla y reintento; mejor contra última; sin AGS no hace nada; el guardado no espera a Moodle.
- **Bloquea:** D4, J.

## Cierre (antes de un instituto)
- **M3-10** Recorrido completo en una vista previa con `https` contra el Moodle de prueba, como docente y como alumno, incluido un navegador que bloquee cookies de terceros. **Bloquea:** D5, D6.
- Revisión de seguridad de M3-4 a M3-6 por alguien que no los haya escrito.

## Fuera de esta tanda
Lo del ADR («Fuera de la primera versión»). La exportación de notas a CSV va como ítem aparte: no depende de LTI ni de estas decisiones.
