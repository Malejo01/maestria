import { puedeGenerar } from '@/lib/autodidacta'
import { tarjetaDeMateria } from '@/lib/autodidacta-lista'
import { accesoParaGenerar, leerUsosPorMateria } from '@/lib/autodidacta-server'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { estadoPorTema, planHastaElExamen, practicoHoy, mananaDelPlan, paseVigente, type DiaDelPlan, type MananaDelPlan, type ResultadoDeTema } from '@/lib/autodidacta'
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
  /** CD3 · Temas con al menos una respuesta («Practicaste X de Y temas»). */
  practicados: number
  /** L58 (C694) · Con diagnóstico hecho: de los practicados, cuántos están en Bien. */
  bienPracticados?: number
  /** L58 (C694) · Solo hizo el diagnóstico. Solo viaja en true. */
  soloDiagnostico?: boolean
  /** CD3 · El día de hoy del plan (el mismo cálculo que «Para hoy» de la materia); null sin fecha o con el examen pasado. */
  hoy: Pick<DiaDelPlan, 'temas' | 'simulacro' | 'corto'> | null
  /** CD3 · Cuándo fue el último resultado (ISO); null sin resultados. */
  ultimaPractica: string | null
  /** CI2 · Hizo una práctica o un simulacro hoy (día argentino). */
  practicoHoy: boolean
  /** CI2 · Qué toca mañana (`plan[1]`). */
  manana: MananaDelPlan | null
  /** CJ7b · La materia no tiene pase vigente (la tarjeta no promete un simulacro para mañana). */
  sinPase: boolean
  /** C457 · No quedan prácticas gratis. Solo viaja en true, y solo si cambia lo que dice la tarjeta. */
  sinCupo?: boolean
  /** C457 · El cupo agotado es el mensual del básico del instituto. */
  cupoDelMes?: boolean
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
  base: { id: number; nombre: string; fechaExamen: string | null; unidades: ProgramUnit[]; paseHasta?: string | null },
  resultados: readonly { tipo?: string | null; por_tema: readonly ResultadoDeTema[]; creado_el?: Date | string | null }[],
  ahora: Date = new Date(),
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
  // L58 (C694): el diagnóstico dice cómo va, pero no es práctica.
  const practicas = resultados.filter((r) => r.tipo !== 'diagnostico')
  const conDiagnostico = practicas.length < resultados.length
  const practicados = new Set((conDiagnostico ? estadoPorTema(temas, practicas) : estados).filter((e) => e.total > 0).map((e) => e.tema))
  const ultimo = practicas.at(-1)?.creado_el
  const plan = base.fechaExamen ? planHastaElExamen({ temas: estados, hoy: ahora, fechaExamen: base.fechaExamen }) : []
  const dia = plan[0]
  return {
    id: base.id,
    nombre: base.nombre,
    fechaExamen: base.fechaExamen,
    practicados: practicados.size,
    ...(conDiagnostico ? { bienPracticados: estados.filter((e) => practicados.has(e.tema) && nivelDelTema(e) === 'bien').length } : {}),
    ...(conDiagnostico && practicas.length === 0 ? { soloDiagnostico: true } : {}),
    hoy: dia ? { temas: dia.temas, simulacro: dia.simulacro, ...(dia.corto ? { corto: true } : {}) } : null,
    practicoHoy: practicoHoy(resultados, ahora),
    manana: mananaDelPlan(plan),
    sinPase: !paseVigente(base.paseHasta, ahora),
    ultimaPractica: ultimo && !Number.isNaN(new Date(ultimo).getTime()) ? new Date(ultimo).toISOString() : null,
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

/** El cupo solo importa donde la línea de hoy de la tarjeta cambiaría sin él. */
function dependeDelCupo(m: ResumenDeMateria, ahora: Date): boolean {
  return tarjetaDeMateria(m, ahora).lineaDeHoy !== tarjetaDeMateria({ ...m, sinCupo: true }, ahora).lineaDeHoy
}

/**
 * C457 · La misma regla que la página de la materia y que `/api/generate-quiz` (`accesoParaGenerar`: pase, piloto, básico
 * del instituto). Los usos de las materias que dependen del cupo se leen juntos. Si la lectura falla, queda como antes.
 */
async function conElCupo(userId: string, materias: ResumenDeMateria[], ahora: Date): Promise<ResumenDeMateria[]> {
  const ids = materias.filter((m) => dependeDelCupo(m, ahora)).map((m) => m.id)
  if (ids.length === 0) return materias
  const usos = await leerUsosPorMateria(userId, ids)
  return Promise.all(
    materias.map(async (m) => {
      if (!ids.includes(m.id)) return m
      try {
        const a = await accesoParaGenerar(userId, m.id, ahora, usos?.get(m.id))
        if (!a.personal || a.ajena || puedeGenerar(a.acceso, 'practica')) return m
        return { ...m, sinCupo: true, ...(a.acceso.basico ? { cupoDelMes: true } : {}) }
      } catch (error) {
        captureRouteFailure(error, { endpoint: 'resumen-de-materias', operation: 'cupo' })
        return m
      }
    }),
  )
}

/**
 * BX5 · El estado por tema de TODAS las materias personales activas del alumno en dos consultas (materias y resultados con
 * `ANY(ids)`). Con `cupo` (la lista de «Me preparo solo»), además el cupo (C457) de las que hoy ofrecerían practicar o prometerían
 * mañana: los usos van en una consulta, pero el resto del acceso se lee materia por materia. Sin `cupo`, ninguna consulta de cupo.
 * Sin la migración 040, vacío (la app funciona como antes).
 */
export async function leerResumenDeMaterias(userId: string, opciones: { detalle?: boolean; cupo?: boolean } = {}, ahora: Date = new Date()): Promise<ResumenDeMaterias> {
  const conDetalle = opciones.detalle !== false
  try {
    const filas = (await sql`
      SELECT id, subject_name, fecha_examen, units, to_jsonb(teacher_programs) ->> 'pase_hasta' AS pase_hasta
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
      SELECT program_id, tipo, por_tema, creado_el FROM autodidacta_resultados
      WHERE user_id = ${userId} AND program_id = ANY(${ids}) ORDER BY creado_el
    `) as { program_id: number; tipo?: string | null; por_tema: ResultadoDeTema[]; creado_el?: Date | string | null }[]
    const porMateria = new Map<number, { tipo?: string | null; por_tema: ResultadoDeTema[]; creado_el?: Date | string | null }[]>()
    for (const r of resultados) {
      const lista = porMateria.get(Number(r.program_id)) ?? []
      lista.push({ tipo: r.tipo, por_tema: Array.isArray(r.por_tema) ? r.por_tema : [], creado_el: r.creado_el })
      porMateria.set(Number(r.program_id), lista)
    }
    const resumidas = elegidas.map((f) =>
      sinDetalle(
        resumirMateria(
          { id: Number(f.id), nombre: String(f.subject_name), fechaExamen: fechaDeColumna(f.fecha_examen), unidades: normalizeUnits(f.units), paseHasta: (f.pase_hasta as string | null) ?? null },
          porMateria.get(Number(f.id)) ?? [],
          ahora,
        ),
        conDetalle,
      ),
    )
    return { hayMas, materias: opciones.cupo ? await conElCupo(userId, resumidas, ahora) : resumidas }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return { materias: [], hayMas: false }
    throw error
  }
}
