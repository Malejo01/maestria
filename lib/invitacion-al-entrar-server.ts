import { sql } from '@/lib/db'
import { normalizarNombre } from '@/lib/alumnos-docente'
import { faltaLa027 } from '@/lib/fichas-server'
import { consultasDeTraspaso, destinatarioDisponible } from '@/lib/destinatario-server'
import { consultaDeTraspasoDeLista, olvidarLa052, tieneLa052 } from '@/lib/destinatarios-server'
import { consultaDeTraspasoDePreparacion, olvidarLa051 } from '@/lib/preparacion-server'

/**
 * K5: el alumno que el docente agregó por nombre entra al grupo COMO esa
 * invitación, y en ese momento la invitación se usa: la ficha (y los
 * resultados impresos cargados antes) pasan a ser del alumno, el miembro toma
 * el nombre que le puso el docente, y la invitación se borra.
 *
 * Antes la invitación no se usaba nunca: se fundía con el miembro del mismo
 * nombre al LEER (lib/alumnos-docente.ts), y la ficha seguía colgada de la
 * invitación hasta que el docente la guardara. Si el alumno escribía su nombre
 * distinto, quedaban dos personas.
 *
 * Válvula de la 027: si falta `fichas_alumno`, no se toca nada (ni se borra la
 * invitación) y la fusión al leer sigue como hasta ahora. Todo va en una
 * transacción: o se usa la invitación entera, o nada.
 *
 * L0: las asignaciones y los diagnósticos individuales de la invitación pasan
 * al alumno en esa misma transacción (sin la 028, no hay qué pasar).
 */

export interface InvitacionPendiente {
  id: number
  nombre: string
}

type Fila = Record<string, unknown>

/**
 * Las invitaciones del grupo que todavía no tienen alumno: las que no se
 * funden con un miembro activo del mismo nombre.
 */
export async function pendientesDelGrupo(classroomId: number): Promise<InvitacionPendiente[]> {
  const [invitaciones, miembros] = await Promise.all([
    sql`SELECT id, nombre FROM classroom_invitations WHERE classroom_id = ${classroomId} ORDER BY nombre ASC, id ASC` as Promise<Fila[]>,
    sql`
      SELECT display_name FROM classroom_members
      WHERE classroom_id = ${classroomId} AND status = 'active'
    ` as Promise<Fila[]>,
  ])
  const ocupados = new Set(miembros.map((m) => normalizarNombre(String(m.display_name ?? ''))))
  return invitaciones
    .map((i) => ({ id: Number(i.id), nombre: String(i.nombre) }))
    .filter((i) => !ocupados.has(normalizarNombre(i.nombre)))
}

/** La invitación pendiente que corresponde a un nombre escrito, si hay exactamente una. */
export function invitacionPorNombre(pendientes: InvitacionPendiente[], nombre: string): InvitacionPendiente | null {
  const clave = normalizarNombre(nombre)
  if (!clave) return null
  const iguales = pendientes.filter((i) => normalizarNombre(i.nombre) === clave)
  return iguales.length === 1 ? iguales[0] : null
}

/**
 * Usa la invitación para `userId`, que ya es miembro del grupo. Devuelve false
 * si no se hizo (la invitación no es de ese grupo, o falta la 027).
 */
export async function usarInvitacion({
  classroomId,
  invitacionId,
  userId,
}: {
  classroomId: number
  invitacionId: number
  userId: string
}): Promise<boolean> {
  const filas = (await sql`
    SELECT i.id, i.nombre, i.contexto, c.teacher_id
    FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
    WHERE i.id = ${invitacionId} AND i.classroom_id = ${classroomId}
    LIMIT 1
  `) as Fila[]
  const invitacion = filas[0]
  if (!invitacion) return false
  const teacherId = String(invitacion.teacher_id)

  // L0: lo individual de la invitación (asignaciones y diagnósticos) pasa al
  // alumno en la misma transacción que la ficha, y antes de borrar la
  // invitación, que se lo llevaría en cascada. Sin la 028 no hay qué pasar.
  const traspaso = (await destinatarioDisponible()) ? consultasDeTraspaso(invitacionId, userId) : []

  // AE1: qué prepara y para cuándo pasa a la membresía igual que `contexto`.
  // Sin la 051, nada (usarInvitacion queda como siempre). Si la consulta de la
  // 051 falla, el error sube y la invitación no se borra.
  const armar = (preparacion: unknown[]) => [
    // La ficha armada antes de que entrara pasa a ser suya (si no tiene una propia).
    sql`
      UPDATE fichas_alumno SET user_id = ${userId}, invitation_id = NULL, updated_at = NOW()
      WHERE teacher_id = ${teacherId} AND invitation_id = ${invitacionId}
        AND NOT EXISTS (SELECT 1 FROM fichas_alumno f WHERE f.teacher_id = ${teacherId} AND f.user_id = ${userId})
    `,
    sql`
      UPDATE diagnostico_resultados_impresos SET user_id = ${userId}, invitation_id = NULL
      WHERE invitation_id = ${invitacionId}
    `,
    ...traspaso,
    // El nombre que le puso el docente, y el contexto de la invitación si el
    // miembro no tenía uno (lo de antes de la ficha, migración 025).
    sql`
      UPDATE classroom_members
      SET display_name = ${String(invitacion.nombre)},
          contexto = COALESCE(contexto, ${invitacion.contexto === null ? null : String(invitacion.contexto)}),
          updated_at = NOW()
      WHERE classroom_id = ${classroomId} AND user_id = ${userId}
    `,
    ...preparacion,
    sql`DELETE FROM classroom_invitations WHERE id = ${invitacionId} AND classroom_id = ${classroomId}`,
  ]

  // AD3a: su lugar en las tareas para varios alumnos pasa al alumno (sin la 052, nada).
  const conLista = (await tieneLa052()) ? [consultaDeTraspasoDeLista(invitacionId, userId)] : []
  const conPreparacion = await consultaDeTraspasoDePreparacion(invitacionId, classroomId, userId)

  // Los intentos, de más a menos: con todo, sin el de la 051 (conservando el de
  // la lista: el DELETE de la invitación se llevaría en cascada al alumno de la
  // lista), y por último sin ninguno. Mismos códigos para «falta la 027», «falta
  // la 051» y «falta la 052»: ante ellos se olvida el «sí» cacheado y se prueba el siguiente.
  const intentos: { preparacion: unknown[]; lista: unknown[] }[] = [{ preparacion: conPreparacion, lista: conLista }]
  if (conPreparacion.length > 0 && conLista.length > 0) intentos.push({ preparacion: [], lista: conLista })
  if (conPreparacion.length > 0 || conLista.length > 0) intentos.push({ preparacion: [], lista: [] })

  for (const [indice, intento] of intentos.entries()) {
    try {
      await sql.transaction(armar([...intento.preparacion, ...intento.lista]) as never)
      return true
    } catch (error) {
      if (!faltaLa027(error)) throw error
      if (indice === intentos.length - 1) return false
      if (intento.preparacion.length > 0) olvidarLa051()
      if (intento.lista.length > 0) olvidarLa052()
    }
  }
  return true
}
