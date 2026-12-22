import { sql } from '@/lib/db'
import { huellaDePregunta } from '@/lib/banco-huella'
import { captureRouteFailure } from '@/lib/observability'
import { numericSignature } from '@/lib/question-dedup'
import { normalizeUnits } from '@/lib/teacher-programs'
import type { ProgramUnit } from '@/lib/types'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import {
  aptaParaElBanco,
  claveDeTema,
  motivoDeNoAptaParaElBanco,
  type MotivoDeNoApta,
  type OrigenDeBanco,
  type VerificacionDeBanco,
} from '@/lib/programas-compartidos-banco'

/**
 * COM2a · El banco de preguntas por programa compartido: la parte con base (migración 080).
 *
 * LA VÁLVULA: sin la 080 (`tieneLa080`) el banco no existe. Cada función devuelve vacío o `false` y nunca lanza por eso ni por
 * una lectura que falla: la práctica sigue generando como hoy. Quien llama decide además con `MAESTRIA_BANCO_DEL_PROGRAMA`.
 * Nada de acá toca `lib/banco*.ts` (el Banco de la docente): solo se usa `huellaDePregunta`.
 */

let confirmada080 = false
let sinTablasDesde080 = 0
let fallo080 = 0
const RECORDAR_EL_NO_MS080 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS080 = 10 * 1000

/** Si la 080 corrió (las tres tablas del banco). Recuerda el sí para siempre y el no unos 5 minutos. Ante un error es «no». */
export async function tieneLa080(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada080) return true
  if (sinTablasDesde080 && ahora - sinTablasDesde080 < RECORDAR_EL_NO_MS080) return false
  if (fallo080 && ahora - fallo080 < RECORDAR_EL_FALLO_MS080) return false
  try {
    const filas = (await sql`
      SELECT to_regclass('banco_programa_preguntas') AS preguntas,
             to_regclass('banco_programa_servidas') AS servidas,
             to_regclass('banco_programa_lotes') AS lotes
    `) as { preguntas: string | null; servidas: string | null; lotes: string | null }[]
    const f = filas[0]
    confirmada080 = Boolean(f?.preguntas && f?.servidas && f?.lotes)
    sinTablasDesde080 = confirmada080 ? 0 : ahora
    fallo080 = 0
    return confirmada080
  } catch (error) {
    avisarFalloDeValvula('tieneLa080', error)
    fallo080 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa080(): void {
  confirmada080 = false
  sinTablasDesde080 = 0
  fallo080 = 0
}

/** Una lectura o escritura del banco que falla (la 080 a medias, la base) se trata como «no hay banco»: se avisa y se devuelve `vacio`. */
async function conValvula<T>(operacion: string, vacio: T, hacer: () => Promise<T>): Promise<T> {
  if (!(await tieneLa080())) return vacio
  try {
    return await hacer()
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/programas-compartidos-banco-server', operation: operacion })
    return vacio
  }
}

export interface StockDeTema {
  temaClave: string
  temaNombre: string
  unidadClave: string
  activas: number
}

/** Las preguntas activas por tema de un programa. */
export function stockDelPrograma(programaId: number): Promise<StockDeTema[]> {
  return conValvula('stockDelPrograma', [], async () => {
    const filas = (await sql`
      SELECT tema_clave, MIN(tema_nombre) AS tema_nombre, MIN(unidad_clave) AS unidad_clave, COUNT(*)::int AS activas
      FROM banco_programa_preguntas
      WHERE programa_id = ${programaId} AND estado = 'activa'
      GROUP BY tema_clave
      ORDER BY MIN(unidad_clave), tema_clave
    `) as { tema_clave: string; tema_nombre: string; unidad_clave: string; activas: number }[]
    return filas.map((f) => ({ temaClave: f.tema_clave, temaNombre: f.tema_nombre, unidadClave: f.unidad_clave, activas: Number(f.activas) }))
  })
}

export interface PreguntaDelBancoDelPrograma {
  id: number
  temaClave: string
  temaNombre: string
  tipo: string
  pregunta: Record<string, unknown>
  huella: string
  firmaNumerica: string | null
  verificacion: VerificacionDeBanco
}

/**
 * Las preguntas activas de un tema. Al servir se vuelve a pasar `aptaParaElBanco` (barato, sin IA): una pregunta que entró antes
 * de que cambiara una regla deja de salir.
 */
export function preguntasDelTema(programaId: number, temaClave: string): Promise<PreguntaDelBancoDelPrograma[]> {
  return conValvula('preguntasDelTema', [], async () => {
    const filas = (await sql`
      SELECT id, tema_clave, tema_nombre, tipo, pregunta, huella, firma_numerica, verificacion
      FROM banco_programa_preguntas
      WHERE programa_id = ${programaId} AND tema_clave = ${temaClave} AND estado = 'activa'
      ORDER BY id
    `) as {
      id: number
      tema_clave: string
      tema_nombre: string
      tipo: string
      pregunta: Record<string, unknown>
      huella: string
      firma_numerica: string | null
      verificacion: VerificacionDeBanco
    }[]
    return filas
      .filter((f) => aptaParaElBanco(f.pregunta))
      .map((f) => ({
        id: Number(f.id),
        temaClave: f.tema_clave,
        temaNombre: f.tema_nombre,
        tipo: f.tipo,
        pregunta: f.pregunta,
        huella: f.huella,
        firmaNumerica: f.firma_numerica,
        verificacion: f.verificacion,
      }))
  })
}

/** Los ids de las preguntas de este programa que ya le salieron a la persona. */
export function servidasDe(userId: string, programaId: number): Promise<number[]> {
  return conValvula('servidasDe', [], async () => {
    const filas = (await sql`
      SELECT s.pregunta_id
      FROM banco_programa_servidas s
      JOIN banco_programa_preguntas p ON p.id = s.pregunta_id
      WHERE s.user_id = ${userId} AND p.programa_id = ${programaId}
    `) as { pregunta_id: number }[]
    return filas.map((f) => Number(f.pregunta_id))
  })
}

/** Anota lo que le salió a la persona. Idempotente. Devuelve cuántas filas nuevas. */
export function marcarServidas(userId: string, ids: number[]): Promise<number> {
  const limpias = [...new Set(ids.filter((i) => Number.isInteger(i) && i > 0))]
  if (limpias.length === 0) return Promise.resolve(0)
  return conValvula('marcarServidas', 0, async () => {
    const filas = (await sql`
      INSERT INTO banco_programa_servidas (user_id, pregunta_id)
      SELECT ${userId}, id FROM unnest(${limpias}::int[]) AS id
      ON CONFLICT (user_id, pregunta_id) DO NOTHING
      RETURNING pregunta_id
    `) as unknown[]
    return filas.length
  })
}

export interface PreguntaParaSumar {
  unidadNombre: string
  temaNombre: string
  /** La pregunta como sale del generador, ya verificada. */
  pregunta: Record<string, unknown>
  verificacion: VerificacionDeBanco
  modelo: string
}

export interface ResultadoDeSumar {
  /** Filas nuevas. */
  nuevas: number
  /** Ya estaban (misma huella). */
  repetidas: number
  /** La misma firma numérica en el mismo tema. */
  parecidas: number
  /** No pasan `aptaParaElBanco`, por motivo. */
  noAptas: Partial<Record<MotivoDeNoApta | 'sin-tema' | 'sin-verificar', number>>
}

const sumarVacio = (): ResultadoDeSumar => ({ nuevas: 0, repetidas: 0, parecidas: 0, noAptas: {} })

/**
 * Suma preguntas verificadas al banco de un programa. Idempotente por huella (`UNIQUE (programa_id, huella)`), y antes de
 * insertar aplica la dedup del tema: la misma firma numérica que una activa del mismo tema no entra. Sin la 080, no hace nada.
 * Nunca entra una sin verificar, una sin tema o una que no pasa `aptaParaElBanco`.
 */
export function sumarAlBanco(programaId: number, preguntas: PreguntaParaSumar[], origen: OrigenDeBanco): Promise<ResultadoDeSumar> {
  return conValvula('sumarAlBanco', sumarVacio(), async () => {
    const resultado = sumarVacio()
    const contar = (motivo: keyof ResultadoDeSumar['noAptas']) => {
      resultado.noAptas[motivo] = (resultado.noAptas[motivo] ?? 0) + 1
    }

    const candidatas: { p: PreguntaParaSumar; unidadClave: string; temaClave: string; huella: string; firma: string | null }[] = []
    for (const p of preguntas) {
      const temaClave = claveDeTema(p.temaNombre)
      const unidadClave = claveDeTema(p.unidadNombre)
      if (!temaClave || !unidadClave) {
        contar('sin-tema')
        continue
      }
      if (p.verificacion !== 'ok' && p.verificacion !== 'no_aplica') {
        contar('sin-verificar')
        continue
      }
      const motivo = motivoDeNoAptaParaElBanco(p.pregunta)
      if (motivo) {
        contar(motivo)
        continue
      }
      candidatas.push({
        p,
        unidadClave,
        temaClave,
        huella: huellaDePregunta(p.pregunta),
        firma: numericSignature({ question: String(p.pregunta.question ?? ''), topic: temaClave }),
      })
    }
    if (candidatas.length === 0) return resultado

    // Las firmas que ya tiene cada tema activo (una sola lectura).
    const temas = [...new Set(candidatas.map((c) => c.temaClave))]
    const existentes = (await sql`
      SELECT tema_clave, firma_numerica FROM banco_programa_preguntas
      WHERE programa_id = ${programaId} AND tema_clave = ANY(${temas}::text[]) AND estado = 'activa' AND firma_numerica IS NOT NULL
    `) as { tema_clave: string; firma_numerica: string }[]
    const firmasPorTema = new Map<string, Set<string>>(temas.map((t) => [t, new Set<string>()]))
    for (const f of existentes) firmasPorTema.get(f.tema_clave)?.add(f.firma_numerica)

    // La dedup del tema, también dentro de la misma tanda: la primera de cada firma entra y las parecidas no.
    const paraInsertar = candidatas.filter((c) => {
      const firmas = firmasPorTema.get(c.temaClave) as Set<string>
      if (c.firma && firmas.has(c.firma)) {
        resultado.parecidas++
        return false
      }
      if (c.firma) firmas.add(c.firma)
      return true
    })
    if (paraInsertar.length === 0) return resultado

    // Una sola escritura. `ON CONFLICT (programa_id, huella) DO NOTHING` descarta las que ya estaban, y las repetidas de la tanda.
    const filas = (await sql`
      INSERT INTO banco_programa_preguntas
        (programa_id, unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, firma_numerica, verificacion, origen, modelo)
      SELECT ${programaId}, x.unidad_clave, x.tema_clave, x.tema_nombre, x.tipo, x.pregunta::jsonb, x.huella, NULLIF(x.firma, ''), x.verificacion, ${origen}, x.modelo
      FROM unnest(
        ${paraInsertar.map((c) => c.unidadClave)}::text[], ${paraInsertar.map((c) => c.temaClave)}::text[], ${paraInsertar.map((c) => c.p.temaNombre)}::text[],
        ${paraInsertar.map((c) => String(c.p.pregunta.type))}::text[], ${paraInsertar.map((c) => JSON.stringify(c.p.pregunta))}::text[],
        ${paraInsertar.map((c) => c.huella)}::text[], ${paraInsertar.map((c) => c.firma ?? '')}::text[], ${paraInsertar.map((c) => c.p.verificacion)}::text[],
        ${paraInsertar.map((c) => c.p.modelo)}::text[]
      ) AS x(unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, firma, verificacion, modelo)
      ON CONFLICT (programa_id, huella) DO NOTHING
      RETURNING id
    `) as unknown[]
    resultado.nuevas = filas.length
    resultado.repetidas = paraInsertar.length - filas.length
    return resultado
  })
}

/** Retira una pregunta del banco (deja de servirse, no se borra). Devuelve si la retiró. */
export function retirar(id: number, motivo: string): Promise<boolean> {
  return conValvula('retirar', false, async () => {
    const filas = (await sql`
      UPDATE banco_programa_preguntas
      SET estado = 'retirada', retirada_motivo = ${String(motivo).slice(0, 500)}
      WHERE id = ${id} AND estado = 'activa'
      RETURNING id
    `) as unknown[]
    return filas.length > 0
  })
}

export interface MateriaParaElBanco {
  programaId: number
  /** El programa es de un instituto (`institucion_id`). */
  programaConInstituto: boolean
  /** El temario del programa en el servidor (la autoridad de los temas que entran al banco). */
  temario: unknown
  /** La copia de la alumna: sus temas, con sus ids. */
  unidades: ProgramUnit[]
  area: string | null
  /** El nombre de la materia en la base (`teacher_programs.subject_name`). */
  subject: string
}

/** COM2d · Lo que el banco necesita de la materia personal: su programa compartido, el temario de éste y la copia de la alumna. null si no tiene programa o no hay 080. */
export function materiaParaElBanco(materiaId: number): Promise<MateriaParaElBanco | null> {
  return conValvula<MateriaParaElBanco | null>('materiaParaElBanco', null, async () => {
    const filas = (await sql`
      SELECT pc.id AS programa_id, pc.institucion_id, pc.temario, t.units, t.pedagogy_profile, t.subject_name
      FROM teacher_programs t
      JOIN programas_compartidos pc ON pc.id = (to_jsonb(t) ->> 'programa_compartido_id')::int
      WHERE t.id = ${materiaId}
    `) as { programa_id: number; institucion_id: number | null; temario: unknown; units: unknown; pedagogy_profile: unknown; subject_name: string }[]
    const f = filas[0]
    if (!f) return null
    const area = ((f.pedagogy_profile ?? {}) as { area?: unknown }).area
    return {
      programaId: Number(f.programa_id),
      programaConInstituto: f.institucion_id != null,
      temario: f.temario,
      unidades: normalizeUnits(f.units),
      area: typeof area === 'string' ? area : null,
      subject: String(f.subject_name ?? ''),
    }
  })
}
