import { sql } from '@/lib/db'
import { MINIMO_SIN_ACEPTAR } from '@/lib/progreso-compartido'
import { tieneLa076ParaLeer } from '@/lib/cursos-institucion-server'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/** CX3 · Una fila por programa asignado al instituto: solo conteos, sin nombres. */
export interface FilaDelInstituto {
  programaId: number
  nombre: string
  entraron: number
  diagnostico: number
  practicaron: number
  /** Como en BR3: con 1 o 2 personas que no aceptaron, restar las identificaría, y los números cuentan solo a quienes aceptaron. */
  sobre: 'todos' | 'aceptaron'
  aceptaron: number
}

/**
 * Los mismos números y la misma supresión que `leerVistaDelPrograma` (lib/progreso-compartido-server.ts:123-170) y que
 * `armarVistaDelPrograma` (lib/progreso-compartido.ts, `MINIMO_SIN_ACEPTAR`), pero para todos los programas del instituto en UNA consulta.
 * Consentimiento vigente = `consentimientoVigente` en SQL; con la 076, quien está en un curso no cuenta como que aceptó (igual que BR3).
 * Solo lee conteos: ni nombres, ni mails, ni detalle por tema. Sin la 071 o la 074, 'sin_migracion'.
 */
export async function comoVaElInstituto(institucionId: number): Promise<FilaDelInstituto[] | 'sin_migracion'> {
  try {
    const conCursos = await tieneLa076ParaLeer()
    const filas = (conCursos
      ? await sql`
      SELECT pc.id AS programa_id, pc.nombre,
             COUNT(m.id)::int AS entraron,
             COUNT(m.id) FILTER (WHERE m.compartir_con_profe = TRUE AND m.curso_id IS NULL AND (m.retirado_en IS NULL OR m.compartido_en > m.retirado_en))::int AS aceptaron,
             COUNT(m.id) FILTER (WHERE d.n > 0)::int AS dx_todos,
             COUNT(m.id) FILTER (WHERE d.n > 0 AND m.compartir_con_profe = TRUE AND m.curso_id IS NULL AND (m.retirado_en IS NULL OR m.compartido_en > m.retirado_en))::int AS dx_aceptaron,
             COUNT(m.id) FILTER (WHERE d.p >= 2)::int AS pr_todos,
             COUNT(m.id) FILTER (WHERE d.p >= 2 AND m.compartir_con_profe = TRUE AND m.curso_id IS NULL AND (m.retirado_en IS NULL OR m.compartido_en > m.retirado_en))::int AS pr_aceptaron
      FROM programas_compartidos pc
      LEFT JOIN teacher_programs m ON m.programa_compartido_id = pc.id AND m.personal = TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(*) FILTER (WHERE r.tipo = 'diagnostico') AS n, COUNT(*) FILTER (WHERE r.tipo = 'practica') AS p
        FROM autodidacta_resultados r WHERE r.program_id = m.id
      ) d ON TRUE
      WHERE pc.institucion_id = ${institucionId}
      GROUP BY pc.id, pc.nombre
      ORDER BY pc.nombre, pc.id
    `
      : await sql`
      SELECT pc.id AS programa_id, pc.nombre,
             COUNT(m.id)::int AS entraron,
             COUNT(m.id) FILTER (WHERE m.compartir_con_profe = TRUE AND (m.retirado_en IS NULL OR m.compartido_en > m.retirado_en))::int AS aceptaron,
             COUNT(m.id) FILTER (WHERE d.n > 0)::int AS dx_todos,
             COUNT(m.id) FILTER (WHERE d.n > 0 AND m.compartir_con_profe = TRUE AND (m.retirado_en IS NULL OR m.compartido_en > m.retirado_en))::int AS dx_aceptaron,
             COUNT(m.id) FILTER (WHERE d.p >= 2)::int AS pr_todos,
             COUNT(m.id) FILTER (WHERE d.p >= 2 AND m.compartir_con_profe = TRUE AND (m.retirado_en IS NULL OR m.compartido_en > m.retirado_en))::int AS pr_aceptaron
      FROM programas_compartidos pc
      LEFT JOIN teacher_programs m ON m.programa_compartido_id = pc.id AND m.personal = TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(*) FILTER (WHERE r.tipo = 'diagnostico') AS n, COUNT(*) FILTER (WHERE r.tipo = 'practica') AS p
        FROM autodidacta_resultados r WHERE r.program_id = m.id
      ) d ON TRUE
      WHERE pc.institucion_id = ${institucionId}
      GROUP BY pc.id, pc.nombre
      ORDER BY pc.nombre, pc.id
    `) as Record<string, unknown>[]
    return filas.map((f) => {
      const entraron = Number(f.entraron ?? 0)
      const aceptaron = Number(f.aceptaron ?? 0)
      const sinAceptar = entraron - aceptaron
      const sobre: FilaDelInstituto['sobre'] = sinAceptar > 0 && sinAceptar < MINIMO_SIN_ACEPTAR ? 'aceptaron' : 'todos'
      return {
        programaId: Number(f.programa_id),
        nombre: String(f.nombre ?? ''),
        entraron,
        aceptaron,
        sobre,
        diagnostico: Number(sobre === 'aceptaron' ? f.dx_aceptaron : f.dx_todos) || 0,
        practicaron: Number(sobre === 'aceptaron' ? f.pr_aceptaron : f.pr_todos) || 0,
      }
    })
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}
