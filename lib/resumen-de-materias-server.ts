import { sql } from '@/lib/db'
import { estadoPorTema, type ResultadoDeTema } from '@/lib/autodidacta'
import { nivelDelTema, progresoPorUnidad, type EstadoConConteo } from '@/lib/autodidacta-progreso'
import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { normalizeUnits } from '@/lib/teacher-programs'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import type { ProgramUnit } from '@/lib/types'

/** BX5 · Cuántas materias activas se resumen de una vez (las más cercanas al examen primero). Un alumno real tiene 3-6. */
export const MAX_MATERIAS_EN_EL_RESUMEN = 30
/** Cuántos temas «para reforzar primero» trae cada materia. */
export const TEMAS_FLOJOS_POR_MATERIA = 2

export interface ResumenDeMateria {
  id: number
  nombre: string
  fechaExamen: string | null
  temasTotal: number
  bien: number
  /** Temas con datos y todavía sin firmeza (Regular o Flojo): los que conviene reforzar. */
  reforzar: number
  sinDatos: number
  /** Los más flojos (primero los de menor proporción de aciertos), para «Practicar». */
  flojos: string[]
  /** Si hubo algún resultado (diagnóstico, práctica o simulacro). */
  hayResultados: boolean
  unidades: ProgramUnit[]
  estados: EstadoConConteo[]
}

export interface ResumenDeMaterias {
  materias: ResumenDeMateria[]
  /** true si había más activas que `MAX_MATERIAS_EN_EL_RESUMEN`. */
  hayMas: boolean
}

/** Puro: arma el resumen de una materia con sus unidades y resultados. */
export function resumirMateria(
  base: { id: number; nombre: string; fechaExamen: string | null; unidades: ProgramUnit[] },
  resultados: readonly { por_tema: readonly ResultadoDeTema[] }[],
): ResumenDeMateria {
  const temas = base.unidades.flatMap((u) => u.topics.map((t) => t.name))
  const estados = estadoPorTema(temas, resultados)
  const grupos = progresoPorUnidad(base.unidades, estados)
  const bien = grupos.reduce((s, g) => s + g.resumen.bien, 0)
  const sinDatos = grupos.reduce((s, g) => s + g.resumen.sinDatos, 0)
  const reforzar = grupos.reduce((s, g) => s + g.resumen.regular + g.resumen.flojo, 0)
  const flojos = estados
    .filter((e) => nivelDelTema(e) === 'flojo')
    .sort((a, b) => a.correctas / Math.max(1, a.total) - b.correctas / Math.max(1, b.total))
    .slice(0, TEMAS_FLOJOS_POR_MATERIA)
    .map((e) => e.tema)
  return {
    id: base.id,
    nombre: base.nombre,
    fechaExamen: base.fechaExamen,
    temasTotal: temas.length,
    bien,
    reforzar,
    sinDatos,
    flojos,
    hayResultados: resultados.length > 0,
    unidades: base.unidades,
    estados,
  }
}

/** Sin `detalle`, solo los conteos: las unidades y los estados completos no viajan. */
function sinDetalle(m: ResumenDeMateria, conDetalle: boolean): ResumenDeMateria {
  return conDetalle ? m : { ...m, unidades: [], estados: [] }
}

/**
 * BX5 · El estado por tema de TODAS las materias personales activas del alumno en dos consultas (materias y resultados con
 * `ANY(ids)`), sin N+1. Sin la migración 040, vacío (la app funciona como antes).
 */
export async function leerResumenDeMaterias(userId: string, opciones: { detalle?: boolean } = {}): Promise<ResumenDeMaterias> {
  const conDetalle = opciones.detalle !== false
  try {
    const filas = (await sql`
      SELECT id, subject_name, fecha_examen, units
      FROM teacher_programs
      WHERE user_id = ${userId} AND personal = TRUE AND status = 'active'
      ORDER BY fecha_examen ASC NULLS LAST, id DESC
      LIMIT ${MAX_MATERIAS_EN_EL_RESUMEN + 1}
    `) as Record<string, unknown>[]
    const hayMas = filas.length > MAX_MATERIAS_EN_EL_RESUMEN
    const elegidas = filas.slice(0, MAX_MATERIAS_EN_EL_RESUMEN)
    if (elegidas.length === 0) return { materias: [], hayMas: false }
    const ids = elegidas.map((f) => Number(f.id))
    const resultados = (await sql`
      SELECT program_id, por_tema FROM autodidacta_resultados
      WHERE user_id = ${userId} AND program_id = ANY(${ids}) ORDER BY creado_el
    `) as { program_id: number; por_tema: ResultadoDeTema[] }[]
    const porMateria = new Map<number, { por_tema: ResultadoDeTema[] }[]>()
    for (const r of resultados) {
      const lista = porMateria.get(Number(r.program_id)) ?? []
      lista.push({ por_tema: Array.isArray(r.por_tema) ? r.por_tema : [] })
      porMateria.set(Number(r.program_id), lista)
    }
    return {
      hayMas,
      materias: elegidas.map((f) =>
        sinDetalle(
          resumirMateria(
            { id: Number(f.id), nombre: String(f.subject_name), fechaExamen: fechaDeColumna(f.fecha_examen), unidades: normalizeUnits(f.units) },
            porMateria.get(Number(f.id)) ?? [],
          ),
          conDetalle,
        ),
      ),
    }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return { materias: [], hayMas: false }
    throw error
  }
}
