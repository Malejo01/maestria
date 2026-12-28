import { generateObject, type LanguageModel } from 'ai'
import { esImagen, comoLeerPrograma, elModeloLoLee, mensajeDePdfGrande, TIEMPO_MAXIMO_DEL_MODELO_MS } from '@/lib/lectura-programa'
import { extraerTextoDePrograma, parserPara, parteDelArchivo } from '@/lib/lectura-programa-server'
import { captureFileParsingFailure } from '@/lib/observability'
import { esquemaDeExtraccion, promptDeExtraccion, SISTEMA_DE_EXTRACCION, type SalidaDeExtraccion } from '@/lib/extraer-preguntas'
import { conUsoAunqueFalle, type AiSdkUsage } from '@/lib/ai-usage'
import { EXAMEN_VIEJO } from '@/lib/textos'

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
  | { ok: false; motivo: 'pdf_grande'; mensaje: string }

export type TextoDelExamen =
  | { ok: true; texto: string; paginas: number }
  | { ok: false; motivo: 'ilegible' }
  | { ok: false; motivo: 'pdf_grande'; mensaje: string }

/**
 * El texto del archivo, sin IA: la ruta lo pide antes del cupo. L26-b: con los topes de lectura; un PDF que los pasa
 * vuelve con su mensaje y no va entero al modelo.
 */
export async function textoDelExamen(buffer: Buffer, mimeType: string): Promise<TextoDelExamen> {
  if (esImagen(mimeType)) return { ok: true, texto: '', paginas: 0 }
  try {
    const leido = await extraerTextoDePrograma(buffer, mimeType, { conTopes: true })
    // L26 · Un Word que abre pero viene vacío se corta acá, antes del cupo (como parse-program): el modelo no lo puede leer.
    const como = comoLeerPrograma({ mimeType, texto: leido.texto, paginas: leido.paginas })
    if ((como === 'texto' && !leido.texto.trim()) || (como === 'archivo' && !elModeloLoLee(mimeType))) return { ok: false, motivo: 'ilegible' }
    return { ok: true, ...leido }
  } catch (error) {
    const mensaje = mensajeDePdfGrande(error, EXAMEN_VIEJO.seguirConMenos)
    if (mensaje) {
      captureFileParsingFailure(error, { parser: parserPara(mimeType), mimeType, sizeBytes: buffer.length })
      return { ok: false, motivo: 'pdf_grande', mensaje }
    }
    // Un PDF con parser roto todavía puede ir al modelo; un Word roto, no.
    return elModeloLoLee(mimeType) ? { ok: true, texto: '', paginas: 0 } : { ok: false, motivo: 'ilegible' }
  }
}

export async function leerExamen(opciones: {
  buffer: Buffer
  mimeType: string
  temas: readonly string[]
  llamar: LlamarExtraccion
  timeoutMs?: number
  /** Lo que ya devolvió `textoDelExamen` para este archivo, así no se lee dos veces. */
  leido?: TextoDelExamen
}): Promise<ResultadoDeLeer> {
  const { buffer, mimeType, temas, llamar } = opciones
  const leido = opciones.leido ?? (await textoDelExamen(buffer, mimeType))
  if (!leido.ok) return leido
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
