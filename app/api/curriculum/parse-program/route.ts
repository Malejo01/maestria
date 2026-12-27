/**
 * POST /api/curriculum/parse-program
 *
 * Lean endpoint for the "Superior/Terciario" curriculum selector flow.
 * Any authenticated user can upload a PDF/DOCX and get back the parsed
 * units+topics structure — WITHOUT saving anything to the database.
 *
 * Reuses the same extraction pipeline as /api/teacher/programs/extract
 * but skips the DOCENTE role check and DB persistence.
 */
import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { captureAiSchemaFailure, captureFileParsingFailure, captureRouteFailure } from '@/lib/observability'
import { esIaNoDisponible, respuestaIaNoDisponible } from '@/lib/ia-no-disponible'
import { modeloPara } from '@/lib/modelos-ia'
import { BYTES_DE_CABECERA, PESO_MAXIMO_BYTES, cabeceraCoincideConElTipo, comoLeerPrograma, esFotoDeIphone, esImagen, mensajeDePdfGrande, mensajeDePesoExcedido, normalizarMimeDePrograma, quitarMarcasDePagina } from '@/lib/lectura-programa'
import { LECTURA_DE_PROGRAMA, ERRORES_API } from '@/lib/textos'
import { pedidoDeclaraMasDe } from '@/lib/peso-del-pedido'
import { extraerTextoDePrograma, parserPara } from '@/lib/lectura-programa-server'
import { armarRespuestaDelPrograma, leerProgramaConModelo, leerProgramaDeArchivoConModelo, parseHeuristic, type ProgramaLeido } from '@/lib/leer-programa-ia'

export const runtime = 'nodejs'

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  // LS381: si el pedido ya declara más de lo que cabe, no se junta en memoria para recién después mirar el tamaño.
  if (pedidoDeclaraMasDe(req, PESO_MAXIMO_BYTES)) return NextResponse.json({ error: mensajeDePesoExcedido(Number(req.headers.get('content-length'))) }, { status: 413 })
  // LS365: un cuerpo que no es un formulario (JSON, vacío, otro tipo) hace lanzar a `formData()`: 400, no un error sin atrapar.
  const formData = await req.formData().catch(() => null)
  const subido = formData?.get('file') ?? null
  const file = subido !== null && typeof subido !== 'string' ? subido : null // un campo de texto con ese nombre no es un archivo

  if (!file) return NextResponse.json({ error: ERRORES_API.faltaSubirUnArchivo }, { status: 400 })

  const mime = normalizarMimeDePrograma(file.name, file.type)
  const validMimes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'image/png',
    'image/jpeg',
    'image/webp',
  ]
  if (!validMimes.includes(mime)) {
    const error = esFotoDeIphone(file.name, file.type)
      ? `${LECTURA_DE_PROGRAMA.tipoNoAceptado} ${LECTURA_DE_PROGRAMA.fotoDeIphone}`
      : LECTURA_DE_PROGRAMA.tipoNoAceptado
    return NextResponse.json({ error }, { status: 400 })
  }
  if (file.size > PESO_MAXIMO_BYTES) {
    return NextResponse.json({ error: mensajeDePesoExcedido(file.size) }, { status: 400 })
  }
  // BK1: la cabecera tiene que ser la del tipo (un .png que no es PNG no gasta IA ni abre el guard).
  const cabecera = new Uint8Array(await file.slice(0, BYTES_DE_CABECERA).arrayBuffer())
  if (!cabeceraCoincideConElTipo(mime, cabecera)) {
    return NextResponse.json({ error: LECTURA_DE_PROGRAMA.archivoNoCoincide }, { status: 400 })
  }

  // BI7a: el texto se extrae ANTES de abrir el guard. Un archivo que no se puede
  // leer no gasta IA: no abre fila en ai_usage_log y no cuenta para el tope por
  // hora de program_upload (antes dejaba a la persona bloqueada ~55 minutos).
  const buffer = Buffer.from(await file.arrayBuffer())
  let text = ''
  let paginas = 0
  let fallo = false
  let porGrande: string | null = null
  try {
    const leido = await extraerTextoDePrograma(buffer, mime, { conTopes: true })
    text = quitarMarcasDePagina(leido.texto)
    paginas = leido.paginas
  } catch (parsingError) {
    fallo = true
    // El selector de currículum no tiene dónde pegar texto y lo dice en el pedido.
    porGrande = mensajeDePdfGrande(parsingError, formData?.get('sinPegar') ? LECTURA_DE_PROGRAMA.seguirConMenos : undefined)
    captureFileParsingFailure(parsingError, {
      parser: parserPara(mime),
      mimeType: mime,
      sizeBytes: file.size,
    })
    // Cae en el 422 de abajo, que ya le dice al alumno qué hacer.
  }

  // EQC14.5: pasado de los topes se le dice qué hacer, antes de abrir el guard.
  if (porGrande) return NextResponse.json({ error: porGrande }, { status: 422 })

  // BK1: una foto, o un PDF sin capa de texto (un escaneo), va entero al modelo
  // en vez de rebotar. Un archivo que ni se pudo abrir (PDF roto) sigue siendo 422.
  const modo = fallo ? 'texto' : comoLeerPrograma({ mimeType: mime, texto: text, paginas })
  const noSePudoLeer = () => NextResponse.json({ error: LECTURA_DE_PROGRAMA.noSePudoLeer }, { status: 422 })

  if (modo === 'texto' && (!text || text.length < 80)) return noSePudoLeer()
  if (fallo && esImagen(mime)) return noSePudoLeer()

  // Después de validar tipo, tamaño y contenido: rebotar un archivo inválido no gasta cupo.
  const guard = await guardAiCall({ bucket: 'program_upload', uso: 'leer_programa' })
  if (!guard.ok) return guard.response

  try {
    let parsed: ProgramaLeido
    let method: 'ai' | 'heuristic' = 'ai'

    const modelo = modeloPara('leer_programa', { alRespaldo: guard.alRespaldo }).modelo
    const leido =
      modo === 'archivo'
        ? await leerProgramaDeArchivoConModelo({ buffer, mimeType: mime, modelo })
        : await leerProgramaConModelo({ texto: text, modelo })
    if (leido.ok) {
      parsed = leido.parsed
      await guard.finish(leido.usage)
    } else {
      captureAiSchemaFailure(leido.error, {
        endpoint: '/api/curriculum/parse-program',
        fallback: 'heuristic',
        uso: 'leer_programa',
      })
      // El fallback heurístico no llama al modelo, pero el intento que falló sí
      // se facturó: la fila queda como error y sigue contando.
      await guard.fail(leido.usage)
      // Sin texto no hay respaldo heurístico: si el modelo no leyó nada útil, el aviso claro.
      if (modo === 'archivo') return noSePudoLeer()
      parsed = parseHeuristic(text)
      method = 'heuristic'
    }

    return NextResponse.json(armarRespuestaDelPrograma(parsed, method, file.name))
  } catch (error) {
    captureRouteFailure(error, {
      endpoint: '/api/curriculum/parse-program',
      status: 500,
      operation: 'parse_program',
      uso: 'leer_programa',
    })
    // LS240b: la fila que reservó el guard no se queda «pending» (idempotente: no pisa un cierre ya hecho).
    await guard.fail()
    // BA3: la IA no responde (los dos proveedores): un mensaje claro, no un 500.
    if (esIaNoDisponible(error)) return respuestaIaNoDisponible()
    return NextResponse.json(
      { error: ERRORES_API.noPudimosLeerElArchivoProba },
      { status: 500 }
    )
  }
}
