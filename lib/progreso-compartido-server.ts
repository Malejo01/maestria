import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { sql } from '@/lib/db'
import { diaArgentino } from '@/lib/autodidacta'
import { claveDeConsentimiento, consentimientoVigente, decideNombreDesde, armarVistaDelPrograma, type AlumnoCrudo, type Consentimiento, type ResultadoCrudo, type UnidadBase, type VistaDelPrograma } from '@/lib/progreso-compartido'
import type { DecideNombre } from '@/lib/opiniones'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * BR3 · Lo que toca la base del consentimiento de compartir el progreso (columnas de la migración 071).
 *
 * La válvula: sin la 071 (columna inexistente, 42703, o tabla, 42P01) no hay materias enlazadas:
 * `leerConsentimiento` devuelve null, `cambiarConsentimiento` 'sin_migracion', la vista queda vacía y
 * el nombre nunca se muestra. Nada da 500 por eso.
 */
const faltaLaMigracion = (e: unknown) => esFaltaDeMigracion(e)
const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

export interface EstadoDelConsentimiento extends Consentimiento {
  /** true: la materia vino de un programa compartido (solo ésas muestran «Compartir con tu profe»). */
  deProgramaCompartido: boolean
  /** Lo que de verdad se comparte hoy. */
  vigente: boolean
}

/** null si la materia no es suya (o sin la 071). */
export async function leerConsentimiento(userId: string, materiaId: number): Promise<EstadoDelConsentimiento | null> {
  try {
    const [f] = (await sql`
      SELECT programa_compartido_id, compartir_con_profe, compartido_en, retirado_en
      FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE
    `) as Record<string, unknown>[]
    if (!f) return null
    const c: Consentimiento = { compartir: f.compartir_con_profe === true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }
    return { ...c, deProgramaCompartido: f.programa_compartido_id != null, vigente: consentimientoVigente(c) }
  } catch (error) {
    if (faltaLaMigracion(error)) return null
    throw error
  }
}

/**
 * «Compartir con tu profe: sí / no». Solo la dueña, solo en una materia que vino de un programa compartido.
 * Retirar apaga el consentimiento en el momento y deja `retirado_en`; volver a darlo lo vuelve a encender.
 */
export async function cambiarConsentimiento(userId: string, materiaId: number, compartir: boolean): Promise<EstadoDelConsentimiento | 'ajena' | 'sin_programa' | 'sin_migracion'> {
  try {
    const [f] = (await sql`
      UPDATE teacher_programs SET
        compartir_con_profe = ${compartir},
        compartido_en = CASE WHEN ${compartir} THEN NOW() ELSE compartido_en END,
        retirado_en = CASE WHEN ${compartir} THEN retirado_en ELSE NOW() END
      WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE
        AND (programa_compartido_id IS NOT NULL OR NOT ${compartir})
      RETURNING compartir_con_profe, compartido_en, retirado_en
    `) as Record<string, unknown>[]
    if (!f) {
      const hay = (await sql`SELECT programa_compartido_id FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as unknown[]
      return hay.length > 0 ? 'sin_programa' : 'ajena'
    }
    const c: Consentimiento = { compartir: f.compartir_con_profe === true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }
    return { ...c, deProgramaCompartido: true, vigente: consentimientoVigente(c) }
  } catch (error) {
    if (faltaLaMigracion(error)) return 'sin_migracion'
    throw error
  }
}

/** Para /admin/programas/<slug>: los números de todos y el detalle solo de quienes comparten. */
export async function leerVistaDelPrograma(programaId: number, unidades: readonly UnidadBase[], ahora = new Date()): Promise<VistaDelPrograma | 'sin_migracion'> {
  try {
    // Leer lo justo: el nombre solo de quien comparte (el CASE), los conteos agregados de todos y el detalle por tema solo de los vigentes.
    const materias = (await sql`
      SELECT p.id, p.user_id, p.fecha_examen, p.status, p.compartir_con_profe, p.compartido_en, p.retirado_en,
             CASE WHEN p.compartir_con_profe = TRUE AND (p.retirado_en IS NULL OR p.compartido_en > p.retirado_en) THEN u.name END AS name,
             (SELECT COUNT(*)::int FROM autodidacta_resultados r WHERE r.program_id = p.id AND r.tipo = 'diagnostico') AS n_diagnosticos,
             (SELECT COUNT(*)::int FROM autodidacta_resultados r WHERE r.program_id = p.id AND r.tipo = 'practica') AS n_practicas
      FROM teacher_programs p LEFT JOIN users u ON u.id = p.user_id
      WHERE p.programa_compartido_id = ${programaId} AND p.personal = TRUE
    `) as Record<string, unknown>[]
    const consentimientoDe = (m: Record<string, unknown>): Consentimiento => ({ compartir: m.compartir_con_profe === true, compartidoEn: iso(m.compartido_en), retiradoEn: iso(m.retirado_en) })
    const ids = materias.filter((m) => consentimientoVigente(consentimientoDe(m))).map((m) => Number(m.id))
    const resultados = ids.length
      ? ((await sql`SELECT program_id, tipo, por_tema, creado_el FROM autodidacta_resultados WHERE program_id = ANY(${ids}) ORDER BY creado_el`) as Record<string, unknown>[])
      : []
    const porMateria = new Map<number, ResultadoCrudo[]>()
    for (const r of resultados) {
      const lista = porMateria.get(Number(r.program_id)) ?? []
      lista.push({ tipo: r.tipo as ResultadoCrudo['tipo'], porTema: (Array.isArray(r.por_tema) ? r.por_tema : []) as ResultadoCrudo['porTema'], creadoEl: new Date(String(r.creado_el)).toISOString() })
      porMateria.set(Number(r.program_id), lista)
    }
    const alumnos: AlumnoCrudo[] = materias.map((m) => ({
      userId: String(m.user_id),
      nombre: typeof m.name === 'string' ? m.name : null,
      fechaExamen: fechaDeColumna(m.fecha_examen),
      archivada: m.status === 'archived',
      consentimiento: consentimientoDe(m),
      diagnosticos: Number(m.n_diagnosticos ?? 0),
      practicas: Number(m.n_practicas ?? 0),
      resultados: porMateria.get(Number(m.id)) ?? [],
    }))
    return armarVistaDelPrograma(unidades, alumnos, diaArgentino(ahora))
  } catch (error) {
    if (faltaLaMigracion(error)) return 'sin_migracion'
    throw error
  }
}

/** El `DecideNombre` real de /admin/opiniones: el nombre sale solo de las materias con consentimiento vigente. */
export async function decideNombreConsentido(): Promise<DecideNombre> {
  try {
    const filas = (await sql`
      SELECT id, user_id, compartir_con_profe, compartido_en, retirado_en FROM teacher_programs
      WHERE personal = TRUE AND programa_compartido_id IS NOT NULL AND compartir_con_profe = TRUE
    `) as Record<string, unknown>[]
    return decideNombreDesde(
      new Map(filas.map((f) => [claveDeConsentimiento(String(f.user_id), Number(f.id)), { compartir: true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }])),
    )
  } catch (error) {
    if (faltaLaMigracion(error)) return () => false
    throw error
  }
}
