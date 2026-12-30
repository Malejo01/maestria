# M3 · MaestrIA dentro de Moodle con LTI 1.3

Fecha: 30/12/2026. **Estado: propuesto.** No hay código escrito. Sale de M3 en [despues-de-l48](../tandas/despues-de-l48-2026-12-29.md). Lo que decide Mauro está al final.

## Contexto
- M3 pide una «herramienta externa» de Moodle: entrar sin otra cuenta (OIDC login + launch), elegir la tarea (Deep Linking) y devolver la nota al libro de calificaciones (AGS). La exportación a GIFT y XML sigue igual.
- Hoy se entra con Google, con un código por email o como invitado. Quien mira un pedido sale de `getViewer()` (`lib/auth-session.ts`). `users.email` admite vacío desde la 015.
- Hoy ninguna página se puede embeber: `frame-ancestors 'none'` y `X-Frame-Options: DENY` (`lib/encabezados-de-seguridad.mjs`).
- Muchos alumnos pueden ser menores.

## Opciones

### 1. Dónde se abre
| | Qué es | A favor | En contra |
|---|---|---|---|
| **A (recomendada)** | En una pestaña nueva (en Moodle, «contenedor de inicio: ventana nueva») | No se tocan los encabezados contra el embebido. La sesión es una cookie normal | La persona ve que salió de Moodle |
| B | Embebida en el curso (iframe) | Se ve integrado | Hay que abrir `frame-ancestors` por plataforma, las cookies pasan a ser de terceros (Safari y otros las bloquean) y hace falta el mecanismo de `postMessage` de LTI |

### 2. Qué cuenta usa la persona
| | Qué es | A favor | En contra |
|---|---|---|---|
| **A (recomendada)** | Identidad LTI propia (`iss` + `sub`), que se une a una cuenta existente solo si la persona entra a esa cuenta y confirma | Nadie toma una cuenta ajena por un email mal cargado en Moodle | Un paso más para quien ya tenía cuenta |
| B | Unir sola por email | Sin pasos | Quien administra un Moodle podría entrar a la cuenta de cualquiera con ponerle su email. **Se descarta** |

### 3. Planes y cupos
| | Qué es | A favor | En contra |
|---|---|---|---|
| **A (recomendada)** | Las mismas reglas que entrar con el código del grupo | Una sola regla, nada nuevo que cobrar | Un curso grande necesita el plan que corresponda |
| B | Licencia por instituto: por LTI no hay cupo | Más fácil de vender a un instituto | Es un producto y un precio que hoy no existen (Mauro, 21/12: en 2027 el instituto no paga) |

## Decisión propuesta

### 1. Datos de la persona
**Se guardan:**
- `iss` (la plataforma), `sub` (el id opaco de la persona en ella) y `deployment_id`;
- el rol LTI reducido a `docente` o `alumno`;
- el nombre, **solo si viene** (`name`, o `given_name` y `family_name`). Sin nombre se muestra «Alumno sin nombre» y la persona lo puede escribir;
- el id del curso (`context.id`) y de la actividad (`resource_link.id`), y las URL de AGS de esa actividad;
- para la nota, lo que ya se guarda de un intento.

**No se guardan:** el email, la foto, el legajo (`lis.person_sourcedid`), los roles completos, el nombre del curso, los parámetros propios que no usamos ni el `id_token`. No se loguea ningún token ni claim de la persona. No se pide la lista del curso (NRPS).

### 2. La cuenta
- Primer ingreso: se busca (`iss`, `sub`). Si no está, se crea una fila en `users` sin email, con el rol del launch, y su vínculo en `lti_identidades`.
- La sesión es la de Auth.js, con un proveedor propio que acepta un **pase de un solo uso** (vence en 60 segundos) emitido por la ruta del launch después de validar todo. Así `proxy.ts` y `getViewer()` no cambian. Si el navegador tenía otra sesión (computadora compartida), se reemplaza; nunca se unen.
- **Alumno:** puede seguir sin más. En el primer ingreso se le ofrece «Ya tengo cuenta en MaestrIA»: entra con Google o email, confirma, y el vínculo pasa a esa cuenta. Se ofrece **antes** de que haya intentos; en la primera versión no se juntan historiales.
- **Docente:** para elegir tareas tiene que vincular su cuenta (sus tareas están ahí). Sin vincular ve cómo hacerlo y nada más.
- El rol de una cuenta existente **no cambia** por LTI. Una cuenta de alumno que llega como `Instructor` ve un aviso; una de docente que llega como `Learner` entra en vista previa.
- Desvincular desde «Mi cuenta» borra la fila de `lti_identidades`. Borrar la cuenta se lleva sus vínculos.

### 3. Planes y cupos
- **Alumno:** el launch de una tarea lo suma al grupo que la docente eligió, con la misma función que el código (`motivoSinLugarEnElGrupo`): ocupa un lugar del plan como cualquiera. Sin lugar, lee el mismo aviso y no se suma. Quien ya estaba no ocupa otro.
- En el grupo de un curso del instituto (K9), entrar desde el Moodle que ese instituto registró cuenta como venir por el instituto.
- **Docente:** su plan es el de su cuenta. LTI no arranca pruebas, no regala ni quita nada. Con el plan vencido no puede elegir tareas nuevas; las ya puestas en el curso siguen abriendo, como hoy sus grupos.
- Las respuestas cortas que corrige la IA cuentan en los topes de siempre.
- A quien entra por LTI nunca se le carga el píxel (C16).

### 4. Seguridad
- **Alta de la plataforma:** la hace un admin a mano (issuer, `client_id`, URL de autorización, de token y de JWKS, `deployment_id`). Sin registro dinámico. Solo URL `https` cargadas ahí: nunca se usa una URL que venga en el pedido (evita SSRF).
- **OIDC login:** se comprueba que `iss` y `client_id` estén dados de alta. Se crean `state` y `nonce` al azar, se guardan en la base con vencimiento de 5 minutos y el `state` va además en una cookie `SameSite=None; Secure; HttpOnly` de esa vida (el launch es un POST desde otro sitio: una cookie `Lax` no viaja). El redirect es a la URL de autorización registrada.
- **Launch:** el `state` del formulario tiene que coincidir con la cookie y con la base. El `nonce` se gasta con un `UPDATE ... WHERE usado_el IS NULL RETURNING`: **un solo uso**.
- **`id_token`:** firma solo `RS256` contra el JWKS de la plataforma; `iss` exacto; `aud` contiene nuestro `client_id`, y si trae más de uno, `azp` tiene que ser el nuestro; `exp` sin vencer e `iat` de menos de 5 minutos, con 60 segundos de tolerancia; `deployment_id` registrado; versión `1.3.0`; `message_type` esperado; `target_link_uri` de nuestro origen (sin redirect abierto).
- **JWKS de la plataforma:** caché de 1 hora por plataforma. Con un `kid` desconocido se vuelve a pedir, como mucho una vez por minuto (así rota sus claves sin avisar). Si no responde, se usa lo cacheado hasta 24 horas; sin caché, no se entra.
- **Nuestras claves:** un par RSA en variables de entorno (`LTI_CLAVE_PRIVADA`, `LTI_CLAVE_ID`), uno distinto por entorno, **nunca en el repo ni en la base**. La pública se publica en `/api/lti/jwks`. Para rotar, el JWKS publica además la anterior (`LTI_CLAVE_PUBLICA_ANTERIOR`) durante unos días.
- Las tres rutas que llama la plataforma (login, launch, JWKS) van en `lib/rutas-publicas.ts`, con tope de pedidos.
- Se necesita una biblioteca de JWT/JWKS como dependencia directa (`jose`, que hoy llega a través de `next-auth`): hay que aprobarla.

### 5. Elegir la tarea (Deep Linking)
- La docente, ya vinculada, abre «Seleccionar contenido» en Moodle. Ve sus tareas y sus grupos, elige una tarea y el grupo.
- Se responde con un JWT firmado por nosotros (`LtiDeepLinkingResponse`), con un `ltiResourceLink` (título, puntaje máximo 10 y un id propio en `custom`) y el `data` que mandó la plataforma, sin cambiarlo.
- El id de `custom` no alcanza para autorizar: en cada launch se comprueba que la tarea y el grupo sean de la docente vinculada a ese curso.

### 6. Devolver la nota (AGS)
- Token por `client_credentials` con `private_key_jwt`, con los alcances mínimos: `score` (y `lineitem` solo si hay que crear la columna).
- Al guardar un resultado de una tarea que vino de LTI se manda el puntaje sobre 10 (`scoreGiven`, `scoreMaximum`, `activityProgress`, `gradingProgress`, `userId` = `sub`).
- Si falla, queda pendiente y se reintenta; la docente ve «sin enviar» y puede reenviar. El intento del alumno se guarda igual: **la nota nunca se pierde por Moodle**.

### 7. Tablas y válvulas
Migración nueva: se pide un número cuando Mauro apruebe (**no se reserva todavía**; la 094 ya la usó el rótulo de invitaciones, L62-6, así que será la siguiente libre). La corre Claude, primero en staging.

| Tabla | Para qué |
|---|---|
| `lti_plataformas` | Una fila por registro: issuer, `client_id`, las tres URL, instituto. Único (issuer, `client_id`) |
| `lti_despliegues` | Los `deployment_id` de cada plataforma |
| `lti_identidades` | (plataforma, `sub`) → `user_id`. Única |
| `lti_estados` | `state`, `nonce`, vence, usado. Se limpia lo vencido |
| `lti_recursos` | actividad de Moodle → tarea y grupo, con las URL de AGS |
| `lti_envios` | cada nota: intento, estado, cuándo, último error sin datos personales |

**Válvulas:** sin esa migración, sin las claves o sin `LTI_ACTIVO=1`, las rutas `/api/lti/*` responden 404, no aparece ningún botón y todo lo demás funciona igual que hoy. Si el envío de notas falla, resolver y guardar no cambia.

### 8. Cómo se prueba
- **Un Moodle en Docker local** (`moodle-docker`), con cursos y personas ficticias. **Nunca uno real de un instituto.**
- La app y el Moodle con nombres de host distintos (no dos puertos de `localhost`, que el navegador considera el mismo sitio): si no, el problema de las cookies no aparece.
- Tests con una plataforma falsa que firma sus propios tokens: cada validación del punto 4 con su caso en rojo (firma, `aud`, `azp`, vencido, `nonce` repetido, `state` ajeno, despliegue desconocido), rotación de claves, y el envío de nota que falla y se reintenta.
- Antes de un instituto: el recorrido entero en una vista previa con `https` contra el Moodle de prueba.

## Fuera de la primera versión
- Embeberse en el curso (iframe).
- La lista del curso (NRPS) y la sincronización de grupos.
- El registro dinámico y que un instituto se dé de alta solo.
- Juntar el historial de dos cuentas.
- Otras plataformas que no sean Moodle, aunque el estándar sea el mismo.
- Exportar notas a CSV (está en M3, pero no depende de LTI: va como ítem aparte).

## Consecuencias
- Un tercer camino de ingreso para cuidar, y cuentas sin email: no reciben mails ni se pueden recuperar fuera de Moodle.
- Cada instituto necesita que alguien con permisos en su Moodle registre la herramienta, y que un admin nuestro cargue los datos.
- Guardar el nombre de posibles menores que no lo escribieron ellos: hay que sumarlo al texto de privacidad antes de prenderlo.

## Cómo se vuelve atrás
Sacar `LTI_ACTIVO` apaga todo. Las tablas quedan sin uso. Las cuentas vinculadas siguen entrando como siempre; las creadas por LTI sin email quedan sin ingreso hasta que se vuelva a prender.

## Qué decide Mauro
1. Pestaña nueva o embebida. **Recomendado: pestaña nueva.**
2. Que las cuentas no se unan por email, y que la docente tenga que vincular la suya. **Recomendado: sí.**
3. Que el alumno por LTI ocupe lugar del plan como cualquiera. **Recomendado: sí.** Si quiere vender por instituto, es otra decisión y otro precio.
4. Qué nota va a Moodle con varios intentos: **la mejor (recomendada)** o la última.
5. El texto de privacidad para lo que llega de Moodle, y si hace falta un acuerdo escrito con cada instituto. **Recomendado: las dos cosas antes del primero.**
6. Con qué instituto se hace el piloto, una vez que pase la prueba local.
