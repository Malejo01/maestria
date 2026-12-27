/**
 * CE5 · Quién falta en cada tarea de un grupo, en una sola cuenta (para «Quién falta» con nombres a la vista).
 * Puro: lo lee `app/api/teacher/classrooms/[id]/quien-falta`. Misma regla de destinatarios que el resto (`lib/destinatario.ts`).
 */

import { esDelGrupo, visibleParaAlumno, type DestinatarioDeAsignacion } from '@/lib/destinatario'
import { entroDespuesDelVencimiento } from '@/lib/tareas-por-alumno'

export interface FaltanDeUnaTarea {
  tareaId: number
  faltan: string[]
  total: number
}

export function faltanPorTarea(datos: {
  tareas: readonly { id: number; destinatario: DestinatarioDeAsignacion; venceEl?: unknown }[]
  miembros: readonly { userId: string; nombre: string; entro?: unknown }[]
  entregas: readonly { assignmentId: number; userId: string }[]
  /** Invitados que todavía no entraron. */
  invitados: readonly { id: number; nombre: string; creadaEl?: string }[]
}): FaltanDeUnaTarea[] {
  const entregadas = new Set(datos.entregas.map((e) => `${e.assignmentId}|${e.userId}`))
  return datos.tareas.map(({ id, destinatario, venceEl }) => {
    // EQC8.2 · Quien llegó después del vencimiento no va en estos nombres (son la cuenta de la tarjeta): se ve al desplegar.
    const miembros = datos.miembros
      .filter((m) => visibleParaAlumno(destinatario, m.userId) && !entregadas.has(`${id}|${m.userId}`) && !entroDespuesDelVencimiento(m.entro, venceEl))
      .map((m) => m.nombre)
    const invitaciones = esDelGrupo(destinatario)
      ? datos.invitados
      : datos.invitados.filter((i) => destinatario.soloInvitacionId === i.id || (destinatario.lista?.invitacionIds.includes(i.id) ?? false))
    const faltan = [...miembros, ...invitaciones.filter((i) => !entroDespuesDelVencimiento(i.creadaEl, venceEl)).map((i) => i.nombre)]
    return { tareaId: id, faltan, total: faltan.length }
  })
}
