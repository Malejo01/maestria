import { sql } from '@/lib/db'
import { tieneLa076 } from '@/lib/valvulas-institucion'

/** CC5 · Módulo hoja: cerrar los cursos de un programa. Lo usan `cursos-institucion-server` y `programas-compartidos-server`, que antes se importaban entre sí. */
const esFuera = (n: number) => !Number.isSafeInteger(n) || n <= 0 || n > 2_147_483_647

/**
 * Cierra los cursos de estos programas que YA NO cumplen (ADR §4 y revisión 5): el programa dejó de estar asignado al instituto del
 * curso, cambió de nivel o se despublicó. Los que siguen cumpliendo no se tocan, así que se puede llamar con todos los programas
 * que se tocaron. Un curso nunca se reabre: si el programa vuelve a cumplir, no hay consentimientos viejos esperando.
 *
 * VÁLVULA: sin la 076 no hay cursos y no hace nada (0). Si no se pudo preguntar (red), LANZA `NoSePudoComprobarLa076`: quien llama lo reporta (no es un «no hay cursos»). Con la 076 corre aunque la variable esté apagada: cerrar protege al alumno.
 */
export async function cerrarCursosDeLosProgramas(programaIds: readonly number[]): Promise<number> {
  const ids = [...new Set(programaIds.filter((n) => !esFuera(n)))].slice(0, 500)
  if (ids.length === 0) return 0
  if (!(await tieneLa076())) return 0
  const [, cerrados] = (await sql.transaction([
    sql`
      UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE,
        retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END
      WHERE curso_id IN (
        SELECT c.id FROM cursos_institucion c
        WHERE c.programa_compartido_id = ANY(${ids}::int[])
          AND NOT EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
      )
    `,
    sql`
      UPDATE cursos_institucion c SET cerrado_el = NOW(), revocado_el = NOW()
      WHERE c.programa_compartido_id = ANY(${ids}::int[]) AND c.cerrado_el IS NULL
        AND NOT EXISTS (SELECT 1 FROM programas_compartidos p WHERE p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado')
      RETURNING c.id
    `,
  ])) as unknown[][]
  return cerrados?.length ?? 0
}

export const cerrarCursosDelPrograma = (programaId: number) => cerrarCursosDeLosProgramas([programaId])

/**
 * L37-a (C509) · Cuántos cursos abiertos hay sobre cada programa: lo que se cierra si se archiva o se desasigna. Sin ids, todos los
 * programas con cursos abiertos. Sin la 076, ninguno.
 */
export async function cursosAbiertosPorPrograma(programaIds?: readonly number[]): Promise<Record<number, number>> {
  const ids = programaIds ? programaIds.filter((n) => !esFuera(n)).slice(0, 500) : null
  if (!(await tieneLa076())) return {}
  const filas = (await sql`
    SELECT programa_compartido_id AS programa_id, COUNT(*)::int AS n
    FROM cursos_institucion
    WHERE cerrado_el IS NULL AND (${ids}::int[] IS NULL OR programa_compartido_id = ANY(${ids}::int[]))
    GROUP BY programa_compartido_id
    LIMIT 1000
  `) as { programa_id: number; n: number }[]
  return Object.fromEntries(filas.map((f) => [Number(f.programa_id), Number(f.n)]))
}
