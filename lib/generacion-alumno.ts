/**
 * CC1 · El alumno abre el cuestionario con la primera pregunta verificada y las demás se suman a medida que llegan.
 *
 * `abrirStream` lee el cuerpo NDJSON de `POST /api/generate-quiz` (ver lib/stream-generacion.ts) hasta la primera
 * pregunta y devuelve; `seguir` sigue leyendo el resto en segundo plano. Los errores antes del stream (429, 402, 409)
 * llegan como JSON y no pasan por acá: los trata quien hace el pedido, como siempre.
 *
 * Puro: sin `window` ni store. El orden es el de llegada (el alumno no vuelve atrás, así que no se reordena por `indice`).
 */
import type { Question } from '@/lib/types'
import { TIPO_NDJSON, crearLectorDeEventos, type EventoDeGeneracion } from '@/lib/stream-generacion'

/** ¿La respuesta es un stream de preguntas? Un status de error o un JSON de siempre no lo es. */
export function esRespuestaDeStream(res: { ok: boolean; headers?: Pick<Headers, 'get'> | null; body?: unknown }): boolean {
  if (!res.ok || !res.body) return false
  return (res.headers?.get?.('content-type') ?? '').toLowerCase().includes(TIPO_NDJSON)
}

export type AperturaDeStream =
  | {
      tipo: 'abierto'
      /** Cuántas se esperan (el `inicio` del stream; nunca menos de 1). */
      total: number
      /** CQ1: el cobro firmado del diagnóstico de «Me preparo solo» (el `inicio` lo trae); se usa al responder la primera. */
      cobro?: { emitidoEn: number; firma: string }
      primera: Question
      /** Reparte el resto. Resuelve cuando el stream termina, se corta o se cancela; `terminado` es true si cerró con `fin`. */
      seguir: (alPregunta: (pregunta: Question) => boolean | void) => Promise<{ terminado: boolean }>
    }
  /** Terminó (o se cortó) sin una sola pregunta: `mensaje`/`status` vienen del evento `error`, si hubo. */
  | { tipo: 'vacio'; mensaje?: string; status?: number }

/** Una pregunta que el alumno puede ver: la que el verificador no alcanzó a mirar no se muestra (BE1). */
function esVisible(evento: EventoDeGeneracion): evento is Extract<EventoDeGeneracion, { tipo: 'pregunta' }> {
  return evento.tipo === 'pregunta' && !evento.sinVerificar
}

export async function abrirStream(cuerpo: ReadableStream<Uint8Array>, pedidas: number): Promise<AperturaDeStream> {
  const lector = crearLectorDeEventos()
  const decodificador = new TextDecoder()
  const reader = cuerpo.getReader()
  let total = Math.max(1, pedidas)
  let cobro: { emitidoEn: number; firma: string } | undefined
  let terminado = false
  let error: { mensaje: string; status?: number } | null = null
  /** Eventos ya leídos que todavía no se entregaron. */
  let pendientes: EventoDeGeneracion[] = []
  let cerrado = false

  const mirar = (eventos: EventoDeGeneracion[]) => {
    for (const e of eventos) {
      if (e.tipo === 'inicio' && e.total >= 1) total = Math.floor(e.total)
      if (e.tipo === 'inicio' && e.cobro && typeof e.cobro.emitidoEn === 'number' && typeof e.cobro.firma === 'string') cobro = e.cobro
      if (e.tipo === 'fin') terminado = true
      if (e.tipo === 'error') error = { mensaje: e.mensaje, ...(e.status ? { status: e.status } : {}) }
    }
    pendientes.push(...eventos)
  }
  /** Lee un pedazo más. false cuando no hay más. */
  const leerMas = async (): Promise<boolean> => {
    if (cerrado) return false
    try {
      const { done, value } = await reader.read()
      if (done) {
        cerrado = true
        mirar(lector.empujar(decodificador.decode()))
        mirar(lector.cerrar())
        return false
      }
      mirar(lector.empujar(decodificador.decode(value, { stream: true })))
      return true
    } catch {
      // Cortado a mitad: lo que llegó vale; no es un `fin`.
      cerrado = true
      return false
    }
  }
  const soltar = () => {
    try {
      reader.releaseLock?.()
    } catch {
      // Ya estaba suelto.
    }
  }

  // Hasta la primera pregunta visible.
  for (;;) {
    const i = pendientes.findIndex(esVisible)
    if (i !== -1) {
      const primera = (pendientes[i] as Extract<EventoDeGeneracion, { tipo: 'pregunta' }>).pregunta
      pendientes = pendientes.slice(i + 1)
      return {
        tipo: 'abierto',
        total: Math.max(total, 1),
        ...(cobro ? { cobro } : {}),
        primera,
        seguir: async (alPregunta) => {
          let seguirLeyendo = true
          const entregar = () => {
            const lista = pendientes
            pendientes = []
            for (const e of lista) {
              if (!seguirLeyendo) return
              if (esVisible(e) && alPregunta(e.pregunta) === false) seguirLeyendo = false
            }
          }
          entregar()
          while (seguirLeyendo && (await leerMas())) entregar()
          if (seguirLeyendo) entregar()
          if (!seguirLeyendo) {
            try {
              await reader.cancel()
            } catch {
              // Nada que cancelar.
            }
          }
          soltar()
          return { terminado }
        },
      }
    }
    if (!(await leerMas())) break
  }
  soltar()
  // `error` lo escribe `mirar` (una clausura): TypeScript no lo ve y lo da por null.
  const falla = error as { mensaje: string; status?: number } | null
  return { tipo: 'vacio', ...(falla ?? {}) }
}
