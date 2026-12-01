/**
 * Evaluador externo («a ciegas»): cuando no hay API de Claude, un agente humano o
 * de otra sesión puede hacer de evaluador.
 *
 * Se exporta, por persona, un JSON con lo que un evaluador necesita y NADA más:
 * la persona, el programa, la rúbrica de sus dimensiones, las preguntas y el
 * formato de respuesta. No lleva los defectos esperados de la calibración ni los
 * hallazgos del lint: el evaluador no puede copiar la respuesta.
 *
 * Ida y vuelta: el evaluador completa `findings` y `summary` en una copia del
 * mismo archivo y se lo importa con `--importar-hallazgos=`. Como el archivo
 * trae las preguntas, la importación no necesita volver a generar nada.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { z } from 'zod/v4'
import type { Question } from '../../../lib/types'
import { CALIBRATION_CONTROL_PERSONAS, PERSONAS, dimensionsForPersona, type Persona } from '../../../lib/qa/personas'
import {
  DIMENSION_RUBRICS,
  SEVERITY_ANCHORS,
  evaluationSchema,
  validateFindings,
  type Finding,
  type LlmDimension,
} from '../../../lib/qa/rubric'

export const VERSION_ARCHIVO_CIEGO = 1

/**
 * Identidad a ciegas de una persona de CALIBRACIÓN. El id y el label reales delatan al control
 * («control-secundario-matematica», «CONTROL de calibración»): un evaluador que lo lee ya sabe que tiene que
 * callarse. En los archivos de calibración se muestra un alias que no se puede deducir del id; la importación lo
 * mapea de vuelta mirando las personas conocidas (el mapa vive acá, nunca en el archivo).
 */
export function aliasDePersona(personaId: string): string {
  return 'cal-' + createHash('sha256').update('maestria-qa-ciego:' + personaId).digest('hex').slice(0, 8)
}

/** El id real de una persona a partir de lo que trae un archivo (id real o alias). */
export function personaIdDesdeAlias(idOAlias: string): string {
  const todas = [...PERSONAS, ...CALIBRATION_CONTROL_PERSONAS]
  return todas.find((p) => p.id === idOAlias || aliasDePersona(p.id) === idOAlias)?.id ?? idOAlias
}

function labelNeutro(persona: Persona): string {
  return persona.nivel + ' · ' + persona.materias[0] + (persona.carrera ? ' · ' + persona.carrera : '') + ' (' + persona.grado + ')'
}

export interface ArchivoCiego {
  version: typeof VERSION_ARCHIVO_CIEGO
  tipo: 'corrida' | 'calibracion'
  persona: string
  label: string
  nivel: string
  grado: string
  carrera: string | null
  materias: string[]
  /** Texto del programa oficial (de `curriculum`), uno por materia. */
  programa: string
  dimensiones: { id: LlmDimension; rubrica: string }[]
  escalaDeSeveridad: string
  /** Mirada del experto de la persona (lo que el evaluador de Claude recibe como `expertRubric`). */
  perfilDelEvaluador: string
  instrucciones: string
  formatoDeRespuesta: string
  preguntas: Question[]
  /** Paralelos a `preguntas`: de qué materia y de qué cuestionario salió cada una. Sólo en `corrida`. */
  materiaDeCadaPregunta?: string[]
  cuestionarioDeCadaPregunta?: number[]
  /** A completar por el evaluador. */
  findings: { dimension: LlmDimension; severity: 'critical' | 'major' | 'minor'; questionIndex: number; justification: string }[]
  summary: string
}

const INSTRUCCIONES = [
  'Sos el evaluador. Juzgá cada pregunta de `preguntas` con la rúbrica de `dimensiones`, desde la mirada de `perfilDelEvaluador`.',
  'Un finding por defecto concreto en una pregunta concreta. Una pregunta sin defectos no genera ningún finding: el silencio es una respuesta válida.',
  '`questionIndex` es 0-based sobre `preguntas`, en el orden del archivo.',
  '`justification`: una sola oración, concreta, citando lo que está mal. `summary`: 2 a 4 oraciones sobre el conjunto, nombrando el patrón que se repite.',
  'No evalúes ortografía ni LaTeX (lo revisa un chequeo determinista aparte).',
  'Completá `findings` y `summary` en una copia de este archivo, sin tocar nada más, y no busques ni uses información fuera de este archivo.',
].join('\n')

const FORMATO = 'findings: [{ "dimension": <id de una de las dimensiones>, "severity": "critical" | "major" | "minor", "questionIndex": <entero>, "justification": <una oración> }]; summary: <texto>'

export function armarArchivoCiego(input: {
  persona: Persona
  tipo: ArchivoCiego['tipo']
  materias: string[]
  programa: string
  preguntas: Question[]
  materiaDeCadaPregunta?: string[]
  cuestionarioDeCadaPregunta?: number[]
}): ArchivoCiego {
  const { persona } = input
  const dims = dimensionsForPersona(persona)
  return {
    version: VERSION_ARCHIVO_CIEGO,
    tipo: input.tipo,
    persona: input.tipo === 'calibracion' ? aliasDePersona(persona.id) : persona.id,
    label: input.tipo === 'calibracion' ? labelNeutro(persona) : persona.label,
    nivel: persona.nivel,
    grado: persona.grado,
    carrera: persona.carrera,
    materias: input.materias,
    programa: input.programa,
    dimensiones: dims.map((id) => ({ id, rubrica: DIMENSION_RUBRICS[id] })),
    escalaDeSeveridad: SEVERITY_ANCHORS,
    perfilDelEvaluador: persona.expertRubric,
    instrucciones: INSTRUCCIONES,
    formatoDeRespuesta: FORMATO,
    // Se copian: el archivo es un contrato, no una vista de lo que sigue mutando en memoria.
    preguntas: JSON.parse(JSON.stringify(input.preguntas)) as Question[],
    ...(input.materiaDeCadaPregunta ? { materiaDeCadaPregunta: input.materiaDeCadaPregunta } : {}),
    ...(input.cuestionarioDeCadaPregunta ? { cuestionarioDeCadaPregunta: input.cuestionarioDeCadaPregunta } : {}),
    findings: [],
    summary: '',
  }
}

export interface HallazgosImportados {
  persona: string
  findings: Finding[]
  /** Los que apuntaban a una pregunta inexistente o a una dimensión que no aplica a la persona. */
  descartados: number
  summary: string
  /** Presentes si el archivo traía las preguntas (el de una corrida); en calibración se toman del fixture. */
  archivo: Partial<ArchivoCiego>
}

const hallazgosSchema = z.object({
  persona: z.string().min(1),
  findings: evaluationSchema.shape.findings,
  summary: evaluationSchema.shape.summary.default(''),
})

/**
 * Lee lo que devolvió un evaluador externo. Acepta un archivo (`ArchivoCiego` completado), una lista de archivos
 * o un mapa `{ "<persona>": { findings, summary } }`. Valida contra `evaluationSchema` y descarta, contando,
 * lo que no se puede atribuir (índice fuera de rango o dimensión que no aplica a la persona).
 */
export function leerHallazgosImportados(
  raw: unknown,
  opciones: {
    personaPorId: (id: string) => Persona
    cantidadDePreguntas: (persona: string, archivo: Partial<ArchivoCiego>) => number
    /** Qué clase de archivo se espera: no se importa una calibración como corrida ni al revés. */
    tipoEsperado?: ArchivoCiego['tipo']
  }
): HallazgosImportados[] {
  const items: { persona: string; body: unknown; archivo: Partial<ArchivoCiego> }[] = []
  const agregar = (obj: unknown, personaPorDefecto?: string) => {
    if (!obj || typeof obj !== 'object') throw new Error('El archivo de hallazgos no es un objeto JSON.')
    const o = obj as Record<string, unknown>
    items.push({ persona: String(o.persona ?? personaPorDefecto ?? ''), body: o, archivo: o as Partial<ArchivoCiego> })
  }

  if (Array.isArray(raw)) {
    raw.forEach((item) => agregar(item))
  } else if (raw && typeof raw === 'object' && 'findings' in raw) {
    agregar(raw)
  } else if (raw && typeof raw === 'object') {
    for (const [persona, value] of Object.entries(raw as Record<string, unknown>)) agregar(value, persona)
  } else {
    throw new Error('El archivo de hallazgos no es un objeto JSON.')
  }

  const vistas = new Set<string>()
  return items.map(({ persona: personaCruda, body, archivo }) => {
    const persona = personaCruda ? personaIdDesdeAlias(personaCruda) : ''
    if (!persona) throw new Error('Falta `persona` en el archivo de hallazgos (el evaluador tiene que devolver el archivo completo).')
    if (vistas.has(persona)) throw new Error('Hay más de un archivo de hallazgos para "' + persona + '": importá uno solo por persona.')
    vistas.add(persona)
    if (opciones.tipoEsperado && archivo.tipo && archivo.tipo !== opciones.tipoEsperado) {
      throw new Error('El archivo de "' + persona + '" es de tipo "' + archivo.tipo + '" y acá se espera "' + opciones.tipoEsperado + '".')
    }
    const n = Array.isArray(archivo.preguntas) ? archivo.preguntas.length : null
    for (const campo of ['materiaDeCadaPregunta', 'cuestionarioDeCadaPregunta'] as const) {
      const v = archivo[campo]
      if (v !== undefined && (!Array.isArray(v) || (n !== null && v.length !== n))) {
        throw new Error('El archivo de "' + persona + '": `' + campo + '` tiene que tener una entrada por pregunta (' + n + ').')
      }
    }
    if (n !== null && n !== opciones.cantidadDePreguntas(persona, archivo)) {
      throw new Error('El archivo de "' + persona + '" trae ' + n + ' pregunta(s) y se esperaban ' + opciones.cantidadDePreguntas(persona, archivo) + ': no es el que se exportó.')
    }
    const crudo = body as { findings?: unknown; summary?: unknown }
    if (Array.isArray(crudo.findings) && crudo.findings.length === 0 && !String(crudo.summary ?? '').trim()) {
      throw new Error('El archivo de "' + persona + '" no está completado: `findings` y `summary` vienen vacíos. Si no hay defectos, dejá findings vacío pero escribí el summary.')
    }
    const parsed = hallazgosSchema.safeParse({ ...(body as object), persona })
    if (!parsed.success) {
      throw new Error(`Los hallazgos de "${persona}" no cumplen el formato (${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}).`)
    }
    const dims = dimensionsForPersona(opciones.personaPorId(persona))
    const total = opciones.cantidadDePreguntas(persona, archivo)
    const stamped: Finding[] = parsed.data.findings.map((f) => ({ ...f, source: 'model' as const }))
    const { valid, dropped } = validateFindings(stamped, total)
    const aplicables = valid.filter((f) => (dims as string[]).includes(f.dimension))
    return {
      persona,
      findings: aplicables,
      descartados: dropped.length + (valid.length - aplicables.length),
      summary: parsed.data.summary,
      archivo,
    }
  })
}

/** Nombre de archivo del ciego de una persona. */
export function nombreArchivoCiego(personaId: string, tipo: ArchivoCiego['tipo']): string {
  return tipo === 'calibracion' ? 'calibracion-' + aliasDePersona(personaId) + '.ciego.json' : personaId + '.ciego.json'
}

/**
 * Lee un archivo, o de una carpeta sólo los `*.ciego.json` / `*.hallazgos.json` del tipo pedido (los de
 * calibración empiezan con `calibracion-`), como lista de objetos crudos. Un archivo dado explícito se lee tal cual.
 */
export function leerArchivosImportados(ruta: string, tipo?: ArchivoCiego['tipo']): unknown[] {
  const abs = resolve(ruta)
  const archivos = statSync(abs).isDirectory()
    ? readdirSync(abs)
        .filter((f) => /.(ciego|hallazgos).json$/.test(f))
        .filter((f) => (tipo === undefined ? true : tipo === 'calibracion' ? f.startsWith('calibracion-') : !f.startsWith('calibracion-')))
        .map((f) => join(abs, f))
    : [abs]
  if (archivos.length === 0) throw new Error('No hay archivos *.ciego.json ni *.hallazgos.json' + (tipo ? ' de tipo ' + tipo : '') + ' en ' + basename(abs) + '.')
  return archivos.flatMap((a) => {
    const raw = JSON.parse(readFileSync(a, 'utf8')) as unknown
    return Array.isArray(raw) ? raw : [raw]
  })
}
