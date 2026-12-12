/**
 * La lectura del programa que sube un alumno (POST /api/curriculum/parse-program),
 * sin el cuerpo HTTP: del texto del archivo a unidades y temas.
 *
 * Vive acá, y no dentro de la ruta, para que la medición de BK1
 * (scripts/qa/medir-lectura-programas.ts) corra EXACTAMENTE la misma lectura
 * que usa la app. La ruta conserva lo suyo: sesión, guard de IA, parseo del
 * archivo y respuestas de error.
 */
import { generateObject } from 'ai'
import type { LanguageModel } from 'ai'
import { z } from 'zod'
import { AREA_IDS, CARACTERES } from '@/lib/areas'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { granularizarUnidades } from '@/lib/temas-granulares'
import { isLikelyUnitLine, normalizeLine } from '@/lib/texto-de-programa'
import { usoDelError, type AiSdkUsage } from '@/lib/ai-usage'

export const parsedSchema = z.object({
  units: z
    .array(
      z.object({
        name: z.string().min(1),
        topics: z.array(z.object({ name: z.string().min(1) })).min(1),
        // Ronda T · A2: cálculos o conceptos.
        caracter: z.enum(CARACTERES).nullable().optional(),
      }),
    )
    .min(1),
  // Ronda T · A2: el área, en la misma llamada.
  area: z.enum(AREA_IDS).nullable().optional(),
  areaConfianza: z.number().min(0).max(1).nullable().optional(),
  // BI7f: el nombre de la materia como figura en el programa, para proponerlo al crearla.
  materia: z.string().nullable().optional().catch(null),
})
export type ProgramaLeido = z.infer<typeof parsedSchema>

function splitTopics(line: string): string[] {
  const cleaned = line.replace(/^[\-•*\d\.\)\s]+/, '').trim()
  if (!cleaned) return ['Tema principal']
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean)
  return parts.length > 1 ? parts : [cleaned]
}

/** El respaldo sin IA: si el modelo falla, las líneas «Unidad …» arman las unidades. */
export function parseHeuristic(text: string): ProgramaLeido {
  const lines = text.split(/\r?\n/).map(normalizeLine).filter((l) => l.length > 2).slice(0, 220)
  const units: ProgramaLeido['units'] = []
  let cur: (typeof units)[number] | null = null

  for (const line of lines) {
    if (isLikelyUnitLine(line)) {
      cur = { name: line.replace(/[:\-\s]+$/, '').trim(), topics: [] }
      units.push(cur)
      continue
    }
    if (!cur) {
      cur = { name: 'Unidad 1', topics: [] }
      units.push(cur)
    }
    splitTopics(line).forEach((t) => cur!.topics.push({ name: t }))
  }

  const sanitized = units
    .map((u, i) => ({ name: u.name || `Unidad ${i + 1}`, topics: u.topics.filter((t) => t.name.trim()) }))
    .filter((u) => u.topics.length > 0)

  return sanitized.length > 0 ? { units: sanitized } : { units: [{ name: 'Unidad 1', topics: [{ name: 'Temas del programa' }] }] }
}

export function pedidoDeLectura(texto: string): string {
  return `Extrae las Unidades y sus Temas del siguiente programa de materia.
Normaliza ejes, bloques o módulos como "Unidad".
No inventes contenido que no esté en el documento.
Además: "materia" (el nombre de la materia tal como figura en el programa, con sus tildes y mayúsculas; null si no figura), "area" (una de ${AREA_IDS.join(', ')}; por el nombre de la materia y sus contenidos, no por la carrera), "areaConfianza" de 0 a 1, y en cada unidad "caracter": "cuantitativo" (se evalúa con cálculos), "conceptual" (conceptos, casos, análisis) o "mixto".

PROGRAMA:
${texto.slice(0, 20000)}`
}

export interface RespuestaDelPrograma {
  units: { id: string; name: string; caracter?: string; topics: { id: string; name: string }[] }[]
  titulo?: string
  area: string
  areaConfianza: number
  areaOrigen: string
  extractionMethod: 'ai' | 'heuristic'
  topicCount: number
}

/** Del programa leído a lo que devuelve la ruta (ids, partido de temas largos, área). */
export function armarRespuestaDelPrograma(parsed: ProgramaLeido, method: 'ai' | 'heuristic', nombreDelArchivo: string): RespuestaDelPrograma {
  // BI7f: el nombre leído del programa, si la IA lo encontró; si no, el del archivo.
  const titulo = method === 'ai' ? (parsed.materia ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) : ''
  const conArea = completarAreaDelPrograma({
    materia: titulo || nombreDelArchivo.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '),
    perfil:
      method === 'ai' && parsed.area
        ? { area: parsed.area, areaConfianza: parsed.areaConfianza ?? 0.5, areaOrigen: 'ia' as const }
        : {},
    // D1: los temas largos se parten también acá (determinista).
    unidades: granularizarUnidades(parsed.units).map((unit, ui) => ({
      id: `u-${ui + 1}`,
      name: unit.name,
      ...(unit.caracter ? { caracter: unit.caracter } : {}),
      topics: unit.topics.map((topic, ti) => ({ id: `u-${ui + 1}-t-${ti + 1}`, name: topic.name })),
    })),
  })
  const units = conArea.unidades
  return {
    units,
    ...(titulo ? { titulo } : {}),
    area: conArea.perfil.area,
    areaConfianza: conArea.perfil.areaConfianza,
    areaOrigen: conArea.perfil.areaOrigen,
    extractionMethod: method,
    topicCount: units.reduce((s, u) => s + u.topics.length, 0),
  } as RespuestaDelPrograma
}

type UsoDelSdk = Awaited<ReturnType<typeof generateObject>>['usage']

/**
 * Pide la estructura al modelo. Si el modelo devuelve algo que no cumple el
 * esquema, `error` trae la causa y el llamador decide (la ruta cae al respaldo
 * heurístico y marca el intento como fallido).
 */
export async function leerProgramaConModelo({
  texto,
  modelo,
}: {
  texto: string
  modelo: LanguageModel
}): Promise<{ ok: true; parsed: ProgramaLeido; usage: UsoDelSdk } | { ok: false; error: unknown; /** LS414: lo que gastó la llamada que falló (corte por `length`), si el error lo trae. */ usage?: AiSdkUsage }> {
  try {
    const { object, usage } = await generateObject({
      model: modelo,
      schema: parsedSchema,
      schemaName: 'programStructure',
      schemaDescription: 'Estructura curricular con unidades y temas',
      system: 'Sos un asistente académico. Extrae la estructura curricular jerárquica del programa.',
      prompt: pedidoDeLectura(texto),
      temperature: 0.2,
      maxOutputTokens: 2500,
    })
    return { ok: true, parsed: parsedSchema.parse(object), usage }
  } catch (error) {
    return { ok: false, error, usage: usoDelError(error) }
  }
}

/**
 * Un escaneo o una foto: el archivo entero va al modelo, que lo lee y lo
 * estructura en la misma llamada (el mismo camino que ya usa el programa del
 * docente en /api/teacher/programs/extract). La ruta del alumno (/api/curriculum/parse-program) también lo usa
 * para una foto o un PDF sin capa de texto; si el modelo no lee nada útil, responde 422.
 */
export async function leerProgramaDeArchivoConModelo({
  buffer,
  mimeType,
  modelo,
}: {
  buffer: Buffer
  mimeType: string
  modelo: LanguageModel
}): Promise<{ ok: true; parsed: ProgramaLeido; usage: UsoDelSdk } | { ok: false; error: unknown; /** LS414: lo que gastó la llamada que falló (corte por `length`), si el error lo trae. */ usage?: AiSdkUsage }> {
  const { parteDelArchivo } = await import('@/lib/lectura-programa-server')
  const { REGLAS_DE_TEMAS, REGLA_PARA_ESCANEOS } = await import('@/lib/temas-granulares')
  try {
    const { object, usage } = await generateObject({
      model: modelo,
      schema: parsedSchema,
      schemaName: 'programStructure',
      schemaDescription: 'Estructura curricular con unidades y temas',
      system: 'Sos un asistente académico. Extrae la estructura curricular jerárquica del programa.',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `${pedidoDeLectura('').replace(/\n\nPROGRAMA:\n$/, '')}\n\n${REGLAS_DE_TEMAS}\n\n${REGLA_PARA_ESCANEOS}\n\nEl programa va adjunto (es una imagen o un escaneo).`,
            },
            parteDelArchivo(buffer, mimeType),
          ],
        },
      ],
      temperature: 0.2,
      maxOutputTokens: 4000,
    })
    return { ok: true, parsed: parsedSchema.parse(object), usage }
  } catch (error) {
    return { ok: false, error, usage: usoDelError(error) }
  }
}
