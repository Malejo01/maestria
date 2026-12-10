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
import { quitarMarcasDePagina } from '@/lib/lectura-programa'
import { extraerTextoDePrograma, parserPara } from '@/lib/lectura-programa-server'
import { armarRespuestaDelPrograma, leerProgramaConModelo, parseHeuristic, type ProgramaLeido } from '@/lib/leer-programa-ia'

export const runtime = 'nodejs'

function resolveMime(file: File): string {
  const n = file.name.toLowerCase()
  if (n.endsWith('.pdf')) return 'application/pdf'
  if (n.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  if (n.endsWith('.doc')) return 'application/msword'
  return file.type
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const formData = await req.formData()
  const file = formData.get('file') as File | null

  if (!file) return NextResponse.json({ error: 'Archivo requerido' }, { status: 400 })

  const mime = resolveMime(file)
  const validMimes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
  ]
  if (!validMimes.includes(mime)) {
    return NextResponse.json({ error: 'Solo se aceptan PDF, DOCX y DOC' }, { status: 400 })
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'El archivo supera el límite de 5 MB' }, { status: 400 })
  }

  // BI7a: el texto se extrae ANTES de abrir el guard. Un archivo que no se puede
  // leer no gasta IA: no abre fila en ai_usage_log y no cuenta para el tope por
  // hora de program_upload (antes dejaba a la persona bloqueada ~55 minutos).
  const buffer = Buffer.from(await file.arrayBuffer())
  let text = ''
  try {
    text = quitarMarcasDePagina((await extraerTextoDePrograma(buffer, mime)).texto)
  } catch (parsingError) {
    captureFileParsingFailure(parsingError, {
      parser: parserPara(mime),
      mimeType: mime,
      sizeBytes: file.size,
    })
    // Cae en el 422 de abajo, que ya le dice al alumno qué hacer.
  }

  if (!text || text.length < 80) {
    return NextResponse.json({ error: 'No se pudo extraer contenido útil del archivo.' }, { status: 422 })
  }

  // Después de validar tipo, tamaño y contenido: rebotar un archivo inválido no gasta cupo.
  const guard = await guardAiCall({ bucket: 'program_upload', uso: 'leer_programa' })
  if (!guard.ok) return guard.response

  try {
    let parsed: ProgramaLeido
    let method: 'ai' | 'heuristic' = 'ai'

    const leido = await leerProgramaConModelo({
      texto: text,
      modelo: modeloPara('leer_programa', { alRespaldo: guard.alRespaldo }).modelo,
    })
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
      await guard.fail()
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
    // BA3: la IA no responde (los dos proveedores): un mensaje claro, no un 500.
    if (esIaNoDisponible(error)) return respuestaIaNoDisponible()
    return NextResponse.json(
      { error: 'Error al procesar el archivo', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
