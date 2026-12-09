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
import { generateObject } from 'ai'
import { AREA_IDS, CARACTERES } from '@/lib/areas'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { granularizarUnidades } from '@/lib/temas-granulares'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { captureAiSchemaFailure, captureFileParsingFailure, captureRouteFailure } from '@/lib/observability'
import { esIaNoDisponible, respuestaIaNoDisponible } from '@/lib/ia-no-disponible'
import { modeloPara } from '@/lib/modelos-ia'
import { extraerTextoDePrograma, parserPara } from '@/lib/lectura-programa-server'

export const runtime = 'nodejs'

// ── Zod schema ────────────────────────────────────────────────────────────────

const parsedSchema = z.object({
  units: z.array(
    z.object({
      name: z.string().min(1),
      topics: z.array(z.object({ name: z.string().min(1) })).min(1),
      // Ronda T · A2: cálculos o conceptos.
      caracter: z.enum(CARACTERES).nullable().optional(),
    })
  ).min(1),
  // Ronda T · A2: el área, en la misma llamada.
  area: z.enum(AREA_IDS).nullable().optional(),
  areaConfianza: z.number().min(0).max(1).nullable().optional(),
  // BI7f: el nombre de la materia como figura en el programa, para proponerlo al crearla.
  materia: z.string().nullable().optional().catch(null),
})

// ── Text extraction helpers ───────────────────────────────────────────────────

function normalizeLine(line: string): string {
  return line.replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').trim()
}

function isLikelyUnitLine(line: string): boolean {
  return /^(unidad|unit|m[oó]dulo|eje|bloque)\s*\d*/i.test(line)
}

function splitTopics(line: string): string[] {
  const cleaned = line.replace(/^[\-•*\d\.\)\s]+/, '').trim()
  if (!cleaned) return ['Tema principal']
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean)
  return parts.length > 1 ? parts : [cleaned]
}

function parseHeuristic(text: string): z.infer<typeof parsedSchema> {
  const lines = text.split(/\r?\n/).map(normalizeLine).filter((l) => l.length > 2).slice(0, 220)
  const units: z.infer<typeof parsedSchema>['units'] = []
  let cur: (typeof units)[number] | null = null

  for (const line of lines) {
    if (isLikelyUnitLine(line)) {
      cur = { name: line.replace(/[:\-\s]+$/, '').trim(), topics: [] }
      units.push(cur)
      continue
    }
    if (!cur) { cur = { name: 'Unidad 1', topics: [] }; units.push(cur) }
    splitTopics(line).forEach((t) => cur!.topics.push({ name: t }))
  }

  const sanitized = units
    .map((u, i) => ({ name: u.name || `Unidad ${i + 1}`, topics: u.topics.filter((t) => t.name.trim()) }))
    .filter((u) => u.topics.length > 0)

  return sanitized.length > 0 ? { units: sanitized } : { units: [{ name: 'Unidad 1', topics: [{ name: 'Temas del programa' }] }] }
}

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
    text = (await extraerTextoDePrograma(buffer, mime)).texto.trim()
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
    let parsed: z.infer<typeof parsedSchema>
    let method: 'ai' | 'heuristic' = 'ai'

    try {
      const { object, usage } = await generateObject({
        model: modeloPara('leer_programa', { alRespaldo: guard.alRespaldo }).modelo,
        schema: parsedSchema,
        schemaName: 'programStructure',
        schemaDescription: 'Estructura curricular con unidades y temas',
        system: 'Sos un asistente académico. Extrae la estructura curricular jerárquica del programa.',
        prompt: `Extrae las Unidades y sus Temas del siguiente programa de materia.
Normaliza ejes, bloques o módulos como "Unidad".
No inventes contenido que no esté en el documento.
Además: "materia" (el nombre de la materia tal como figura en el programa, con sus tildes y mayúsculas; null si no figura), "area" (una de ${AREA_IDS.join(', ')}; por el nombre de la materia y sus contenidos, no por la carrera), "areaConfianza" de 0 a 1, y en cada unidad "caracter": "cuantitativo" (se evalúa con cálculos), "conceptual" (conceptos, casos, análisis) o "mixto".

PROGRAMA:
${text.slice(0, 20000)}`,
        temperature: 0.2,
        maxOutputTokens: 2500,
      })
      parsed = parsedSchema.parse(object)
      await guard.finish(usage)
    } catch (schemaError) {
      captureAiSchemaFailure(schemaError, {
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

    // BI7f: el nombre leído del programa, si la IA lo encontró; si no, el del archivo.
    const titulo = method === 'ai' ? (parsed.materia ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) : ''
    // Normalize IDs for frontend use
    const conArea = completarAreaDelPrograma({
      materia: titulo || file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '),
      perfil:
        method === 'ai' && parsed.area
          ? { area: parsed.area, areaConfianza: parsed.areaConfianza ?? 0.5, areaOrigen: 'ia' as const }
          : {},
      // D1: los temas largos se parten también acá (determinista).
      unidades: granularizarUnidades(parsed.units).map((unit, ui) => ({
        id: `u-${ui + 1}`,
        name: unit.name,
        ...(unit.caracter ? { caracter: unit.caracter } : {}),
        topics: unit.topics.map((topic, ti) => ({
          id: `u-${ui + 1}-t-${ti + 1}`,
          name: topic.name,
        })),
      })),
    })
    const units = conArea.unidades

    return NextResponse.json({
      units,
      ...(titulo ? { titulo } : {}),
      area: conArea.perfil.area,
      areaConfianza: conArea.perfil.areaConfianza,
      areaOrigen: conArea.perfil.areaOrigen,
      extractionMethod: method,
      topicCount: units.reduce((s, u) => s + u.topics.length, 0),
    })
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
