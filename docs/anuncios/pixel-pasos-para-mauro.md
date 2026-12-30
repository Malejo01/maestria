# Píxel y API de conversiones: pasos para Mauro

**No verifiqué nada en la interfaz de Meta.** No hay cuenta ni acceso; los nombres de menús de Meta de abajo son de memoria y Meta los cambia seguido. Lo que sí está probado es el lado de MaestrIA (variables, qué se manda y cuándo). Cuando un paso diga «buscá», es porque no pude mirar la pantalla.

## Qué hace MaestrIA con el píxel (decisión C16)

El píxel del navegador es solo para quien viene del **embudo de docentes**. Nunca para un alumno, que puede ser menor.

| Pantalla | Carga el píxel si… |
|---|---|
| `/profes` | no hay sesión, o la sesión es de docente. Nunca con sesión de alumno ni de invitado |
| `/sign-in` | no hay sesión y la URL trae `?origen=profes` o el origen de un anuncio (`origen=meta`, una campaña `AD-…` o un `utm_source` de Meta). El botón «Empezar» de `/profes` lo agrega solo |
| `/precios` | la URL trae `?para=profes` (el link «Ver precios» de `/profes` lo agrega solo), y no hay sesión de alumno ni de invitado |

En `/sign-in` y `/precios` la decisión mira **solo la URL**, nunca la cookie de origen: un alumno en un dispositivo compartido que alguna vez vio el anuncio no carga el píxel.

Además, **siempre** hace falta que la persona haya aceptado las cookies (aviso propio). Sin aceptar, no sale ninguna request a Meta. La regla vive en `lib/pixel-guardia.ts` y la fijan los tests.

La API de conversiones (servidor) manda `CompleteRegistration`, `StartTrial` y `Purchase` solo de **docentes** que aceptaron las cookies; nunca de alumnos, invitados ni admins (hay un test que lo fija también para un `Purchase` pagado por un alumno).

Detalle de `/profes`: es estática y no ve la sesión. El proxy deja una cookie legible `maestria_sin_pixel=1` cuando ve a un alumno o a un invitado, y el componente del píxel no dibuja nada mientras exista. Un docente que entra la borra.

## 1. Sacar el id del píxel

1. Entrá al Business Manager (business.facebook.com) con la cuenta que va a pagar los anuncios.
2. Buscá **Administrador de eventos** (Events Manager) en el menú. *No verificado: puede estar bajo «Todas las herramientas».*
3. Si no hay un conjunto de datos (dataset), **Conectar orígenes de datos → Web → Meta Pixel**, ponele un nombre (por ejemplo «MaestrIA») y creá. *No verificado.*
4. En **Configuración** del conjunto de datos aparece el **ID del conjunto de datos / del píxel**: un número de 15 o 16 dígitos. Ese es `META_PIXEL_ID`.
5. No uses ningún asistente que te pida pegar un código en el sitio: MaestrIA ya lo carga sola. Tampoco actives la «configuración automática avanzada» ni la «detección automática de eventos» sin hablarlo: mandarían datos que no controlamos.

## 2. Sacar el token de la API de conversiones

1. En el mismo conjunto de datos, **Configuración → API de conversiones → Generar token de acceso** (o «Configurar manualmente»). *No verificado.*
2. Copialo ya: Meta lo muestra una vez. Es `META_CAPI_TOKEN`. Es un secreto: no lo pegues en chats, ni en el repo, ni en un documento.

## 3. Variables en Vercel (proyecto de producción)

| Variable | Valor | Para qué |
|---|---|---|
| `META_PIXEL_ID` | el número del paso 1 (solo dígitos) | prende el píxel del navegador y el aviso de cookies |
| `META_CAPI_TOKEN` | el token del paso 2 | prende la API de conversiones (sin las dos, no manda nada) |
| `META_TEST_EVENT_CODE` | el código de «Probar eventos» (paso 4) | **solo mientras probás**; sacala después |

- Cargalas en Vercel → Settings → Environment Variables, solo en **Production** (las de Preview quedan vacías: ahí no hay anuncios).
- **Redeploy** después de cargarlas: `/profes` es estática y toma `META_PIXEL_ID` al construirse.
- Antes de prender en producción: aprobar el texto de privacidad (`docs/legal/privacidad-meta-borrador.md`). Se muestra en `/privacidad` solo cuando `META_PIXEL_ID` está cargado.
- Para apagar todo: borrá `META_PIXEL_ID` (y `META_CAPI_TOKEN`) y hacé Redeploy.

## 4. «Probar eventos»

1. En el Administrador de eventos, abrí la pestaña **Probar eventos** (Test events). *No verificado: el nombre puede variar.*
2. Copiá el **código de prueba** (algo como `TEST12345`) y cargalo como `META_TEST_EVENT_CODE` en Vercel; Redeploy.
3. Del lado del navegador: la pestaña te deja poner la URL de tu sitio y abre una ventana. Entrá a `https://maestria-edu.vercel.app/profes?origen=meta&ref=AD-prueba`, **aceptá las cookies** y tiene que aparecer `PageView`. En `/precios?para=profes` aparecen `PageView` y `ViewContent`.
4. Del lado del servidor: registrate como docente con una cuenta tuya de prueba (aceptando las cookies) y activá una materia; deberían aparecer `CompleteRegistration` y `StartTrial`. `Purchase` solo si hacés un pago real o de prueba de Mercado Pago como docente.
5. Si abrís la misma URL **sin** aceptar las cookies, o con una sesión de alumno o de invitado, no tiene que aparecer nada. Si aparece, avisá antes de gastar un peso.
6. Terminadas las pruebas: borrá `META_TEST_EVENT_CODE` y Redeploy.

## Cómo lo probé yo (sin Meta)

- Tests unitarios por página × sesión (sin sesión, alumno, invitado, docente) × origen: `lib/pixel-guardia.test.ts`, `lib/pixel-visitante.test.ts`, `tests/aw3-pixel-solo-en-tres-paginas.test.ts`, `components/publico/pixel-de-meta.test.tsx`; y que la API de conversiones no manda `Purchase` si paga un alumno: `lib/meta-capi-hitos.test.ts`.
- e2e con la red interceptada (`e2e/bu1-pixel.spec.ts`): toda request a `facebook.com` o `facebook.net` se contesta con un script vacío y se cuenta; nada llega a Meta. Necesita un servidor con un `META_PIXEL_ID` ficticio:

```
META_PIXEL_ID=1234567890 npm run dev:staging -- --port 3100
E2E_META_PIXEL_ID=1234567890 E2E_BASE=http://localhost:3100 npx playwright test e2e/bu1-pixel.spec.ts
```

## Lo que NO está verificado

- Nombres, ubicaciones y pasos de la interfaz de Meta (todo lo marcado arriba).
- Que Meta acepte los eventos del servidor tal como los armamos (versión `v21.0` de la API, email hasheado con SHA-256): hasta ahora solo hay tests con la red simulada. «Probar eventos» es el primer contacto real.
- Que el navegador de un docente real cargue el píxel con `/profes` en producción (necesita el Redeploy).
- La política de contenido de Meta para anuncios dirigidos a docentes: no la revisé.
