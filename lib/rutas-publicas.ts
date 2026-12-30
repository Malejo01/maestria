/**
 * Las rutas que el middleware (proxy.ts) deja pasar sin sesión. "Pública" acá
 * significa "el middleware no rebota al ingreso": cada ruta decide por su
 * cuenta qué muestra (un invitado con cookie no es una sesión de NextAuth).
 *
 * Vive fuera de proxy.ts para poder testearla sin levantar Auth.js.
 */
export const RUTAS_PUBLICAS = [
  '/',
  '/sign-in',
  '/sign-up',
  '/precios',             // G5: lo que Mauro le manda a un cliente por WhatsApp
  '/profes',              // AA3: la página del anuncio de Meta
  '/alumnos',             // L61-2: la del anuncio para quien se prepara solo
  '/institutos',          // L61-3: la de los directivos
  '/cursos',              // L61-4: la de quien da clases en un curso
  '/terminos',            // Legales: los linkea la pantalla de ingreso, y Google
  '/privacidad',          //   pide la política de privacidad pública
  '/api/auth',            // NextAuth's own routes
  '/api/ingreso',         // AH1: pedir el código de ingreso por email (no hay sesión todavía)
  '/api/generate-quiz',   // Guests generate inside an aula
  '/api/explain-error',   // Explicación del error tras responder mal
  '/aula',                // Join-by-code page
  '/aulas',               // "Mis aulas"
  '/history',             // BE2: «Mi progreso»; el invitado entra sin cuenta (la página resuelve quién mira y manda al ingreso a quien no es nadie)
  '/api/classrooms',      // Join endpoint
  '/api/student',         // Student-side aula endpoints
  '/api/quiz/save-result',      // Guests submit attempts too
  '/api/quiz/grade-short-answer',
  '/api/quiz/pista',      // AS7a: el invitado también pide pista en una tarea (la ruta valida con getViewer() y limita con guardAiCall)
  '/api/quiz/revancha',   // Se dispara desde la pantalla de resultados
  '/api/feedback',        // Reportar un problema (el invitado también reporta)
  '/api/avisos',          // P3: la campanita del alumno (el invitado también la tiene)
  '/reportes',            // P3: "Tu reporte se resolvió" (también para el invitado)
  '/monitoring',          // Túnel de Sentry (tunnelRoute en next.config.mjs)
  '/api/pagos/mercadopago', // C2: el webhook de Mercado Pago (valida la firma él mismo)
  '/informe',             // V4: el informe del alumno para la familia (sólo lectura, con el token del link)
  '/sitemap.xml',         // V5: para los buscadores
  '/robots.txt',
  '/opengraph-image',     // V5: la imagen para compartir el link
  '/twitter-image',       // BF1: la tarjeta de Twitter de la portada
  '/preparar',            // BI4: el link que el instituto le pasa al alumno (sin cuenta muestra la entrada; con cuenta lo manda al programa)
  '/i',                   // BV3: la portada de un instituto (`/i/<slug>`), sin cuenta; la 404 de siempre si el portal está apagado
  '/api/i',               // BV4: entrar con el nombre, armar la materia y salir (cada ruta resuelve quién mira)
  '/autodidacta',         // BV3: el invitado del portal practica acá; el layout de servidor manda al ingreso a quien no es nadie
  '/api/autodidacta',     // BV3: cada ruta decide por su cuenta (el invitado solo pasa en las cuatro del modo portal)
  '/probar',              // AG8: «Probá cómo es», el cuestionario de muestra sin cuenta (fijo, sin IA)
  '/ayuda',               // V6: el centro de ayuda (sirve antes de registrarse)
  '/sin-conexion',        // X4: la página que muestra el service worker sin internet
  '/icono-pwa',           // X4: los íconos de la app instalada
  '/api/cron',            // Y2: el cron de Vercel (cada ruta exige su secreto)
  '/cuenta-borrada',        // EQE2.2: se llega sin sesión, después de borrar la cuenta
  '/novedades',           // Y3: lo nuevo de MaestrIA (sirve antes de registrarse)
  '/avisos-mail/baja',    // AI1: «No quiero recibir estos mails» (lo autoriza el token firmado del link)
  '/api/avisos-mail/baja', // AI1: el one-click de List-Unsubscribe-Post (mismo token)
] as const

/**
 * L62-7 · Las pantallas que sin sesión mandan al ingreso. Fuera de acá (y de las públicas), sin sesión es 404: ante una
 * dirección mal escrita no tiene sentido pedir que entre. Una ruta protegida que falte acá queda cerrada igual (404);
 * tests/rutas-publicas-o-protegidas.test.ts exige que cada pantalla esté en una de las dos listas.
 */
export const PREFIJOS_PROTEGIDOS = ['/teacher', '/cuenta', '/admin', '/practicar', '/tips'] as const

/** `pathname` normalizado (`rutaNormalizada`): sin `//`, `%xx` ni mayúsculas. */
export function esRutaProtegida(pathname: string): boolean {
  return PREFIJOS_PROTEGIDOS.some((ruta) => pathname === ruta || pathname.startsWith(ruta + '/'))
}

export function esRutaPublica(pathname: string): boolean {
  // L62-7: la portada es exacta. Como prefijo, «/» + «/» volvía pública cualquier ruta que empezara con `//`.
  return RUTAS_PUBLICAS.some((ruta) => pathname === ruta || (ruta !== '/' && pathname.startsWith(ruta + '/')))
}

/**
 * BJ5: las rutas de `/api` que pasan sin sesión de NextAuth (el invitado lleva
 * una cookie firmada; los webhooks y el cron se autentican solos). Cualquier
 * otra `/api/*` sin sesión responde 401 `sesion_vencida` (el servidor lo manda así; en el navegador el `fetch` envuelto
 * lo reescribe a `{ error: texto, codigo: 'sesion_vencida' }`, ver lib/sesion-vencida.ts). El test de
 * rutas-publicas.test.ts las lista una por una.
 */
export const RUTAS_PUBLICAS_DE_API = RUTAS_PUBLICAS.filter((ruta) => ruta.startsWith('/api/'))

export function esRutaDeApi(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/')
}
