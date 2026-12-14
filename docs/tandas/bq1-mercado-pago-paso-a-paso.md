# BQ1 · Pagos de prueba con Mercado Pago: paso a paso para Mauro

Para correr el pago de punta a punta en **staging** con credenciales de prueba (`TEST-`), sin plata real. Hoy staging no las tiene, así que BQ1 está **[BLOQUEADO]**; las fallas (rechazado, pendiente, repetido, firma, monto) ya están cubiertas con tests simulados (`app/api/pagos/mercadopago/route.fallas.test.ts`, `lib/mercadopago.test.ts`, `app/(publica)/precios/gracias/page.test.tsx`).

Los enlaces son del panel de Mercado Pago Argentina; si cambiaron el menú, buscá «Tus integraciones» en https://www.mercadopago.com.ar/developers/panel/app.

## 1. La aplicación y el token de prueba
1. Entrá a https://www.mercadopago.com.ar/developers/panel/app con tu cuenta vendedora y elegí la aplicación de MaestrIA (o «Crear aplicación» → producto **Checkout Pro**).
2. En el menú de la aplicación: **Credenciales de prueba**. Copiá el **Access Token de prueba**: empieza con `TEST-`. (La app lo reconoce por ese prefijo y manda al comprador al link *sandbox*: `esDePrueba` en `lib/mercadopago.ts`.)
3. No uses el token de producción (`APP_USR-…`) en staging.

## 2. Los usuarios de prueba (vendedor y comprador)
1. En la misma aplicación: **Cuentas de prueba** → «Crear cuenta de prueba» **dos veces**: una **Vendedor** y una **Comprador** (país Argentina, con saldo/dinero ficticio si lo pide). Guardá usuario y contraseña de cada una en tu gestor de contraseñas, no en el repo.
2. El pago se hace entrando con la cuenta **Comprador** de prueba en la ventana de Mercado Pago. El token `TEST-` tiene que ser el de la aplicación asociada a la cuenta **Vendedor** de prueba.
3. Tarjetas de prueba (Argentina) y cómo forzar cada resultado: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards. Se elige el resultado con el **nombre del titular**: `APRO` = aprobado, `OTHE` = rechazado por error general, `CONT` = pendiente de pago. Documento `12345678`, vencimiento futuro, código de seguridad `123`.

## 3. Cargar las variables en `.env.staging.local`
Editalo vos (no lo leo ni lo toco desde el equipo). Agregá:
```
MERCADOPAGO_ACCESS_TOKEN=TEST-…        # el de la sección 1
MERCADOPAGO_WEBHOOK_SECRET=…           # la «clave secreta» de la sección 4
```
Y verificá que estén los precios, que si no el resumen no muestra cobro: `MAESTRIA_PRECIO_PASE_ALUMNO`, `MAESTRIA_PRECIO_MENSUAL_BLOQUE`, `MAESTRIA_PRECIO_AULA_CURSO` (los de `lib/pagos.ts`; no se cambian precios ni planes en esta tanda). Reiniciá `npm run dev:staging` después de editar el archivo.

## 4. Exponer el webhook (túnel) y registrar la clave
Mercado Pago tiene que poder llamar a `POST /api/pagos/mercadopago` desde internet, y `localhost` no le sirve.
1. Con el servidor de staging corriendo en `:3000`, abrí un túnel. Opción sin cuenta: `cloudflared tunnel --url http://localhost:3000` (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/). Alternativa: `ngrok http 3000` (https://ngrok.com/download). Te da una URL `https://algo.trycloudflare.com`.
2. **Entrá a la app por esa URL del túnel**, no por `localhost`. El checkout arma la `notification_url` y las `back_urls` con el origen de la petición (`new URL(req.url).origin` en `app/api/pagos/checkout/route.ts`): si lo abrís por `localhost`, Mercado Pago no tiene a dónde avisar y el pago queda sin acreditar.
3. En el panel de la aplicación: **Webhooks** → **Configurar notificaciones** → modo **Pruebas**. URL: `https://algo.trycloudflare.com/api/pagos/mercadopago`. Evento: **Pagos** (`payment`). Guardá.
4. El panel muestra la **clave secreta** de ese webhook: copiala a `MERCADOPAGO_WEBHOOK_SECRET` (sección 3) y reiniciá el servidor. Sin esa clave, o si no coincide, el webhook responde 401 y no acredita nada.
5. El túnel gratuito cambia de URL cada vez: si lo cerrás, repetí 3 y 4 con la URL nueva (la clave secreta no cambia).

## 5. La corrida (lo que se verifica)
Con una cuenta de staging (no real; `npm run dev:staging` con `/sign-in/dev`):
- **Pase del alumno:** con código del 50 % y sin código; y el caso en que paga un adulto.
- **Plan docente:** de 2 alumnos gratis a un plan pago; la renovación y el vencimiento (se simulan moviendo `plan_vence_el`).
- En cada pago: el estado de la fila en `pagos` (`aprobado`), lo que ve la persona en `/precios/gracias?pago=N`, el hito `primer_pago` (una sola vez) y que el mail, si hubiera, vaya solo a `delivered@resend.dev`. Hoy el camino del pago **no manda mails**.
- Las fallas con la tarjeta `OTHE` (rechazado) y `CONT` (pendiente → después aprobado desde el panel de pruebas).

Si el token de prueba no alcanza o falla el túnel, queda `scripts/qa/simular-pago.ts`, que simula el webhook contra staging sin Mercado Pago (no verifica la firma real ni el link sandbox).

## 6. Al terminar
Sacá el token y la clave de `.env.staging.local` si no los vas a usar, y cerrá el túnel. Nada de esto va a Vercel ni a producción.
