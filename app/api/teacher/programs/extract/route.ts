import { errorParaLog } from '@/lib/log-seguro'
import { getViewer } from '@/lib/auth-session'
import { NextResponse } from 'next/server'
import { cerrarComoFallida, guardAiCall } from '@/lib/ai-guard'
import { captureAiSchemaFailure, captureFileParsingFailure, captureRouteFailure } from '@/lib/observability'
import { cuerpoIaNoDisponible, esIaNoDisponible, respuestaIaNoDisponible } from '@/lib/ia-no-disponible'
import { z } from 'zod'
import { generateObject } from 'ai'
import { AREA_IDS, CARACTERES, PERFILES } from '@/lib/areas'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { TIPO_DE_PROGRESO, leerNivelSugerido, type EventoDeLectura } from '@/lib/wizard-temario'
import { sql } from '@/lib/db'
import { modeloPara } from '@/lib/modelos-ia'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import {
  NO_SE_PUDO_LEER,
  PESO_MAXIMO_BYTES,
  TIEMPO_MAXIMO_DEL_MODELO_MS,
  PLAZO_TOTAL_DE_LA_LECTURA_MS,
  INTERVALO_DEL_LATIDO_MS,
  comoLeerPrograma,
  elModeloLoLee,
  esTiempoAgotado,
  mensajeDePdfGrande,
  mensajeDePesoExcedido,
  BYTES_DE_CABECERA,
  cabeceraCoincideConElTipo,
} from '@/lib/lectura-programa'
import {
  extraerTextoDePrograma,
  normalizarMimeDePrograma,
  parserPara,
  parteDelArchivo,
} from '@/lib/lectura-programa-server'
import { REGLAS_DE_TEMAS, REGLA_PARA_ESCANEOS, granularizarUnidades, temasPorDividir } from '@/lib/temas-granulares'
import { dividirParrafosConIA } from '@/lib/dividir-parrafo-server'
import { iniciarLatido } from '@/lib/latido'
import { sumUsage, usoDelError, type AiSdkUsage } from '@/lib/ai-usage'
import { LECTURA_DE_PROGRAMA, ERRORES_API } from '@/lib/textos'
import { pedidoDeclaraMasDe } from '@/lib/peso-del-pedido'
import { normalizarNombreDeUnidad, separarTituloDeUnidad } from '@/lib/nombre-de-unidad'
import { esDocenteEnLaBase } from '@/lib/es-docente-server'
import { isLikelyUnitLine, normalizeLine } from '@/lib/texto-de-programa'

export const runtime = 'nodejs'
// Un escaneo o una foto van enteros al modelo, que tiene 60 s
// (TIEMPO_MAXIMO_DEL_MODELO_MS). Ninguna petición vuelve a llegar a los 300 s
// del 504 de la foto de celular (I1).
export const maxDuration = 90

const parsedProgramSchema = z.object({
  units: z.array(
    z.object({
      name: z.string().min(1),
      topics: z.array(
        z.object({
          name: z.string().min(1),
        })
      ).min(1),
      // Ronda T · A2: si la unidad se evalúa con cálculos o con conceptos.
      caracter: z.enum(CARACTERES).nullable().optional(),
    })
  ).min(1),
  // Ronda T · A2: el área de la materia, en la misma llamada (sin costo extra).
  area: z.enum(AREA_IDS).nullable().optional(),
  areaConfianza: z.number().min(0).max(1).nullable().optional(),
  // Opcionales y sólo si el documento los dice de forma explícita. Son una
  // sugerencia para que el docente confirme (lib/wizard-temario.ts).
  nivel: z.string().nullable().optional(),
  grado: z.string().nullable().optional(),
})

type ParsedProgram = z.infer<typeof parsedProgramSchema>

function extractCurriculumSection(rawText: string): string {
  const lines = rawText.split(/\r?\n/).map(normalizeLine)

  const startMatchers = [
    /contenidos?\s+de\s+la\s+materia/i,
    /contenidos?\s+del\s+programa/i,
    /contenidos?\s+m[ií]nimos/i,
    /programa\s+anal[ií]tico/i,
    /programa\s+anal[ií]tico\s+de\s+contenidos?/i,
    /estructura\s+curricular/i,
    /unidades?\s+did[aá]cticas?/i,
    /organizaci[oó]n\s+de\s+los\s+contenidos?\s+anuales?/i,
    /ejes?\s+tem[aá]ticos?\s+organizadores?/i,
    /bloques?\s+tem[aá]ticos?/i,
    /secuenciaci[oó]n\s+de\s+contenidos?/i,
    /saberes?\s+prioritarios/i,
    /ejes?\s+de\s+aprendizaje/i,
    /unidades?\s+de\s+aprendizaje\s+integradas?/i,
    /nodos?\s+tem[aá]ticos?/i,
    /temario/i,
    /unidades?\s+tem[aá]ticas?/i,
    /^contenidos?$/i,
  ]

  const endMatchers = [
    /^bibliograf[ií]a/i,
    /^evaluaci[oó]n/i,
    /^metodolog[ií]a/i,
    /^cronograma/i,
    /^objetivos?/i,
    /^correlativas?/i,
    /^fundamentaci[oó]n/i,
    /^propuesta\s+metodol[oó]gica/i,
    /^criterios?\s+de\s+evaluaci[oó]n/i,
  ]

  let startIndex = lines.findIndex((line) => startMatchers.some((matcher) => matcher.test(line)))
  if (startIndex < 0) {
    startIndex = 0
  }

  let endIndex = lines.length
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    if (endMatchers.some((matcher) => matcher.test(lines[i]))) {
      endIndex = i
      break
    }
  }

  const section = lines.slice(startIndex, endIndex).join('\n').trim()
  return section.length > 0 ? section : rawText.slice(0, 12000)
}

function splitTopicsFromLine(line: string): string[] {
  const cleaned = line.replace(/^[\-•*\d\.\)\s]+/, '').trim()
  if (cleaned.length === 0) {
    return ['Tema principal']
  }

  const parts = cleaned
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

  if (parts.length <= 1) {
    return [cleaned]
  }

  return parts
}

function parseHeuristicProgram(rawText: string): ParsedProgram {
  const section = extractCurriculumSection(rawText)
  const lines = section
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter((line) => line.length > 2)
    .slice(0, 220)

  const units: ParsedProgram['units'] = []
  let currentUnit: ParsedProgram['units'][number] | null = null

  for (const line of lines) {
    if (isLikelyUnitLine(line)) {
      // O11: si la línea trae los temas después del título, se separan (si no,
      // la unidad quedaba sin temas y se descartaba).
      const separada = separarTituloDeUnidad(line.replace(/[:\-\s]+$/, '').trim(), [])
      currentUnit = {
        name: separada.nombre,
        topics: separada.temas.map((name) => ({ name })),
      }
      units.push(currentUnit)
      continue
    }

    if (!currentUnit) {
      currentUnit = {
        name: 'Unidad 1',
        topics: [],
      }
      units.push(currentUnit)
    }

    const topics = splitTopicsFromLine(line)
    for (const topic of topics) {
      currentUnit.topics.push({ name: topic })
    }
  }

  const sanitizedUnits = units
    .map((unit, index) => ({
      name: unit.name || `Unidad ${index + 1}`,
      topics: unit.topics.filter((topic) => topic.name.trim().length > 0),
    }))
    .filter((unit) => unit.topics.length > 0)

  if (sanitizedUnits.length > 0) {
    return { units: sanitizedUnits }
  }

  const cleaned = Array.from(new Set(lines)).slice(0, 20)

  const topics = cleaned
    .slice(0, 20)
    .map((line) => line.replace(/^[\-*\d\.\)\s]+/, '').trim())
    .filter((line) => line.length > 0)

  return {
    units: [
      {
        name: 'Unidad 1',
        topics: topics.length > 0 ? topics.map((name) => ({ name })) : [{ name: 'Temas extraidos del programa' }],
      },
    ],
  }
}

function estimateConfidence(parsed: ParsedProgram, extractionMethod: 'ai' | 'heuristic') {
  const unitCount = parsed.units.length
  const topicCount = parsed.units.reduce((acc, unit) => acc + unit.topics.length, 0)
  const genericTopicCount = parsed.units.reduce(
    (acc, unit) =>
      acc +
      unit.topics.filter((topic) => /^(tema|contenido|unidad)\s*(principal|\d+)?$/i.test(topic.name.trim())).length,
    0
  )

  let score = extractionMethod === 'ai' ? 0.86 : 0.62
  if (unitCount >= 2) score += 0.05
  if (topicCount >= 8) score += 0.05
  if (genericTopicCount > 0) score -= Math.min(0.18, genericTopicCount * 0.03)

  const confidence = Math.max(0.3, Math.min(0.98, score))
  return {
    confidence,
    lowConfidence: confidence < 0.82,
    unitCount,
    topicCount,
  }
}

function normalizeUnits(parsed: ParsedProgram) {
  return parsed.units.map((unit, unitIndex) => {
    // O11: "Unidad 2: Funciones. Dominio, imagen" → título "Funciones" y sus temas.
    const separada = separarTituloDeUnidad(unit.name, unit.topics.map((topic) => topic.name))
    return {
      id: `tp-u-${unitIndex + 1}`,
      ...(unit.caracter ? { caracter: unit.caracter } : {}),
      // I3: "1" → "Unidad 1"; "UNIDAD I: LÓGICA" → "Unidad I: Lógica". El resto, tal cual.
      name: normalizarNombreDeUnidad(separada.nombre),
      topics: separada.temas.map((name, topicIndex) => ({
        id: `tp-u-${unitIndex + 1}-t-${topicIndex + 1}`,
        name,
      })),
    }
  })
}

type Resultado = { status: number; body: Record<string, unknown> }

/** Lo que se le pide al modelo, venga el programa como texto o como archivo. */
function instruccionesDeExtraccion(): string {
  return `Analiza el programa y devuelve la estructura curricular en este orden de prioridad:
1) Unidades
2) Temas dentro de cada unidad

Busca primero la seccion equivalente a: "Programa Analitico de Contenidos", "Estructura Curricular", "Contenidos del Programa", "Temario", "Unidades Didacticas", "Ejes de Aprendizaje", "Saberes Prioritarios" o "Bloques Tematicos".
Normaliza cualquier nombre de agrupador (eje, bloque, modulo, nodo) como "Unidad".
Nombra cada unidad como aparece en el documento, con su numero y su titulo si los tiene (por ejemplo "Unidad 1: Algebra"). Si el documento no le da titulo, usa solo el numero ("Unidad 2"). No inventes titulos.
Las tablas llegan como lineas "celda | celda | celda": la primera fila suele decir que es cada columna.
Si hay conflicto entre secciones, prioriza la seccion de contenidos.
No inventes unidades ni temas que no aparezcan en el documento.

${REGLAS_DE_TEMAS}

Aparte, el area de conocimiento de la materia, para generar preguntas a su medida:
- "area": una sola de estas: ${AREA_IDS.map((id) => `"${id}" (${PERFILES[id].nombre})`).join(', ')}. Decidila por el nombre de la materia y sus contenidos, no por la carrera: "Antropologia Cultural en Psicologia" es "sociales". Una didactica especifica ("Matematica y su Didactica") es "educacion".
- "areaConfianza": de 0 a 1, cuan seguro estas.
- en cada unidad, "caracter": "cuantitativo" si sus temas se evaluan con calculos o problemas numericos, "conceptual" si con conceptos, casos o analisis, "mixto" si con las dos cosas. En una didactica, una unidad de numeros o geometria es "cuantitativo" y una de ensenanza es "conceptual".

Aparte: si el documento dice de forma explicita el nivel educativo (Primario, Secundario o Superior) y el año o grado de la materia, devolvelos en "nivel" y "grado". Si no lo dice, dejalos en null. No los deduzcas por la dificultad de los contenidos.`
}

interface ProgramaLeido {
  fileBuffer: Buffer
  extractedText: string
  modo: ReturnType<typeof comoLeerPrograma>
}

/** EQE3 · El texto del archivo, antes de abrir el guard: el que no se puede leer no llega al modelo y no consume cupo. */
async function leerArchivo(file: File, normalizedMimeType: string): Promise<ProgramaLeido | { error: string }> {
  const fileBuffer = Buffer.from(await file.arrayBuffer())
  let extractedText = ''
  let paginas = 0
  try {
    ;({ texto: extractedText, paginas } = await extraerTextoDePrograma(fileBuffer, normalizedMimeType, { conTopes: true }))
  } catch (parsingError) {
    // Cada formato trae su propia librería y sus propias formas de romperse (un .doc de Word 97, un PDF dañado). El tag por
    // parser es lo que después permite ver si falla un formato puntual.
    captureFileParsingFailure(parsingError, { parser: parserPara(normalizedMimeType), mimeType: normalizedMimeType, sizeBytes: file.size })
    // Un PDF que pdf-parse no puede abrir todavía lo puede leer el modelo.
    // Un Word roto, no: el modelo no recibe .docx. EQC14.5: un PDF pasado de los topes, tampoco.
    const porGrande = mensajeDePdfGrande(parsingError, LECTURA_DE_PROGRAMA.seguirAMano)
    if (porGrande || !elModeloLoLee(normalizedMimeType)) return { error: porGrande ?? NO_SE_PUDO_LEER }
  }
  // Una imagen, o un PDF sin capa de texto (un escaneo), va entero al
  // modelo. Antes la foto pasaba por tesseract y el escaneo cortaba acá.
  const modo = comoLeerPrograma({ mimeType: normalizedMimeType, texto: extractedText, paginas })
  if (modo === 'texto' && (!extractedText || extractedText.length < 100)) return { error: NO_SE_PUDO_LEER }
  return { fileBuffer, extractedText, modo }
}

/**
 * Con el archivo ya leído, arma la estructura de unidades y temas, avisando en qué
 * etapa está. Es el cuerpo de la ruta, separado para poder responder de dos
 * formas con el mismo trabajo: de una vez (JSON) o contando el progreso
 * mientras ocurre (una línea JSON por etapa).
 */
async function procesarArchivo({
  file,
  leido,
  normalizedMimeType,
  userId,
  guard,
  avisar,
  hasta,
}: {
  file: File
  leido: ProgramaLeido
  normalizedMimeType: string
  userId: string
  guard: Extract<Awaited<ReturnType<typeof guardAiCall>>, { ok: true }>
  avisar: (evento: EventoDeLectura) => void
  /** LS240b · El instante (ms) en que el pedido ya no tiene tiempo: lo que no entra (la división por IA) se saltea. */
  hasta: number
}): Promise<Resultado> {
    const { fileBuffer, extractedText, modo } = leido
    avisar({ etapa: 'leyendo' })

    const curriculumSection = modo === 'texto' ? extractCurriculumSection(extractedText) : ''
    const clippedText = extractedText.slice(0, 25000)

    avisar(modo === 'archivo' ? { etapa: 'leyendo-con-ia' } : { etapa: 'leido' })
    avisar({ etapa: 'ordenando' })
    const clippedSection = curriculumSection.slice(0, 15000)

    const instrucciones = instruccionesDeExtraccion()
    const entrada =
      modo === 'archivo'
        ? {
            messages: [
              {
                role: 'user' as const,
                content: [
                  // AC4: lo que va entero al modelo lleva una regla más (no agrupar temas).
                  { type: 'text' as const, text: `${instrucciones}\n\n${REGLA_PARA_ESCANEOS}\n\nEl programa va adjunto (es una imagen o un escaneo).` },
                  parteDelArchivo(fileBuffer, normalizedMimeType),
                ],
              },
            ],
          }
        : {
            prompt: `${instrucciones}

Seccion prioritaria detectada:
${clippedSection}

Documento completo (respaldo):
${clippedText}`,
          }

    let parsedProgram: ParsedProgram
    let extractionMethod: 'ai' | 'heuristic' = 'ai'

    // LS414: lo que gastó la lectura del modelo, aunque lo que vino después falle.
    let gastado: AiSdkUsage | undefined
    try {
      const { object, usage, finishReason } = await generateObject({
        model: modeloPara('extraer_programa', { alRespaldo: guard.alRespaldo }).modelo,
        schema: parsedProgramSchema,
        schemaName: 'programStructure',
        schemaDescription: 'Estructura curricular con unidades y temas',
        system: 'Sos un asistente académico. Extrae una estructura curricular jerarquica precisa.',
        ...entrada,
        temperature: 0.2,
        // I2: con temas más finos la respuesta crece (la 05 y la 14 ya tienen
        // 57 y 58). Con 2.500 se cortaba, el esquema fallaba y caía EN
        // SILENCIO al heurístico.
        maxOutputTokens: 8000,
        abortSignal: AbortSignal.timeout(Math.min(TIEMPO_MAXIMO_DEL_MODELO_MS, Math.max(1_000, hasta - Date.now()))),
      })
      gastado = usage

      if (finishReason === 'length') {
        // Pasó el esquema pero el modelo se quedó sin lugar: puede faltar el
        // final del programa. Se reporta como una falla de esquema.
        captureAiSchemaFailure(new Error('La extracción del programa se cortó por largo (finishReason: length)'), {
          endpoint: '/api/teacher/programs/extract',
          fallback: 'none',
          finishReason,
        })
      }
      parsedProgram = parsedProgramSchema.parse(object)
      // D1: lo que sigue largo y no se puede partir con certeza, se le pide a
      // la IA, SÓLO la división de ese párrafo (a lo sumo 5, y verificada).
      const divididos = await dividirParrafosConIA(temasPorDividir(parsedProgram.units), undefined, { hasta })
      // La red de abajo: un tema que igual vino como párrafo se parte (I2, D1).
      parsedProgram = { ...parsedProgram, units: granularizarUnidades(parsedProgram.units, divididos.divisiones) }
      await guard.finish(sumUsage(usage, ...divididos.usos))
    } catch (schemaError) {
      if (esTiempoAgotado(schemaError)) {
        captureRouteFailure(schemaError, {
          endpoint: '/api/teacher/programs/extract',
          status: 504,
          operation: modo === 'archivo' ? 'extract_program_file_timeout' : 'extract_program_timeout',
        })
      } else {
        // Silencioso para el docente cuando cae al heurístico: ve un resultado
        // peor sin ningún aviso. Por eso se reporta.
        captureAiSchemaFailure(schemaError, {
          endpoint: '/api/teacher/programs/extract',
          fallback: modo === 'archivo' ? 'none' : 'heuristic',
          finishReason: (schemaError as { finishReason?: string } | null)?.finishReason,
          uso: 'extraer_programa',
        })
      }
      // El intento fallido igual se facturó (LS414: con los tokens que gastó).
      await guard.fail(gastado ?? usoDelError(schemaError))
      // Sin texto no hay heurístico posible: la imagen o el escaneo sólo los
      // lee el modelo.
      if (modo === 'archivo') {
        // BA3: si la IA no responde, no es que el archivo no se pueda leer: se le dice qué pasa.
        if (esIaNoDisponible(schemaError) && !esTiempoAgotado(schemaError)) return { status: 503, body: { ...cuerpoIaNoDisponible() } }
        return { status: 422, body: { error: NO_SE_PUDO_LEER } }
      }
      // D1: también el heurístico parte los temas largos (antes no pasaba por acá).
      const heuristico = parseHeuristicProgram(clippedText)
      parsedProgram = { ...heuristico, units: granularizarUnidades(heuristico.units) }
      extractionMethod = 'heuristic'
    }

    // LS286: los archivos vencen a las 24 h pero nada los borraba (el cron de /cleanup-temp no está programado y /api/teacher/*
    // pide sesión): quedaban para siempre en la base. Cada subida barre los vencidos (hay índice por `expires_at`); si falla, no importa.
    try {
      await sql`DELETE FROM teacher_program_uploads WHERE expires_at <= NOW()`
    } catch (limpiezaError) {
      console.warn('No se pudieron borrar los archivos temporales vencidos', errorParaLog(limpiezaError))
    }
    try {
      await sql`
        INSERT INTO teacher_program_uploads (
          user_id,
          file_name,
          mime_type,
          file_size_bytes,
          file_data,
          created_at,
          expires_at
        )
        VALUES (
          ${userId},
          ${file.name},
          ${file.type},
          ${file.size},
          ${fileBuffer},
          NOW(),
          NOW() + INTERVAL '24 hours'
        )
      `
    } catch (uploadError) {
      console.error('No se pudo persistir temporalmente el archivo del programa', errorParaLog(uploadError))
    }

    // Ronda T · A2: el área. La de la IA si vino segura; si no, la inferida
    // por palabras clave con el nombre del archivo y las unidades.
    const conArea = completarAreaDelPrograma({
      materia: file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '),
      perfil:
        extractionMethod === 'ai' && parsedProgram.area
          ? { area: parsedProgram.area, areaConfianza: parsedProgram.areaConfianza ?? 0.5, areaOrigen: 'ia' as const }
          : {},
      unidades: normalizeUnits(parsedProgram),
    })
    const normalizedUnits = conArea.unidades
    const quality = estimateConfidence(parsedProgram, extractionMethod)

    return {
      status: 200,
      body: {
      sourceFileName: file.name,
      sourceMimeType: normalizedMimeType,
      sourceFileSizeBytes: file.size,
      units: normalizedUnits,
      extractionMethod,
      extractionConfidence: quality.confidence,
      lowConfidence: quality.lowConfidence,
      summary: {
        unitCount: quality.unitCount,
        topicCount: quality.topicCount,
      },
      area: conArea.perfil.area,
      areaConfianza: conArea.perfil.areaConfianza,
      areaOrigen: conArea.perfil.areaOrigen,
      // Sólo si salió de la IA: el heurístico no lee nivel ni año.
      nivelSugerido:
        extractionMethod === 'ai' ? leerNivelSugerido({ nivel: parsedProgram.nivel, grado: parsedProgram.grado }) : null,
      },
    }
}

export async function POST(req: Request) {
  const hasta = Date.now() + PLAZO_TOTAL_DE_LA_LECTURA_MS
  // LS240b: la fila de uso reservada por el guard, para cerrarla en los catch externos si algo salta antes de que se cierre sola.
  let guardAbierto: { fail: () => Promise<void> } | null = null
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!viewer || !userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const isTeacher = await esDocenteEnLaBase(userId)
    if (!isTeacher) {
      return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenSubirProgramas }, { status: 403 })
    }

    // Plan vencido: modo solo lectura (lib/planes.ts).
    const bloqueo = await bloqueoParaGenerar(userId, viewer.email ?? null)
    if (bloqueo) return bloqueo

    // LS381: el pedido que ya declara más de lo que cabe no se junta en memoria; y un cuerpo que no es un formulario es un 400, no un 500.
    if (pedidoDeclaraMasDe(req, PESO_MAXIMO_BYTES)) return NextResponse.json({ error: mensajeDePesoExcedido(Number(req.headers.get('content-length'))) }, { status: 413 })
    const formData = await req.formData().catch(() => null)
    const subido = formData?.get('file') ?? null
    const file = subido !== null && typeof subido !== 'string' ? subido : null

    if (!file) {
      return NextResponse.json({ error: ERRORES_API.faltaSubirUnArchivo2 }, { status: 400 })
    }

    const validTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'image/png',
      'image/jpeg',
    ]

    const normalizedMimeType = normalizarMimeDePrograma(file.name, file.type)

    if (!validTypes.includes(normalizedMimeType)) {
      return NextResponse.json({ error: ERRORES_API.soloSeAceptanPdfDocxDoc }, { status: 400 })
    }

    if (file.size > PESO_MAXIMO_BYTES) {
      return NextResponse.json({ error: mensajeDePesoExcedido(file.size) }, { status: 400 })
    }

    // BK1: la cabecera tiene que ser la del tipo; un archivo que no lo es no abre el guard.
    if (!cabeceraCoincideConElTipo(normalizedMimeType, new Uint8Array(await file.slice(0, BYTES_DE_CABECERA).arrayBuffer()))) {
      return NextResponse.json({ error: LECTURA_DE_PROGRAMA.archivoNoCoincide }, { status: 400 })
    }

    const leido = await leerArchivo(file, normalizedMimeType)
    if ('error' in leido) return NextResponse.json({ error: leido.error }, { status: 422 })

    // Tipo, tamaño y lectura ya resueltos: un archivo rechazado no consume cupo. El rol
    // va explícito porque requireTeacher acaba de leerlo de la base, y el JWT
    // podría estar desactualizado si el docente cambió de rol recién.
    const guard = await guardAiCall({ bucket: 'program_extraction', actor: 'docente', uso: 'extraer_programa' })
    if (!guard.ok) return guard.response
    guardAbierto = guard

    // Con `Accept: application/x-ndjson` la respuesta va contando las etapas
    // mientras ocurren: el spinner mudo es donde más docentes abandonan. Sin
    // ese encabezado responde como siempre, de una vez.
    if (req.headers.get('accept')?.includes(TIPO_DE_PROGRESO)) {
      const codificador = new TextEncoder()
      const flujo = new ReadableStream<Uint8Array>({
        async start(controlador) {
          // LS240b: nada se encola sobre un stream cerrado (el cliente se fue, o ya terminó).
          let cerrado = false
          const avisar = (evento: EventoDeLectura) => {
            if (cerrado) return
            try {
              controlador.enqueue(codificador.encode(`${JSON.stringify(evento)}\n`))
            } catch {
              cerrado = true
            }
          }
          // LS240b: mientras espera al modelo no hay etapas nuevas; el latido le dice al cliente que sigue vivo.
          const pararLatido = iniciarLatido(() => avisar({ etapa: 'latido' }), INTERVALO_DEL_LATIDO_MS)
          try {
            const resultado = await procesarArchivo({ file, leido, normalizedMimeType, userId, guard, avisar, hasta })
            if (resultado.status === 200) {
              avisar({ etapa: 'listo', resultado: resultado.body })
            } else {
              avisar({ etapa: 'error', error: String(resultado.body.error), status: resultado.status })
            }
          } catch (error) {
            captureRouteFailure(error, {
              endpoint: '/api/teacher/programs/extract',
              status: 500,
              operation: 'extract_program',
              uso: 'extraer_programa',
            })
            // LS240b: sin esto la fila quedaba «pending» para siempre (no pisa un cierre ya hecho).
            // Si la base falla, el aviso de error al cliente igual tiene que salir.
            await cerrarComoFallida(guard)
            if (esIaNoDisponible(error)) avisar({ etapa: 'error', error: cuerpoIaNoDisponible().error, status: 503 })
            else avisar({ etapa: 'error', error: ERRORES_API.noPudimosProcesarElArchivoProba, status: 500 })
          } finally {
            pararLatido()
            cerrado = true
            try {
              controlador.close()
            } catch {
              // ya estaba cerrado
            }
          }
        },
      })
      return new Response(flujo, {
        headers: { 'Content-Type': `${TIPO_DE_PROGRESO}; charset=utf-8`, 'Cache-Control': 'no-store' },
      })
    }

    const resultado = await procesarArchivo({ file, leido, normalizedMimeType, userId, guard, avisar: () => {}, hasta })
    return NextResponse.json(resultado.body, { status: resultado.status })
  } catch (error) {
    captureRouteFailure(error, {
      endpoint: '/api/teacher/programs/extract',
      status: 500,
      operation: 'extract_program',
      uso: 'extraer_programa',
    })
    // LS240b: si el guard ya reservó la fila y algo saltó antes de cerrarla, se cierra (idempotente).
    // el cierre nunca tumba la respuesta; si falla, cerrarComoFallida lo avisa (LS318)
    if (guardAbierto) await cerrarComoFallida(guardAbierto as { fail: () => Promise<void> })
    if (esIaNoDisponible(error)) return respuestaIaNoDisponible()
    return NextResponse.json(
      {
        error: ERRORES_API.noPudimosProcesarElArchivoProba,
      },
      { status: 500 }
    )
  }
}
