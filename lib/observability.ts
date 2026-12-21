/**
 * Captura explícita de errores hacia Sentry.
 *
 * `onRequestError` (instrumentation.ts) sólo ve las excepciones que escapan de
 * un route handler, y en este proyecto casi ninguna lo hace: los handlers
 * atrapan, loguean por consola y responden un JSON con status 500. Desde afuera
 * eso es indistinguible de un 200 — el error existe pero nadie se entera. Estos
 * helpers son la forma de que sí se enteren, con tags consistentes para poder
 * filtrar en el panel.
 *
 * Cada helper cubre una de las tres prioridades definidas para el lanzamiento:
 * fallas de esquema de Gemini, errores de endpoints, y parseo de archivos.
 */
import * as Sentry from '@sentry/nextjs'
import { AI_MODEL } from '@/lib/ai-model'
import { esFalloDeIaDelSdk, esFalloDelProveedor, statusDelProveedor } from '@/lib/fallo-del-proveedor'
import { iaNoDisponibleDe } from '@/lib/ia-no-disponible-error'

/** Nunca dejar que un fallo del reporte tape al error que se estaba reportando. */
function safeCapture(error: unknown, configure: (scope: Sentry.Scope) => void): void {
  try {
    Sentry.withScope((scope) => {
      configure(scope)
      Sentry.captureException(error instanceof Error ? error : new Error(String(error)))
    })
  } catch (reportingError) {
    console.error('[observability] no se pudo reportar el error', reportingError)
  }
}

/**
 * BA4 · Los errores de IA se agrupan por uso y proveedor: tags `uso`, `proveedor` y `modelo`, y un
 * fingerprint propio. Así «se cayó Gemini en `pista`» es UN issue (con su contador y sus alertas) y
 * no uno por mensaje, ni se mezcla con «se cayó Claude en `corregir`». Sin datos de nadie: solo nombres
 * de uso, proveedor y modelo.
 */
/** 429 (cupo), 5xx (caído) u otro: un issue distinto cada uno, porque se resuelven distinto. */
function claseDeStatus(status: number | undefined): string {
  if (status === undefined) return 'sin-status'
  if (status === 429) return '429'
  if (status >= 500) return '5xx'
  return String(status)
}

export function etiquetarErrorDeIa(
  scope: { setTag(clave: string, valor: string): unknown; setFingerprint(huella: string[]): unknown },
  error: unknown,
  datos: { uso?: string; proveedor?: string; modelo?: string } = {},
): void {
  const tipado = iaNoDisponibleDe(error)
  // Solo errores del SDK de IA: un corte de la base o un 404 de modelo mal configurado no se etiquetan como «proveedor».
  const delProveedor = tipado !== null || esFalloDeIaDelSdk(error)
  const uso = tipado?.uso ?? datos.uso
  if (!uso && !delProveedor) return
  const proveedor = tipado?.proveedor ?? datos.proveedor ?? 'desconocido'
  const modelo = tipado?.modelo ?? datos.modelo ?? 'desconocido'
  scope.setTag('uso', uso ?? 'desconocido')
  scope.setTag('proveedor', proveedor)
  scope.setTag('modelo', modelo)
  if (delProveedor) {
    const status = statusDelProveedor(error)
    if (status !== undefined) scope.setTag('status_proveedor', String(status))
    scope.setTag('error_kind', tipado ? 'ai_no_disponible' : 'ai_provider')
    scope.setFingerprint([tipado ? 'ia-no-disponible' : 'ia-proveedor', uso ?? 'desconocido', proveedor, claseDeStatus(status)])
  }
}

/**
 * Gemini devolvió algo que no encaja en el esquema Zod de `generateObject`.
 *
 * Es el error más caro del sistema y el más invisible: casi todos los llamadores
 * tienen un fallback (reintento con generateText, o parseo heurístico), así que
 * el usuario recibe un resultado degradado sin que nada falle a la vista. Si
 * esto sube de golpe, algo cambió en el modelo o en el prompt.
 */
export function captureAiSchemaFailure(
  error: unknown,
  context: {
    endpoint: string
    /** Camino que se tomó al fallar, para saber si el usuario notó algo. */
    fallback: 'generateText' | 'heuristic' | 'none'
    model?: string
    nivel?: string | null
    subject?: string | null
    /** I2: 'length' es que el modelo se quedó sin tokens y el JSON salió cortado. */
    finishReason?: string
    /** BA4: el uso de IA (`USOS_IA`) y el proveedor, para agrupar. */
    uso?: string
    proveedor?: string
  }
): void {
  safeCapture(error, (scope) => {
    scope.setLevel('warning')
    scope.setTag('error_kind', 'ai_schema')
    if (context.finishReason) scope.setTag('ai_finish_reason', context.finishReason)
    scope.setTag('ai_endpoint', context.endpoint)
    scope.setTag('ai_fallback', context.fallback)
    scope.setTag('ai_model', context.model ?? AI_MODEL)
    etiquetarErrorDeIa(scope, error, { uso: context.uso, proveedor: context.proveedor, modelo: context.model })
    // Un fallo de esquema no es del proveedor: se agrupa por uso y modelo, sin pisar el tipo.
    if (context.uso && !esFalloDelProveedor(error)) scope.setFingerprint(['ia-esquema', context.uso, context.proveedor ?? 'desconocido'])
    // Sin texto libre del alumno: sólo la forma del pedido, que es lo que hace
    // falta para reproducirlo.
    scope.setContext('generacion', {
      nivel: context.nivel ?? null,
      materia: context.subject ?? null,
    })
  })
}

/**
 * Un handler atrapó su propia excepción y va a responder un 4xx/5xx. Se usa en
 * `/api/teacher/*` y `/api/quiz/*`, que son los que sostienen las dos
 * experiencias con datos reales de por medio.
 */
export function captureRouteFailure(
  error: unknown,
  context: { endpoint: string; status?: number; operation?: string; /** BA4: el uso de IA, si la ruta llama a un modelo. */ uso?: string; /** CC2: números sueltos (conteos), sin datos de personas; van en un contexto, no en un tag. */ detalle?: Record<string, number | string> }
): void {
  safeCapture(error, (scope) => {
    scope.setLevel(context.status && context.status < 500 ? 'warning' : 'error')
    scope.setTag('error_kind', 'route')
    scope.setTag('endpoint', context.endpoint)
    if (context.operation) scope.setTag('operation', context.operation)
    etiquetarErrorDeIa(scope, error, { uso: context.uso })
    if (context.status) scope.setContext('http', { status: context.status })
    if (context.detalle) scope.setContext('detalle', context.detalle)
  })
}

/**
 * Se rompió en el cliente una invariante que el sistema de tipos da por cierta
 * pero que TypeScript no puede sostener en runtime — típicamente una unión
 * discriminada que llegó desalineada.
 *
 * Existe porque el modo de falla natural de estos casos es el silencio: el
 * componente cae en su rama por defecto, devuelve `null`, y el alumno se queda
 * con una pregunta sin nada para clickear. Nadie abre un ticket por eso, y en
 * el panel no aparece nada. Esto lo convierte en un evento visible sin tener
 * que romperle la pantalla al alumno para enterarnos.
 *
 * No lleva texto del enunciado ni de la respuesta: sólo los discriminantes, que
 * es lo único que hace falta para reproducirlo.
 */
export function captureClientInvariant(
  error: unknown,
  context: { component: string; expected: string; received: string }
): void {
  safeCapture(error, (scope) => {
    scope.setLevel('error')
    scope.setTag('error_kind', 'client_invariant')
    scope.setTag('component', context.component)
    scope.setContext('invariante', {
      esperado: context.expected,
      recibido: context.received,
    })
  })
}

/**
 * Un presupuesto diario de IA se agotó y el guard empezó a rechazar llamadas.
 *
 * No es una excepción de nadie: el guard responde un 429/503 prolijo y el
 * sistema "anda". Justamente por eso tiene que llegar acá — si no, el primer
 * aviso es un docente diciendo que la app no funciona. `pool` separa los dos
 * casos: `guest` es el sub-tope de invitados (señal de abuso o de un aula
 * grande de invitados), `global` es el kill switch que corta a todos.
 *
 * Mientras dure el corte, cada request lo volvería a reportar; con un abuso
 * eso son miles de eventos que agotan la cuota de Sentry y nos dejan ciegos
 * para todo lo demás. Por eso se reporta una vez cada 15 minutos por instancia
 * y pool, con un fingerprint fijo para que caigan en el mismo issue.
 */
const BUDGET_CUTOFF_REPORT_INTERVAL_MS = 15 * 60 * 1000
const lastBudgetCutoffReport = new Map<string, number>()

export function captureAiBudgetCutoff(context: {
  pool: 'guest' | 'global'
  bucket: string
  spentUsd: number
  budgetUsd: number
}): void {
  const now = Date.now()
  const last = lastBudgetCutoffReport.get(context.pool)
  if (last != null && now - last < BUDGET_CUTOFF_REPORT_INTERVAL_MS) return
  lastBudgetCutoffReport.set(context.pool, now)

  safeCapture(new Error(`Presupuesto de IA agotado (${context.pool})`), (scope) => {
    scope.setLevel(context.pool === 'global' ? 'error' : 'warning')
    scope.setTag('error_kind', 'ai_budget')
    scope.setTag('ai_budget_pool', context.pool)
    scope.setTag('ai_bucket', context.bucket)
    scope.setFingerprint(['ai-budget-exhausted', context.pool])
    scope.setContext('presupuesto', {
      gastadoUsd: context.spentUsd,
      topeUsd: context.budgetUsd,
    })
  })
}

/**
 * LS327b · El gasto de invitados de las últimas 24 h pasó la mitad de su tope. Solo avisa (no frena nada): es para
 * enterarse antes de que el tope corte a todos los invitados. A lo sumo uno por día e instancia.
 * Devuelve si avisó (para los tests).
 */
let ultimoAvisoMitad: string | null = null

export function olvidarAvisoDeInvitados(): void {
  ultimoAvisoMitad = null
}

export function avisarMitadDelTopeDeInvitados(context: { spentUsd: number; budgetUsd: number }, ahora: number = Date.now()): boolean {
  if (!(context.budgetUsd > 0) || context.spentUsd < context.budgetUsd / 2) return false
  // Una fecha inválida haría lanzar a `toISOString`: se usa la hora de ahora (esto es solo un aviso, nunca rompe a quien lo llama).
  const fecha = Number.isFinite(ahora) ? new Date(ahora) : new Date()
  const dia = fecha.toISOString().slice(0, 10)
  if (ultimoAvisoMitad === dia) return false
  ultimoAvisoMitad = dia
  safeCapture(new Error('Los invitados gastaron la mitad de su tope de IA'), (scope) => {
    scope.setLevel('warning')
    scope.setTag('error_kind', 'ai_budget_half')
    scope.setTag('ai_budget_pool', 'guest')
    scope.setFingerprint(['ai-budget-half', 'guest'])
    scope.setContext('presupuesto', { gastadoUsd: context.spentUsd, topeUsd: context.budgetUsd })
  })
  return true
}

/**
 * Un aula llegó al tope de invitados nuevos del día y se rechazó un ingreso.
 *
 * El docente lo ve en su panel; esto es para nosotros: un aula que llega al
 * tope es o una clase más grande de lo previsto (hay que subir el número) o un
 * código filtrado. El id del aula va como tag para distinguirlos. Mismo
 * criterio que el presupuesto: una vez cada 15 minutos por aula e instancia.
 */
const lastGuestCapReport = new Map<number, number>()

export function captureGuestJoinCapReached(context: {
  classroomId: number
  /** El conteo leído. Falta en el rechazo por carrera (LS327d): ahí el conteo real no se conoce y no se inventa. */
  newGuests?: number
  limit: number
  /** LS327d: el rechazo lo dio el alta atómica (dos entradas a la vez), no el conteo previo. */
  porCarrera?: boolean
}): void {
  const now = Date.now()
  const last = lastGuestCapReport.get(context.classroomId)
  if (last != null && now - last < BUDGET_CUTOFF_REPORT_INTERVAL_MS) return
  lastGuestCapReport.set(context.classroomId, now)

  safeCapture(new Error('Aula llegó al tope de invitados nuevos'), (scope) => {
    scope.setLevel('warning')
    scope.setTag('error_kind', 'guest_join_cap')
    scope.setTag('classroom_id', String(context.classroomId))
    if (context.porCarrera) scope.setTag('por_carrera', 'true')
    scope.setFingerprint(['guest-join-cap', String(context.classroomId)])
    scope.setContext('tope_invitados', context.newGuests === undefined ? { tope: context.limit } : { invitadosNuevos: context.newGuests, tope: context.limit })
  })
}

/**
 * Falló la extracción de texto de un archivo subido por un docente.
 *
 * Cada formato tiene su propia librería y sus propios modos de romperse (un PDF
 * escaneado, un .doc de Word 97, un OCR que no encuentra texto). El tag por
 * parser es lo que permite ver si el problema es de un formato puntual antes de
 * ponerse a adivinar.
 *
 * El nombre del archivo NO se manda: suele ser "Programa 3ro B - Prof Gonzalez.pdf".
 */
export function captureFileParsingFailure(
  error: unknown,
  context: {
    parser: 'mammoth' | 'pdf-parse' | 'modelo' | 'word-extractor'
    mimeType?: string
    sizeBytes?: number
  }
): void {
  safeCapture(error, (scope) => {
    scope.setLevel('warning')
    scope.setTag('error_kind', 'file_parsing')
    scope.setTag('parser', context.parser)
    if (context.mimeType) scope.setTag('mime_type', context.mimeType)
    scope.setContext('archivo', {
      mimeType: context.mimeType ?? null,
      sizeBytes: context.sizeBytes ?? null,
    })
  })
}
