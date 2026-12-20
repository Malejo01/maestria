/**
 * Filtrado de datos personales antes de que un evento salga hacia Sentry.
 *
 * El caso que obliga a esto: un alumno entra a un aula como invitado tipeando
 * sólo su nombre. Ese nombre viaja en el body de `/api/classrooms/join`, queda
 * en `displayName` y reaparece en cualquier stack trace que serialice la
 * request. Son chicos, muchos de primaria, sin cuenta ni consentimiento — su
 * nombre no tiene por qué terminar en un servicio de terceros para que
 * nosotros veamos un error de parseo.
 *
 * El módulo es puro y sin dependencias del SDK justamente para poder testearlo:
 * un filtro de PII que nadie verifica es un filtro que no existe.
 */

export const REDACTED = '[Filtrado]'

/**
 * Claves cuyo valor se reemplaza siempre, sin importar dónde aparezcan. Se
 * comparan en minúsculas y sin guiones bajos, así `display_name`, `displayName`
 * y `DisplayName` caen todas en la misma entrada.
 */
const SENSITIVE_KEYS = new Set([
  'name',
  'displayname',
  'studentname',
  'guestname',
  'nombre',
  'apellido',
  'fullname',
  'email',
  'mail',
  'correo',
  // No son nombres, pero filtrarlos cuesta lo mismo y evita que un token o un
  // código de aula queden legibles en el panel de errores.
  'password',
  'token',
  'authorization',
  'cookie',
  'joincode',
  'codigo',
  // BA4 · Lo que un error de IA puede arrastrar: el contenido pedagógico y los cuerpos de los pedidos.
  // Respuestas del alumno y claves.
  'respuesta',
  'respuestas',
  'answer',
  'answers',
  'selectedanswer',
  'correctanswer',
  'useranswer',
  'studentanswer',
  'answerpayload',
  'respuestacorrecta',
  // Contenido de las preguntas y de los pedidos a la IA.
  'question',
  'questions',
  'pregunta',
  'preguntas',
  'enunciado',
  'options',
  'opciones',
  'explanation',
  'explicacion',
  'prompt',
  'system',
  'messages',
  'content',
  'text',
  'texto',
  'rawtext',
  'object',
  // Cuerpos de pedidos y respuestas (los errores del SDK de IA los traen).
  'body',
  'requestbody',
  'requestbodyvalues',
  'responsebody',
  'responsebodyvalues',
  'previousquestions',
  // Valores que arrastran los errores de esquema (Zod, SDK de IA) y los cuerpos genéricos.
  'data',
  'value',
  'received',
  'input',
  'requestheaders',
  'responseheaders',
  // Otros datos de contacto.
  'telefono',
  'phone',
  'whatsapp',
  'dni',
  'ip',
  'ipaddress',
])

/** Profundidad máxima al recorrer objetos anidados; corta ciclos y payloads gigantes. */
const MAX_DEPTH = 6

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[-_\s]/g, '')
}

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(normalizeKey(key))
}

/**
 * Recorre un valor arbitrario y reemplaza el contenido de las claves sensibles.
 * Devuelve una copia: nunca muta lo que recibe, porque el mismo objeto puede
 * seguir en uso del lado de la aplicación.
 */
export function redactDeep(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return REDACTED
  if (value === null || typeof value !== 'object') return value

  if (Array.isArray(value)) {
    return value.map((item) => redactDeep(item, depth + 1))
  }

  const result: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    result[key] = isSensitiveKey(key) ? REDACTED : redactDeep(entry, depth + 1)
  }
  return result
}

/**
 * Un código de aula en la URL no es un dato personal, pero sí una credencial:
 * quien lo lee puede entrar al aula. Se normaliza a la forma de la ruta.
 */
export function redactUrl(url: string): string {
  return url
    // BS0b1: el link personal de un alumno invitado vale como contraseña (30 días): va ANTES de la regla del código, que si no lo dejaría en `/aula/[codigo]/<token>`.
    .replace(/\/aula\/p\/[^/?#\s]+/gi, '/aula/p/[token]')
    .replace(/\/aula\/(?!p\/)[^/?#\s]+/gi, '/aula/[codigo]')
    // BZ2: el link de un curso del instituto (`/i/<slug>/c/<token>`) vale como contraseña mientras no vence ni se renueva. El slug
    // del instituto queda (no es secreto); el token no.
    .replace(/(\/i\/[^/?#\s]+\/c\/)[^/?#\s]+/gi, '$1[token]')
    // El mismo link dentro de un `callbackUrl=` (el ingreso con Google lo lleva codificado: `%2Fi%2F<slug>%2Fc%2F<token>`).
    .replace(/(%2Fi%2F[^%/?#&\s]+%2Fc%2F)[^%/?#&\s]+/gi, '$1[token]')
    // LS293: los links con token de acceso (el informe para la familia, la invitación a la institución) valen
    // como contraseña mientras no vencen o no se revocan: ni en la URL, ni en la transacción, ni en las migas.
    .replace(/\/informe\/[^/?#\s]+/gi, '/informe/[token]')
    .replace(/\/unirse\/[^/?#\s]+/gi, '/unirse/[token]')
    .replace(/([?&](?:name|nombre|email|codigo|code|token|t)=)[^&#\s]*/gi, `$1${REDACTED}`)
}

/** LS293 · `redactUrl` sobre todos los textos de un objeto de datos (las migas de navegación y los spans guardan URLs en cualquier clave). */
function redactUrlsEnDatos(valor: unknown, depth = 0): unknown {
  if (typeof valor === 'string') return redactUrl(valor)
  if (depth > MAX_DEPTH || valor === null || typeof valor !== 'object') return valor
  if (Array.isArray(valor)) return valor.map((v) => redactUrlsEnDatos(v, depth + 1))
  return Object.fromEntries(Object.entries(valor as Record<string, unknown>).map(([k, v]) => [k, redactUrlsEnDatos(v, depth + 1)]))
}

/**
 * Forma mínima de un evento de Sentry, con lo único que este módulo toca. Se
 * declara acá en vez de importar el tipo del SDK para que el archivo siga
 * siendo testeable sin arrastrar `@sentry/nextjs` al entorno de test.
 *
 * Dos detalles que parecen cosméticos y no lo son, porque de ellos depende que
 * `Event` de Sentry sea asignable a este tipo — y por lo tanto que `beforeSend`
 * typechequee de verdad en vez de vivir tapado por `ignoreBuildErrors`:
 *
 *  1. Nada de index signatures (`[key: string]: unknown`). Las interfaces de
 *     TypeScript NO reciben index signature implícita, así que un tipo que la
 *     exige jamás acepta una interfaz del SDK por más que las propiedades
 *     coincidan. Este tipo describe lo que el scrubber lee; las claves que no
 *     nombra viajan igual en runtime porque `scrubEvent` muta el objeto
 *     original y devuelve esa misma referencia.
 *  2. La nulabilidad tiene que ser igual de ancha que la del SDK: Sentry tipa
 *     `user.id` como `string | number` y deja pasar `null` en el resto. Cerrar
 *     eso acá no valida nada, sólo rompe la asignación.
 */
export interface ScrubbableEvent {
  message?: string
  /** LS293: el nombre de la transacción lleva la ruta (con el token, si la ruta no se parametrizó). */
  transaction?: string
  logentry?: { message?: string; params?: unknown }
  exception?: {
    values?: Array<{ type?: string; value?: string; stacktrace?: { frames?: Array<{ vars?: unknown }> } }>
  }
  request?: {
    url?: string
    query_string?: string | Record<string, string> | Array<[string, string]>
    data?: unknown
    headers?: Record<string, string>
    cookies?: unknown
  }
  user?: {
    id?: string | number
    username?: string | null
    email?: string | null
    ip_address?: string | null
  }
  extra?: Record<string, unknown>
  contexts?: Record<string, unknown>
  breadcrumbs?: Array<{ data?: unknown; message?: string }>
  /** Transacciones: cada span puede traer datos (consultas, urls, cuerpos). */
  spans?: Array<{ data?: unknown; description?: string }>
}

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g
/** Un texto entre comillas largo es casi siempre contenido (una pregunta, una respuesta, un nombre completo). */
const CITA_LARGA = /"[^"\n]{40,}"|«[^»\n]{40,}»|“[^”\n]{40,}”|`[^`\n]{40,}`/g
/**
 * LS290 · Los errores de Postgres repiten el valor que no cerró: «Key (display_name)=(Ana Pérez) already exists» y
 * «invalid input syntax for type integer: "Ana"». Un valor corto no llega al corte de CITA_LARGA, así que se saca aparte.
 */
const DETALLE_DE_POSTGRES = /(Key \([^)]*\)=\(|invalid input syntax for type [\w ]+: ")[^)"]*(?=[)"])/gi
const LARGO_MAXIMO_DE_MENSAJE = 300

/**
 * BA4 · El texto libre de un error (su mensaje): sin emails, sin citas largas (el contenido de una
 * pregunta o una respuesta que un error de esquema repite) y con largo máximo. Los mensajes de
 * Zod y del SDK de IA suelen incluir el valor recibido.
 */
export function redactTexto(texto: string): string {
  const limpio = redactUrl(texto).replace(EMAIL, REDACTED).replace(DETALLE_DE_POSTGRES, '$1' + REDACTED).replace(CITA_LARGA, REDACTED)
  return limpio.length > LARGO_MAXIMO_DE_MENSAJE ? `${limpio.slice(0, LARGO_MAXIMO_DE_MENSAJE)}…` : limpio
}

/**
 * BA4 · El mensaje de un error de esquema (Zod, validación de tipos del SDK de IA) repite el VALOR que
 * no cerró: una pregunta, una respuesta. Se reduce a la ruta y el código de cada problema, sin valores.
 * Devuelve null si el texto no parece de esquema.
 */
export function resumenDeErrorDeEsquema(texto: string, tipo?: string): string | null {
  const pareceDeEsquema = /Zod|TypeValidation|NoObjectGenerated|JSONParse|InvalidResponseData/i.test(tipo ?? '') || /^(Type validation failed|No object generated|JSON parsing failed)/i.test(texto) || /^\s*\[\s*\{[\s\S]*"code"/.test(texto)
  if (!pareceDeEsquema) return null
  const inicio = texto.indexOf('[')
  if (inicio >= 0) {
    try {
      const problemas = JSON.parse(texto.slice(inicio, texto.lastIndexOf(']') + 1)) as unknown
      if (Array.isArray(problemas)) {
        const lineas = problemas.slice(0, 5).map((p) => {
          const o = (p ?? {}) as { code?: unknown; path?: unknown }
          const ruta = Array.isArray(o.path) ? o.path.filter((x) => typeof x === 'string' || typeof x === 'number').join('.') : ''
          return `${typeof o.code === 'string' ? o.code : 'invalido'} en ${ruta || '(raíz)'}`
        })
        if (lineas.length > 0) return `Error de esquema: ${lineas.join('; ')}`
      }
    } catch {
      // No era JSON entero: se cae al corte de abajo.
    }
  }
  // Sin lista de problemas legible: solo el encabezado, hasta el primer «:» o salto de línea.
  const encabezado = texto.split(/[:\n]/)[0]?.trim().slice(0, 60) || 'Error de esquema'
  return `${encabezado}: ${REDACTED}`
}

/** Un query string en pares: se filtran los valores de las claves sensibles y los emails de los demás. */
function filtrarPar(clave: string, valor: string): string {
  return isSensitiveKey(clave) || /^(code|joincode|t)$/i.test(clave) ? REDACTED : valor.replace(EMAIL, REDACTED)
}

/**
 * Punto de entrada usado por `beforeSend` en las tres configuraciones (cliente,
 * servidor y edge).
 *
 * Del usuario se conserva sólo el `id`: es un UUID opaco, no dice quién es
 * nadie, y sin él se pierde la capacidad de ver si un error le pasa a una
 * persona o a doscientas. Nombre, email e IP se van.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  if (typeof event.message === 'string') event.message = redactTexto(event.message)
  if (typeof event.transaction === 'string') event.transaction = redactUrl(event.transaction)
  if (event.logentry) {
    if (typeof event.logentry.message === 'string') event.logentry.message = redactTexto(event.logentry.message)
    if (event.logentry.params !== undefined) event.logentry.params = REDACTED
  }
  for (const valor of event.exception?.values ?? []) {
    if (typeof valor.value === 'string') valor.value = resumenDeErrorDeEsquema(valor.value, valor.type) ?? redactTexto(valor.value)
    // Las variables locales de cada frame pueden traer cualquier cosa: no salen.
    for (const frame of valor.stacktrace?.frames ?? []) if (frame.vars !== undefined) frame.vars = REDACTED
  }
  if (event.request) {
    if (event.request.url) event.request.url = redactUrl(event.request.url)
    const qs = event.request.query_string
    if (typeof qs === 'string') {
      // En pares, con o sin «?» adelante: «name=Ana&x=1» no tiene el «?» que buscaba redactUrl.
      event.request.query_string = qs
        .replace(/^\?/, '')
        .split('&')
        .map((par) => {
          const i = par.indexOf('=')
          return i < 0 ? par : `${par.slice(0, i)}=${filtrarPar(par.slice(0, i), par.slice(i + 1))}`
        })
        .join('&')
    } else if (Array.isArray(qs)) {
      event.request.query_string = qs.map(([k, v]) => [k, filtrarPar(String(k), String(v))] as [string, string])
    } else if (qs) {
      event.request.query_string = Object.fromEntries(Object.entries(qs).map(([k, v]) => [k, filtrarPar(k, String(v))]))
    }
    // El cuerpo de un pedido es contenido (un nombre, una respuesta): un texto no se puede filtrar por clave, sale entero.
    if (event.request.data !== undefined) {
      event.request.data = typeof event.request.data === 'string' ? REDACTED : redactDeep(event.request.data)
    }
    if (event.request.headers) {
      event.request.headers = redactDeep(event.request.headers) as Record<string, string>
    }
    // Las cookies incluyen la de sesión de invitado, que es una credencial
    // válida: con ella se puede suplantar al alumno.
    if (event.request.cookies !== undefined) {
      event.request.cookies = REDACTED
    }
  }

  if (event.user) {
    event.user = { id: event.user.id }
  }

  if (event.extra) event.extra = redactDeep(event.extra) as Record<string, unknown>
  if (event.contexts) event.contexts = redactDeep(event.contexts) as Record<string, unknown>

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message: crumb.message ? redactTexto(crumb.message) : crumb.message,
      data: crumb.data === undefined ? undefined : redactUrlsEnDatos(redactDeep(crumb.data)),
    }))
  }

  if (event.spans) {
    event.spans = event.spans.map((span) => ({
      ...span,
      description: span.description ? redactTexto(span.description) : span.description,
      data: span.data === undefined ? undefined : redactUrlsEnDatos(redactDeep(span.data)),
    }))
  }

  return event
}

/**
 * AL1e: `POST /monitoring` (el túnel de Sentry) tira «Error: aborted» cuando el
 * navegador corta el envío (cierra la pestaña, cambia de página). No es un fallo
 * nuestro ni se puede arreglar del lado del servidor. Se descarta sólo esa
 * combinación —ruta del túnel y mensaje exacto—: un «aborted» de otra ruta, o
 * otro error del túnel, siguen llegando.
 */
export function esCorteDelTunel(event: {
  request?: { url?: string }
  exception?: { values?: Array<{ value?: string }> }
}): boolean {
  const url = event.request?.url ?? ''
  if (!/\/monitoring(?:[/?]|$)/.test(url)) return false
  return (event.exception?.values ?? []).some((v) => v.value === 'aborted')
}
