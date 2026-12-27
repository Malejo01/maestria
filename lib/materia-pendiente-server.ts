import { sql } from '@/lib/db'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'
import { tieneLa051 } from '@/lib/preparacion-server'
import { leerMateriaPendiente, METODOLOGIA_PENDIENTE } from '@/lib/materia-pendiente'

/** La materia sin temario que ya tiene la docente con ese nombre, nivel y grado, o null. Sólo lee. */
export async function materiaPendienteIgual(teacherId: string, { nombre, nivel, grado }: { nombre: string; nivel: string; grado: string }): Promise<number | null> {
  const iguales = (await sql`
    SELECT id FROM teacher_programs
    WHERE user_id = ${teacherId} AND status = 'active' AND nivel = ${nivel} AND grado = ${grado}
      AND units = '[]'::jsonb
      AND LOWER(REGEXP_REPLACE(TRIM(subject_name), '[[:space:]]+', ' ', 'g')) = LOWER(${nombre})
    ORDER BY id ASC LIMIT 1
  `) as { id: number }[]
  return iguales.length > 0 ? Number(iguales[0].id) : null
}

/**
 * AE1 · Crea la materia sin temario: una teacher_programs con nombre, nivel y
 * grado y `units = '[]'`. Sin la 051 devuelve null (la válvula: «Otra materia»
 * no existe y quien llama sigue como antes). Con datos que no sirven devuelve
 * el motivo, para que la ruta conteste 400.
 */
export async function crearMateriaPendiente(
  teacherId: string,
  crudo: { nombre?: unknown; nivel?: unknown; grado?: unknown },
): Promise<{ ok: true; id: number } | { ok: false; motivo: 'nombre' | 'nivel' | 'grado' | 'sin051' }> {
  if (!(await tieneLa051())) return { ok: false, motivo: 'sin051' }
  const leida = leerMateriaPendiente(crudo)
  if (!leida.ok) return leida
  const { nombre, nivel, grado } = leida.datos

  const perfil = {
    level: nivel,
    degree: nivel === 'Superior' ? 'Sin definir' : 'No aplica',
    academicYear: grado,
    complexity: 'Intermedio',
    assessmentStyle: 'mixto',
    methodology: METODOLOGIA_PENDIENTE,
  }
  // Si ya hay una pendiente igual del mismo docente, es ésa (no se acumulan).
  const igual = await materiaPendienteIgual(teacherId, leida.datos)
  if (igual !== null) return { ok: true, id: igual }

  const filas = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, grado, jurisdiccion, created_from, status, created_at, updated_at)
    VALUES (${teacherId}, ${nombre}, 'book-open', 'teal', ${JSON.stringify(perfil)}, '[]'::jsonb, ${nivel}, ${grado}, ${DEFAULT_JURISDICTION}, 'manual', 'active', NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  return { ok: true, id: Number(filas[0].id) }
}
