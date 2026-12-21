/**
 * Tanda AM · contrato entre AM1 (generar en paralelo y a la vista) y AM5
 * (primero revisar, después guardar). Lo fija el lead antes de repartir.
 *
 * `POST /api/generate-quiz` con `Accept: application/x-ndjson` responde en
 * streaming: una línea JSON por evento, en este orden:
 *
 *   {"tipo":"inicio","total":10}                                   ← CQ1: con `"cobro":{emitidoEn,firma}` en el diagnóstico de «Me preparo solo»
 *   {"tipo":"pregunta","id":"q-…","indice":0,"pregunta":{…Question}}   ← una por pregunta validada
 *     (AS0: con `"sinVerificar":true` si el verificador de claves no llegó a responder; sin el campo, está verificada o no se verifica)
 *   {"tipo":"aviso","mensaje":"…"}                                     ← opcional (avisos de tipos, lote caído)
 *   {"tipo":"fin","recibidas":10,"faltan":0}
 *
 * o, si todo se cae antes de terminar:
 *
 *   {"tipo":"error","mensaje":"…","status":502}
 *
 * Sin ese encabezado la ruta responde exactamente como antes (`{ questions }`).
 *
 * ── El `id` ──────────────────────────────────────────────────────────────────
 * Lo pone el servidor y no cambia nunca: con él la pantalla de revisión edita,
 * rehace y borra una pregunta antes de guardar, aunque lleguen otras en el medio.
 * `indice` es el orden en que se muestra (0…total-1), no el orden de llegada:
 * los lotes corren en paralelo y pueden llegar desordenados.
 *
 * ── Errores ──────────────────────────────────────────────────────────────────
 * Un status de error ANTES de empezar el stream (402 del plan, 403 de permiso,
 * 400 de pedido inválido) sigue siendo una respuesta JSON normal: el cliente
 * mira `content-type` antes de leer. Una vez empezado, todo es una línea.
 * Si el stream se corta sin `fin`, el cliente se queda con lo que llegó y
 * ofrece «Completar las que faltan» (pide `total - recibidas` con `evitar`).
 *
 * Todo esto es puro: sirve en el servidor, en el cliente y en los tests.
 */
import type { Question } from '@/lib/types'

export const TIPO_NDJSON = 'application/x-ndjson'

export type EventoDeGeneracion =
  | { tipo: 'inicio'; total: number; /** CQ1: el cobro firmado del diagnóstico de «Me preparo solo» (se usa al responder la primera pregunta). */ cobro?: { emitidoEn: number; firma: string } }
  | { tipo: 'pregunta'; id: string; indice: number; pregunta: Question; /** AS0: el verificador de claves no alcanzó a mirarla. */ sinVerificar?: boolean }
  | { tipo: 'aviso'; mensaje: string }
  | { tipo: 'fin'; recibidas: number; faltan: number }
  | { tipo: 'error'; mensaje: string; status?: number; /** BA3: `ia_no_disponible` cuando fallaron los dos proveedores. */ codigo?: string }

/** ¿El pedido quiere streaming? */
export function pideStream(headers: Pick<Headers, 'get'>): boolean {
  return (headers.get('accept') ?? '').toLowerCase().includes(TIPO_NDJSON)
}

/** Una línea del stream (con su salto). */
export function codificarEvento(evento: EventoDeGeneracion): string {
  return `${JSON.stringify(evento)}\n`
}

function esEvento(valor: unknown): valor is EventoDeGeneracion {
  if (!valor || typeof valor !== 'object') return false
  const v = valor as Record<string, unknown>
  switch (v.tipo) {
    case 'inicio':
      return typeof v.total === 'number'
    case 'pregunta':
      return typeof v.id === 'string' && v.id.length > 0 && typeof v.indice === 'number' && !!v.pregunta && typeof v.pregunta === 'object'
    case 'aviso':
      return typeof v.mensaje === 'string'
    case 'fin':
      return typeof v.recibidas === 'number' && typeof v.faltan === 'number'
    case 'error':
      return typeof v.mensaje === 'string'
    default:
      return false
  }
}

/**
 * Lector incremental: se le pasan los pedazos de texto como llegan y devuelve
 * los eventos completos. Una línea rota o desconocida se descarta (no corta el
 * stream). `cerrar()` procesa lo que haya quedado sin salto final.
 */
export function crearLectorDeEventos() {
  let resto = ''
  const leerLineas = (lineas: string[]): EventoDeGeneracion[] => {
    const eventos: EventoDeGeneracion[] = []
    for (const linea of lineas) {
      const limpia = linea.trim()
      if (!limpia) continue
      try {
        const valor = JSON.parse(limpia)
        if (esEvento(valor)) eventos.push(valor)
      } catch {
        // Línea rota: se ignora.
      }
    }
    return eventos
  }
  return {
    empujar(pedazo: string): EventoDeGeneracion[] {
      resto += pedazo
      const lineas = resto.split('\n')
      resto = lineas.pop() ?? ''
      return leerLineas(lineas)
    },
    cerrar(): EventoDeGeneracion[] {
      const ultimo = resto
      resto = ''
      return leerLineas([ultimo])
    },
  }
}

/** Id estable de una pregunta del stream. */
export function idDePregunta(azar: () => string = () => Math.random().toString(36).slice(2, 10)): string {
  return `q-${Date.now().toString(36)}-${azar()}`
}
