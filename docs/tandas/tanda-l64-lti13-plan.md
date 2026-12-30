# Tanda L64 · LTI 1.3 con Moodle (plan)

Fecha: 30/12/2026. **Plan, sin código.** Arranca el 18/1 (N6). Decisiones de diseño: [ADR M3](../decisiones/m3-lti-1-3-moodle.md), que sigue en «propuesto». Reemplaza como plan de trabajo al [borrador](tanda-m3-lti-borrador.md) y le corrige cuatro cosas (ver «Cambios respecto del borrador»).

## Lo que ya hay en el repo

- De LTI no hay código: no existen `lib/lti/`, `app/api/lti/` ni `docs/lti/`.
- Moodle hoy es solo archivos: exportar (`lib/moodle-export.ts`, `lib/moodle-xml.ts`) e importar (`lib/importar-moodle.ts`). No se toca.
- Se reusa: `motivoSinLugarEnElGrupo` (`lib/planes-server.ts`), `soloEntraPorElInstituto` (`lib/grupo-del-curso-server.ts`), `recalcularIntentoEnTransaccion` (`lib/recalcular-intento-server.ts`), `notasPorTareaDeAlumno` (`lib/notas-por-tarea.ts`), `lib/rutas-publicas.ts`, `lib/baja-de-cuenta-server.ts`, los cron de `app/api/cron/`.
- La exportación de notas a CSV que pedía M3 ya está en las planillas de grupo y de tarea (`components/docente/grupo/`). No entra en esta tanda.
- `jose` está instalado a través de `next-auth`, pero no es dependencia directa.

## Reglas para todos los ítems

- Sin la 095, sin las claves o sin `LTI_ACTIVO=1`: `/api/lti/*` responde 404, no aparece ningún botón y el resto anda igual.
- Ningún token ni claim de una persona en logs, Sentry ni URL. Solo URL `https` cargadas en el alta.
- Datos de prueba ficticios. Nunca el Moodle real de un instituto antes de L64-10.
- Rojo antes que verde; textos en `lib/textos.ts`; sin excepciones nuevas en las guardias.
- `tests/sin-uso` no admite un archivo de `lib/` que solo importen los tests: lo puro se escribe junto con quien lo usa.

## Migración

**Número 095, reservado para esta tanda** (la última es la 094; 087 a 090 siguen siendo de B). Una sola migración, aditiva e idempotente, con válvula, primero en staging.

| Tabla | Para qué |
|---|---|
| `lti_plataformas` | issuer, `client_id`, URL de autorización, token y JWKS, instituto (opcional). Única (issuer, `client_id`) |
| `lti_despliegues` | `deployment_id` de cada plataforma |
| `lti_identidades` | (plataforma, `sub`) a `user_id`. Única |
| `lti_estados` | `state`, `nonce` y el pase de un solo uso: vence, usado |
| `lti_recursos` | actividad de Moodle a tarea y grupo, con las URL de AGS |
| `lti_envios` | cada nota: intento, valor enviado, estado, intentos, último error sin datos personales |

Variables (las carga Mauro, un par de claves distinto por entorno): `LTI_ACTIVO`, `LTI_CLAVE_PRIVADA`, `LTI_CLAVE_ID`, `LTI_CLAVE_PUBLICA_ANTERIOR`.

## Qué se puede empezar sin las seis respuestas

| Cuándo | Ítems | Condición |
|---|---|---|
| Ya (antes del 18/1) | L64-0a, L64-0d | Ninguna. Sin código |
| Desde el 18/1 | L64-1, L64-2, L64-3, L64-4, L64-5 | OK de Mauro a empezar el ADR, y `jose` aprobada (L64-2 y L64-5). Ninguno cambia con las respuestas 3 a 6 |
| Esperan respuesta | L64-6 (punto 2), L64-7 (punto 1), L64-8 (punto 3), L64-9 (punto 4), L64-10 (puntos 5 y 6) | |

L64-1 y L64-4 se escriben con lo recomendado; si el punto 1 o el 2 salen distintos, se agregan columnas a la 095 antes de correrla en producción o cambian los atributos de la cookie, sin rehacerlos.

## Los seis puntos que esperan a Mauro

| Punto | Recomendado (el plan de abajo) | Si sale distinto |
|---|---|---|
| **1. Pestaña nueva** | Sí | **Embebida:** ítem nuevo antes de L64-10: `frame-ancestors` por plataforma dada de alta (hoy es `'none'` fijo en `lib/encabezados-de-seguridad.mjs`), cookie de sesión `SameSite=None; Secure; Partitioned`, `postMessage` de LTI para el `state` donde el navegador bloquea cookies de terceros, y protección contra pedidos cruzados en los POST. Cambian L64-4, L64-6, L64-7 y L64-10 (probar en Safari). Es la respuesta que más trabajo y riesgo agrega |
| **2. No unir cuentas por email** | Sí; la docente vincula la suya | **Unir por email:** el ADR lo descarta (quien administra un Moodle podría entrar a cualquier cuenta). Alternativa aceptable: proponer la unión y confirmarla con el código que llega a ese email. Obliga a recibir y guardar el email (cambia la lista de datos y el punto 5) y agrega la confirmación a L64-6 |
| **3. El alumno LTI ocupa lugar del plan** | Sí | **No ocupa (por instituto):** columna `sin_cupo` en `lti_plataformas` (entra en la 095), L64-8 exime a esos grupos como hoy a los de cursos del instituto, y el admin la marca en L64-3. Los topes de IA siguen. Cuánto se cobra es otra decisión y no está en la tanda |
| **4. A Moodle va la mejor nota** | La mejor | **La última:** L64-9 manda la del intento recién guardado, con `timestamp` para que un reintento viejo no pise a uno nuevo. El resto no cambia. En los dos casos, si la docente corrige, se vuelve a mandar aunque baje |
| **5. Privacidad y acuerdo antes del primer instituto** | Las dos | No cambia código. **Sin acuerdo:** L64-10 solo pide el texto publicado. **Sin texto antes:** no lo recomiendo (nombres de posibles menores); `LTI_ACTIVO` no se prende en producción sin él. Si el texto exige consentimiento en pantalla, se suma a L64-6 |
| **6. Instituto del piloto** | Lo elige Mauro tras la prueba local | No cambia código. Define quién registra la herramienta, la versión de su Moodle (la de L64-0a tiene que ser la misma) y si está cargado como instituto: si no, la plataforma queda sin instituto y no aplica la regla de cursos del instituto de L64-8 |

## Ítems

Orden: 0a y 0d; después 1 y 2 en paralelo; 3, 4, 5, 6, 7, 8, 9, 10. Uno por vez en `auth.ts`, `lib/rutas-publicas.ts` y `app/api/lti/launch/route.ts`.

### L64-0a · Moodle local
- **Archivos:** `docs/lti/moodle-local.md`.
- **Aceptación:** otra persona levanta `moodle-docker` siguiendo la guía, con curso y personas ficticias, con la app y Moodle en nombres de host distintos, y crea una actividad «herramienta externa». Necesita Docker.
- **Verificación:** seguir la guía de cero.

### L64-0d · Textos en borrador
- **Archivos:** `docs/lti/privacidad-borrador.md`, `docs/lti/registro-en-moodle.md`, `docs/lti/acuerdo-borrador.md`.
- **Aceptación:** dicen qué llega de Moodle, qué se guarda y qué no (ADR §1), y cómo se da de baja. No se publican.
- **Verificación:** lectura de Mauro junto con el punto 5.

### L64-1 · Tablas y válvula
- **Archivos:** `scripts/095-lti.sql`, `scripts/run-migration-095.ts`, `lib/lti/activo.ts`, `scripts/anonymize-staging.ts`, `lib/listo-para-el-piloto.ts`, `tests/anonimizacion-staging.test.ts`.
- **Aceptación:** la app arranca igual con la migración y sin ella; borrar una cuenta se lleva sus vínculos; la anonimización cubre `sub` y lo personal. Entra junto con L64-2 (quien usa `activo.ts`).
- **Verificación:** `npx vitest run tests/migrations tests/anonimizacion-staging lib/lti`; el lead la corre con `--env=staging`.

### L64-2 · Claves y JWKS
- **Archivos:** `lib/lti/claves.ts`, `app/api/lti/jwks/route.ts` y su test, `lib/rutas-publicas.ts`, `package.json` (`jose`, lo hace el lead).
- **Aceptación:** publica solo claves públicas, también la anterior si está; 404 sin clave o apagado; con tope de pedidos.
- **Verificación:** `npx vitest run lib/lti app/api/lti tests/rutas tests/limites-rutas-publicas`.

### L64-3 · Alta de la plataforma (admin)
- **Archivos:** `app/admin/lti/page.tsx`, `app/api/admin/lti/plataformas/route.ts` y su test, `lib/lti/plataformas-server.ts`.
- **Aceptación:** un admin carga los datos y ve las URL nuestras para pegar en Moodle; rechaza lo que no sea `https` y el par issuer + `client_id` repetido; quien no es admin recibe 404. Cómo se admite el certificado local de la prueba queda escrito en la guía, sin abrir `http` en producción.
- **Verificación:** `npx vitest run app/api/admin/lti lib/lti` y a mano a 390 y 1280.

### L64-4 · OIDC login
- **Archivos:** `app/api/lti/login/route.ts` y su test, `lib/lti/estados-server.ts`, `lib/rutas-publicas.ts`.
- **Aceptación:** `iss` o `client_id` desconocidos no redirigen; `state` y `nonce` al azar, 5 minutos, `state` además en cookie `SameSite=None; Secure; HttpOnly`; redirige solo a la URL registrada; con tope; limpia lo vencido.
- **Verificación:** `npx vitest run app/api/lti lib/lti tests/rutas`.

### L64-5 · Validación del launch
- **Archivos:** `app/api/lti/launch/route.ts`, `lib/lti/token.ts`, `lib/lti/claims.ts`, `lib/lti/validar.ts`, `tests/lti/plataforma-falsa.ts`.
- **Aceptación:** firma `RS256` contra el JWKS de la plataforma (caché 1 h, hasta 24 h si no responde, `kid` desconocido vuelve a pedir como mucho una vez por minuto); `iss`, `aud`, `azp`, `exp`, `iat`, `deployment_id`, versión, tipo de mensaje y `target_link_uri` propio; `nonce` de un solo uso; la salida de `claims.ts` no tiene email, foto, legajo ni nombre del curso; un fallo muestra un mensaje sin detalle y no crea nada.
- **Verificación:** `npx vitest run lib/lti app/api/lti`, con un caso en rojo por cada regla.

### L64-6 · Sesión y cuenta (espera el punto 2)
- **Archivos:** `auth.ts` (proveedor de pase de un solo uso, 60 s), `lib/lti/cuentas-server.ts`, `app/(app)/lti/vincular/`, «Mi cuenta» (desvincular), `lib/baja-de-cuenta-server.ts`, `lib/textos.ts`.
- **Aceptación:** (`iss`, `sub`) conocido entra a su cuenta; desconocido crea una sin email; nunca une por email; vincular exige entrar a la cuenta y confirmar, y mueve al grupo correcto la membresía sin ocupar dos lugares; al alumno se le ofrece solo antes de tener intentos; reemplaza otra sesión abierta; el rol de una cuenta existente no cambia; la docente sin vincular no ve tareas; sin píxel.
- **Verificación:** `npx vitest run lib/lti` (pase vencido y usado dos veces, dos personas en una computadora, cada cruce de rol) y el recorrido en el Moodle local.

### L64-7 · Elegir la tarea (espera el punto 1)
- **Archivos:** `app/(app)/lti/elegir/`, `app/api/lti/deep-linking/route.ts`, `lib/lti/respuesta.ts`, `lib/textos.ts`.
- **Aceptación:** la docente vinculada ve solo sus tareas y grupos; Moodle crea la actividad (puntaje 10); la respuesta va firmada y devuelve `data` sin cambiar; con el plan vencido no elige nuevas.
- **Verificación:** `npx vitest run lib/lti app/api/lti` (tarea y grupo ajenos, firma contra nuestro JWKS); a 390 y con teclado.

### L64-8 · Entrar a una tarea (espera el punto 3)
- **Archivos:** `app/api/lti/launch/route.ts`, `lib/lti/recursos-server.ts`, la suma al grupo extraída de `app/api/classrooms/join/route.ts` a `lib/` para usar la misma en los dos caminos, `lib/planes-server.ts` si cambia el cupo.
- **Aceptación:** en cada launch, tarea y grupo son de la docente vinculada a ese curso (no alcanza el id de `custom`); suma con las reglas del código; sin lugar, el mismo aviso; quien ya estaba no ocupa otro; en un curso del instituto, venir del Moodle de ese instituto vale como venir por el instituto; tarea vencida o cerrada, como hoy.
- **Verificación:** `npx vitest run lib/lti app/api/classrooms app/api/lti`.

### L64-9 · Mandar la nota (espera el punto 4)
- **Archivos:** `lib/lti/notas-server.ts`, `app/api/quiz/save-result/route.ts` (un enganche), `lib/recalcular-intento-server.ts` (un enganche), el cron de reintento en `app/api/cron/mails-docente/route.ts` (no se agrega cron a `vercel.json`), la vista de la docente («sin enviar», «reenviar»).
- **Aceptación:** token con `private_key_jwt` y alcance `score`; la nota sale de lo guardado en la base, nunca del navegador; si Moodle falla, el intento se guarda igual y queda pendiente; se manda de nuevo cuando la docente corrige, quita una pregunta o revisa una corta, aunque baje; respuestas sin corregir salen con `gradingProgress` pendiente; sin AGS no hace nada; guardar no espera a Moodle.
- **Verificación:** `npx vitest run lib/lti app/api/quiz lib/correcciones lib/cortas-revisadas`.

### L64-10 · Recorrido completo y revisión (espera los puntos 5 y 6)
- **Archivos:** `docs/lti/recorrido.md`.
- **Aceptación:** docente y alumno de punta a punta en una vista previa con `https` contra el Moodle de prueba, incluido un navegador que bloquee cookies de terceros; revisión de seguridad de L64-4 a L64-6 por alguien que no los escribió; privacidad publicada antes de prender en producción.
- **Verificación:** el recorrido anotado paso a paso.

## Textos en borrador (Borrador L64)

Todavía no van en `lib/textos.ts`: `tests/textos-sin-uso` no admite claves sin uso. Cada ítem pasa los suyos cuando escriba la pantalla. No incluye textos legales ni de privacidad.

| Clave sugerida | Ítem | Cuándo se ve | Texto |
|---|---|---|---|
| `LTI.error.titulo` | 5 | El launch no pasa la validación | No pudimos entrar desde Moodle |
| `LTI.error.detalle` | 5 | Debajo, sin decir qué falló | Volvé a Moodle y abrí la actividad de nuevo. Si sigue igual, avisale a tu docente. |
| `LTI.sinVincular.titulo` | 6 | Docente sin cuenta vinculada | Vinculá tu cuenta de MaestrIA |
| `LTI.sinVincular.detalle` | 6 | Debajo | Tus tareas están en tu cuenta. Entrá una vez y desde Moodle vas a poder elegirlas. |
| `LTI.sinVincular.boton` | 6 | Botón principal | Entrar y vincular |
| `LTI.yaTengoCuenta.boton` | 6 | Primer ingreso de un alumno, antes de tener intentos | Ya tengo cuenta en MaestrIA |
| `LTI.yaTengoCuenta.seguir` | 6 | Al lado | Seguir sin vincular |
| `LTI.confirmar.titulo` | 6 | Después de entrar a la cuenta | ¿Vinculás esta cuenta con Moodle? |
| `LTI.confirmar.detalle` | 6 | Debajo | La próxima vez que abras una actividad desde Moodle vas a entrar con esta cuenta. |
| `LTI.confirmar.boton` | 6 | Botón principal | Vincular |
| `LTI.vinculada` | 6 | Aviso al terminar | Cuenta vinculada. |
| `LTI.cuenta.titulo` | 6 | «Mi cuenta» | Moodle |
| `LTI.cuenta.desvincular` | 6 | Botón en «Mi cuenta» | Desvincular |
| `LTI.cuenta.desvinculada` | 6 | Aviso al terminar | Ya no está vinculada con Moodle. |
| `LTI.rol.alumnoComoDocente` | 6 | Una cuenta de alumno llega como docente en Moodle | Esta cuenta es de alumno, así que desde acá no podés elegir tareas. |
| `LTI.rol.vistaPrevia` | 6 | Una cuenta docente llega como alumno | Estás viendo la tarea como la ve un alumno. Lo que respondas no se guarda. |
| `LTI.sinNombre` | 6 | Moodle no manda el nombre | Alumno sin nombre |
| `LTI.elegir.titulo` | 7 | Elegir qué se pone en el curso | Elegí la tarea para este curso |
| `LTI.elegir.grupo` | 7 | Selector | Grupo |
| `LTI.elegir.boton` | 7 | Botón principal | Poner en Moodle |
| `LTI.elegir.sinTareas` | 7 | Sin tareas para elegir | Todavía no tenés tareas. Creá una en MaestrIA y volvé a abrir esta pantalla. |
| `LTI.elegir.planVencido` | 7 | Con el plan vencido | Tu plan venció: las tareas que ya están en Moodle siguen abriendo, pero no podés poner nuevas. |
| `LTI.tareaNoEsta` | 8 | La tarea se borró o no es de quien da el curso | Esta actividad ya no tiene una tarea. Avisale a tu docente. |
| `LTI.notas.sinEnviar` | 9 | Vista de la docente | Sin enviar a Moodle |
| `LTI.notas.reenviar` | 9 | Botón | Reenviar |
| `LTI.notas.reenviada` | 9 | Aviso al terminar | Nota enviada a Moodle. |
| `LTI.notas.fallo` | 9 | Si vuelve a fallar | Moodle no respondió. La nota quedó guardada acá y podés reenviarla. |

Sin lugar en el plan y tarea vencida o cerrada usan los textos que ya existen (ADR §3 y L64-8). `LTI.rol.vistaPrevia` hay que confirmarlo en L64-6 contra lo que hace hoy la vista previa.

## Cambios respecto del borrador

1. La migración pasa a tener número (095) e incluye el pase de un solo uso.
2. La nota se vuelve a mandar cuando la docente corrige, aunque baje. El borrador decía que con «la mejor» no se mandaba una peor, y dejaba en Moodle una nota que ya no vale.
3. Vincular una cuenta tiene que mover la membresía del grupo sin contar dos lugares.
4. El CSV de notas ya existe.

## Fuera de la primera versión

Embeberse en el curso, la lista del curso (NRPS), el registro dinámico, juntar el historial de dos cuentas y otras plataformas que no sean Moodle.
