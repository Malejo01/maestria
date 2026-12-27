import { generateObject, type LanguageModel } from 'ai'
import { esImagen, comoLeerPrograma, elModeloLoLee, TIEMPO_MAXIMO_DEL_MODELO_MS, mensajeDePdfGrande } from '@/lib/lectura-programa'
import { extraerTextoDePrograma, parteDelArchivo } from '@/lib/lectura-programa-server'
import { esquemaDeExtraccion, promptDeExtraccion, SISTEMA_DE_EXTRACCION, type SalidaDeExtraccion } from '@/lib/extraer-preguntas'
import { conUsoAunqueFalle, type AiSdkUsage } from '@/lib/ai-usage'

/**
 * BB1 · Lee el examen con la misma lectura de archivos del temario
 * (lib/lectura-programa*.ts): Word o PDF con texto van como texto; una foto o un
 * PDF escaneado van enteros al modelo. La llamada se inyecta (`llamar`) para
 * probar sin red.
 */

export interface PedidoDeExtraccion {
  sistema: string
  /** Texto del examen, o null si el archivo va entero al modelo. */
  texto: string | null
  archivo: ReturnType<typeof parteDelArchivo> | null
  prompt: string
  signal: AbortSignal
}
export type LlamarExtraccion = (pedido: PedidoDeExtraccion) => Promise<{ objeto: unknown; usage?: AiSdkUsage }>

/** LS414: `alUso` recibe lo que gastó la llamada, haya salido bien o haya cortado (el único aviso de uso, una vez). */
export function llamadaDeExtraccion(modelo: LanguageModel, alUso?: (usage: AiSdkUsage | undefined) => void): LlamarExtraccion {
  return async ({ sistema, prompt, archivo, signal }) => {
    const { object, usage } = await conUsoAunqueFalle(() => generateObject({
      model: modelo,
      schema: esquemaDeExtraccion,
      system: sistema,
      messages: [{ role: 'user', content: archivo ? [{ type: 'text', text: prompt }, archivo] : [{ type: 'text', text: prompt }] }],
      maxOutputTokens: 8000,
      abortSignal: signal,
    }), alUso)
    alUso?.(usage)
    return { objeto: object, usage }
  }
}

export type ResultadoDeLeer =
  | { ok: true; salida: SalidaDeExtraccion; usage?: AiSdkUsage }
  | { ok: false; motivo: 'ilegible' | 'sin_respuesta' | 'tiempo' }
  | { ok: false; motivo: 'grande'; mensaje: string }

export async function leerExamen(opciones: {
  buffer: Buffer
  mimeType: string
  temas: readonly string[]
  llamar: LlamarExtraccion
  timeoutMs?: number
}): Promise<ResultadoDeLeer> {
  const { buffer, mimeType, temas, llamar } = opciones
  let leido = { texto: '', paginas: 0 }
  if (!esImagen(mimeType)) {
    try {
      leido = await extraerTextoDePrograma(buffer, mimeType)
    } catch (error) {
      // EQC14.5: un PDF pasado de los topes no va entero al modelo.
      const porGrande = mensajeDePdfGrande(error)
      if (porGrande) return { ok: false, motivo: 'grande', mensaje: porGrande }
      // Un PDF con parser roto todavía puede ir al modelo; un Word roto, no.
      if (!elModeloLoLee(mimeType)) return { ok: false, motivo: 'ilegible' }
    }
  }
  const como = comoLeerPrograma({ mimeType, texto: leido.texto, paginas: leido.paginas })
  if (como === 'texto' && !leido.texto.trim()) return { ok: false, motivo: 'ilegible' }
  if (como === 'archivo' && !elModeloLoLee(mimeType)) return { ok: false, motivo: 'ilegible' }
  const texto = como === 'texto' ? leido.texto.slice(0, 60_000) : null
  const corte = AbortSignal.timeout(opciones.timeoutMs ?? TIEMPO_MAXIMO_DEL_MODELO_MS)
  try {
    const r = await llamar({
      sistema: SISTEMA_DE_EXTRACCION,
      texto,
      archivo: como === 'archivo' ? parteDelArchivo(buffer, mimeType) : null,
      prompt: promptDeExtraccion(temas, texto),
      signal: corte,
    })
    const salida = esquemaDeExtraccion.safeParse(r.objeto)
    if (!salida.success) return { ok: false, motivo: 'sin_respuesta' }
    return { ok: true, salida: salida.data, usage: r.usage }
  } catch (error) {
    const nombre = (error as { name?: string } | null)?.name
    if (nombre === 'TimeoutError' || nombre === 'AbortError') return { ok: false, motivo: 'tiempo' }
    throw error
  }
}
