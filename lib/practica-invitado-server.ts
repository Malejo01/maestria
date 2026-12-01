/**
 * AG8: lo que la práctica del invitado necesita de la base.
 *
 * LA VÁLVULA: sin la 055 (columna `classrooms.practica_invitados`) la práctica
 * de invitados queda prendida en todos los grupos y la opción del docente no
 * aparece (`tieneLa055()` en falso). Nada de esto rompe sin la migración.
 */
import { sql } from '@/lib/db'
import { readUsageWindow } from '@/lib/ai-usage'
import { abiertosDeLaColumna, abiertosVivos } from '@/lib/practica-temas'
import {
  practicaDeInvitadosPrendida,
  practicasQueQuedan,
  PRACTICAS_POR_DIA_DEL_INVITADO,
  type GrupoDelInvitado,
} from '@/lib/practica-invitado'

type Fila = Record<string, unknown>

let confirmada = false

/** Si está la columna de la 055. Recuerda sólo el sí. */
export async function tieneLa055(): Promise<boolean> {
  if (confirmada) return true
  const filas = (await sql`
    SELECT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'classrooms' AND column_name = 'practica_invitados') AS existe
  `) as Fila[]
  confirmada = filas[0]?.existe === true
  return confirmada
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa055(): void {
  confirmada = false
}

/** Los grupos de un invitado, con el temario de su programa y si la práctica está prendida. */
export async function gruposDelInvitado(userId: string): Promise<GrupoDelInvitado[]> {
  const con055 = await tieneLa055()
  const filas = (await sql`
    SELECT c.teacher_program_id, c.status, p.units, p.subject_name, p.nivel, p.grado,
           to_jsonb(c) -> 'practica_invitados' AS practica_invitados,
           to_jsonb(c) -> 'practica_temas' AS practica_temas
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE m.user_id = ${userId} AND m.status = 'active'
  `) as Fila[]

  return filas.map((fila) => ({
    teacherProgramId: Number(fila.teacher_program_id),
    abierto: fila.status === 'open',
    practicaInvitados: practicaDeInvitadosPrendida(fila.practica_invitados, con055),
    // AK1: sin la 056 la columna no existe y llega NULL: todo el temario.
    temasAbiertos: abiertosVivos(Array.isArray(fila.units) ? (fila.units as GrupoDelInvitado['units']) : [], abiertosDeLaColumna(fila.practica_temas)),
    subjectName: typeof fila.subject_name === 'string' ? fila.subject_name : '',
    nivel: typeof fila.nivel === 'string' ? fila.nivel : null,
    grado: typeof fila.grado === 'string' ? fila.grado : null,
    units: Array.isArray(fila.units) ? (fila.units as GrupoDelInvitado['units']) : [],
  }))
}

/** Cuántas prácticas le quedan hoy al invitado (las que cuenta el guard de IA). Nunca lanza: si falla, el tope entero. */
export async function practicasQueQuedanAlInvitado(userId: string): Promise<number> {
  try {
    const ventana = await readUsageWindow(userId, 'quiz_generation')
    return practicasQueQuedan(ventana.usedInDay)
  } catch {
    return PRACTICAS_POR_DIA_DEL_INVITADO
  }
}

/** Los ids de los grupos de este invitado con la práctica apagada (vacío sin la 055). */
export async function gruposConPracticaApagada(userId: string): Promise<number[]> {
  if (!(await tieneLa055())) return []
  const filas = (await sql`
    SELECT c.id
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    WHERE m.user_id = ${userId} AND m.status = 'active' AND c.practica_invitados = false
  `) as Fila[]
  return filas.map((f) => Number(f.id))
}

/** La opción de un grupo del docente: null si no hay 055 (la opción no aparece). */
export async function practicaDeInvitadosDelGrupo(classroomId: number): Promise<boolean | null> {
  if (!(await tieneLa055())) return null
  const filas = (await sql`SELECT practica_invitados FROM classrooms WHERE id = ${classroomId} LIMIT 1`) as Fila[]
  if (!filas[0]) return null
  return filas[0].practica_invitados !== false
}

/** Prende o apaga la práctica de invitados de un grupo del docente. Devuelve false si no hay 055 o el grupo no es suyo. */
export async function fijarPracticaDeInvitados(classroomId: number, teacherId: string, activa: boolean): Promise<boolean> {
  if (!(await tieneLa055())) return false
  const filas = (await sql`
    UPDATE classrooms SET practica_invitados = ${activa}, updated_at = NOW()
    WHERE id = ${classroomId} AND teacher_id = ${teacherId}
    RETURNING id
  `) as Fila[]
  return filas.length > 0
}
