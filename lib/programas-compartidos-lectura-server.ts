import { guardAiCall } from '@/lib/ai-guard'
import { esIaNoDisponible } from '@/lib/ia-no-disponible'
import {
  BYTES_DE_CABECERA,
  PESO_MAXIMO_BYTES,
  cabeceraCoincideConElTipo,
  comoLeerPrograma,
  elModeloLoLee,
  esFotoDeIphone,
  mensajeDePdfGrande,
  mensajeDePesoExcedido,
  normalizarMimeDePrograma,
  quitarMarcasDePagina,
} from '@/lib/lectura-programa'
import { extraerTextoDePrograma, parserPara } from '@/lib/lectura-programa-server'
import {
  armarRespuestaDelPrograma,
  leerProgramaConModelo,
  leerProgramaDeArchivoConModelo,
  parseHeuristic,
  type ProgramaLeido,
  type RespuestaDelPrograma,
} from '@/lib/leer-programa-ia'
import { modeloPara } from '@/lib/modelos-ia'
import { captureFileParsingFailure } from '@/lib/observability'
import { LECTURA_DE_PROGRAMA } from '@/lib/textos'

/**
 * BR1 · La lectura de UN archivo de programa para el admin: el mismo camino que /api/curriculum/parse-program
 * (BK1: texto o archivo entero al modelo), sin sesión de alumno. Se lee UNA vez; el archivo no se guarda.
 *
 * Las dependencias entran por parámetro para que los tests usen una lectura simulada, sin IA real.
 */
const MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'image/png',
  'image/jpeg',
  'image/webp',
]

export interface DependenciasDeLectura {
  extraerTexto: typeof extraerTextoDePrograma
  guard: typeof guardAiCall
  elegirModelo: (alRespaldo: unknown) => ReturnType<typeof modeloPara>['modelo']
  leerTexto: typeof leerProgramaConModelo
  leerArchivo: typeof leerProgramaDeArchivoConModelo
}

const REAL: DependenciasDeLectura = {
  extraerTexto: extraerTextoDePrograma,
  guard: guardAiCall,
  elegirModelo: (alRespaldo) => modeloPara('leer_programa', { alRespaldo: alRespaldo as never }).modelo,
  leerTexto: leerProgramaConModelo,
  leerArchivo: leerProgramaDeArchivoConModelo,
}

/** BW1b · Las mismas dependencias reales, para quien lee un programa con otro guard (el pedido de una materia desde el portal). */
export const DEPENDENCIAS_REALES_DE_LECTURA = REAL

export type LecturaDeArchivo =
  | { ok: true; respuesta: RespuestaDelPrograma; metodo: 'ai' | 'heuristic' }
  /** L26-a · `pdfGrande`: el `error` dice por qué el PDF no se lee y cómo seguir; quien responde lo muestra tal cual. */
  | { ok: false; status: number; error: string; pdfGrande?: true }

interface ArchivoALeer {
  nombre: string
  tipo: string
  buffer: Buffer
}

export async function leerArchivoDePrograma(archivo: ArchivoALeer, deps: DependenciasDeLectura = REAL): Promise<LecturaDeArchivo> {
  const falla = (status: number, error: string): LecturaDeArchivo => ({ ok: false, status, error })
  const mime = normalizarMimeDePrograma(archivo.nombre, archivo.tipo)

  if (!MIMES.includes(mime)) {
    return falla(400, esFotoDeIphone(archivo.nombre, archivo.tipo) ? `${LECTURA_DE_PROGRAMA.tipoNoAceptado} ${LECTURA_DE_PROGRAMA.fotoDeIphone}` : LECTURA_DE_PROGRAMA.tipoNoAceptado)
  }
  if (archivo.buffer.length > PESO_MAXIMO_BYTES) return falla(400, mensajeDePesoExcedido(archivo.buffer.length))
  if (!cabeceraCoincideConElTipo(mime, new Uint8Array(archivo.buffer.subarray(0, BYTES_DE_CABECERA)))) {
    return falla(400, LECTURA_DE_PROGRAMA.archivoNoCoincide)
  }

  // El texto se extrae ANTES de abrir el guard: un archivo que no se puede leer no gasta IA.
  let texto = ''
  let paginas = 0
  let fallo = false
  try {
    const leido = await deps.extraerTexto(archivo.buffer, mime, { conTopes: true })
    texto = quitarMarcasDePagina(leido.texto)
    paginas = leido.paginas
  } catch (error) {
    // L26-a (C439): un PDF pasado de los topes no va entero al modelo. Acá el guard todavía no se abrió.
    const porGrande = mensajeDePdfGrande(error, LECTURA_DE_PROGRAMA.seguirConMenos)
    if (porGrande) {
      captureFileParsingFailure(error, { parser: parserPara(mime), mimeType: mime, sizeBytes: archivo.buffer.length })
      return { ok: false, status: 422, error: porGrande, pdfGrande: true }
    }
    fallo = true
  }

  // Si el parser no pudo abrir el archivo (en Vercel, pdf-parse puede fallar al cargar pdfjs), un PDF o una
  // imagen igual los lee el modelo con el archivo entero, como en /api/teacher/programs/extract. Un Word, no.
  const modo = fallo ? (elModeloLoLee(mime) ? 'archivo' : 'texto') : comoLeerPrograma({ mimeType: mime, texto, paginas })
  const noSePudoLeer = () => falla(422, LECTURA_DE_PROGRAMA.noSePudoLeer)
  if (modo === 'texto' && (!texto || texto.length < 80)) return noSePudoLeer()

  const guard = await deps.guard({ bucket: 'program_upload', uso: 'leer_programa' })
  if (!guard.ok) {
    const cuerpo = (await guard.response.json().catch(() => null)) as { error?: string } | null
    return falla(guard.response.status, cuerpo?.error ?? LECTURA_DE_PROGRAMA.noSePudoLeer)
  }

  try {
    const modelo = deps.elegirModelo(guard.alRespaldo)
    const leido =
      modo === 'archivo'
        ? await deps.leerArchivo({ buffer: archivo.buffer, mimeType: mime, modelo })
        : await deps.leerTexto({ texto, modelo })
    let parsed: ProgramaLeido
    let metodo: 'ai' | 'heuristic' = 'ai'
    if (leido.ok) {
      parsed = leido.parsed
      await guard.finish(leido.usage)
    } else {
      await guard.fail(leido.usage)
      if (modo === 'archivo') return noSePudoLeer()
      parsed = parseHeuristic(texto)
      metodo = 'heuristic'
    }
    return { ok: true, respuesta: armarRespuestaDelPrograma(parsed, metodo, archivo.nombre), metodo }
  } catch (error) {
    await guard.fail()
    if (esIaNoDisponible(error)) return falla(503, LECTURA_DE_PROGRAMA.noSePudoLeer)
    return falla(500, LECTURA_DE_PROGRAMA.noSePudoLeer)
  }
}
