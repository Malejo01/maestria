/**
 * CE1 · Cuántas tareas le tocaban a cada alumno y cuántas entregó. Puro: lo lee lib/esta-semana-server.ts.
 * El denominador de cada alumno cuenta solo las tareas que le asignaron (del grupo entero, o a él entre los
 * destinatarios): la misma regla que la pestaña del grupo (`visibleParaAlumno`).
 */

import { cantidadDeDestinatarios, esDelGrupo, visibleParaAlumno, type DestinatarioDeAsignacion } from '@/lib/destinatario'

export interface TareaConDestinatario {
  id: number
  classroomId: number
  destinatario: DestinatarioDeAsignacion
}

export interface TareasDeUnAlumno {
  asignadas: number
  entregadas: number
}

/** EQB4.1 · Una tarea de la semana: cuántos de los que la tenían asignada la entregaron. */
export interface EntregasDeUnaTarea {
  id: number
  titulo: string
  entregaron: number
  de: number
  /** EQB9.5c · El grupo de la tarea (para que «Ver quién entregó» abra el grupo y la tarea que nombra la frase). */
  grupoId?: number
  /** EQB9.5b · La tarea ya cerró (su plazo pasó), según el reloj del servidor al leerla. Ausente: no se sabe (se trata como abierta). */
  cerrada?: boolean
  /** EQE5.6 · Cuándo cerró (ISO): solo en las cerradas, para nombrar primero la más reciente. */
  venceEl?: string
}

/**
 * EQB4.1 · Por tarea, «entregaron de»: cada cifra dice de qué tarea es y sobre cuántos. Sin lecturas nuevas
 * (son las mismas tareas, miembros y entregas de `contarTareasPorAlumno`). Las tareas sin ninguna entrega no aparecen.
 */
export function entregasPorTarea(datos: {
  tareas: readonly (TareaConDestinatario & { titulo: string; cerrada?: boolean; venceEl?: unknown })[]
  miembros: readonly { classroomId: number; userId: string; entro?: string | Date | null }[]
  entregas: readonly { assignmentId: number; userId: string }[]
  /** EQB39.1 · Las invitaciones sin usar de cada grupo: también se les mandó (como en el informe del grupo). */
  invitados?: readonly { classroomId: number; id: number; creadaEl?: string | Date | null }[]
  /** EQD7.2 · También las que nadie entregó todavía. */
  conLasDeCero?: boolean
}): EntregasDeUnaTarea[] {
  const entregadas = new Set(datos.entregas.map((e) => `${e.assignmentId}|${e.userId}`))
  return datos.tareas
    .map((tarea) => {
      // EQC8.2 · Quien llegó después del vencimiento y no la entregó no va en «de N», como en la tarjeta.
      const deLaTarea = datos.miembros.filter((m) => m.classroomId === tarea.classroomId && visibleParaAlumno(tarea.destinatario, m.userId))
      const destinatarios = deLaTarea.filter((m) => entregadas.has(`${tarea.id}|${m.userId}`) || !entroDespuesDelVencimiento(m.entro, tarea.venceEl))
      const { destinatario } = tarea
      const sumadosTarde = (datos.invitados ?? []).filter(
        (i) =>
          i.classroomId === tarea.classroomId &&
          entroDespuesDelVencimiento(i.creadaEl, tarea.venceEl) &&
          (esDelGrupo(destinatario) || destinatario.soloInvitacionId === i.id || Boolean(destinatario.lista?.invitacionIds.includes(i.id))),
      ).length
      // EQB40.2 · N es el del informe del grupo: del grupo, los miembros y las invitaciones sin usar; para elegidos,
      // `cantidadDeDestinatarios` (toda invitación de la lista cuenta, también la que no figura «sin usar»).
      const delCurso = datos.miembros.filter((m) => m.classroomId === tarea.classroomId).map((m) => m.userId)
      const todos = esDelGrupo(destinatario)
        ? deLaTarea.length + (datos.invitados ?? []).filter((i) => i.classroomId === tarea.classroomId).length
        : cantidadDeDestinatarios(destinatario, delCurso)
      // EQC8.2 · Menos los que llegaron después del vencimiento, como la tarjeta.
      const de = todos - (deLaTarea.length - destinatarios.length) - sumadosTarde
      return {
        id: tarea.id,
        titulo: tarea.titulo,
        grupoId: tarea.classroomId,
        ...(tarea.cerrada === undefined ? {} : { cerrada: tarea.cerrada }),
        ...(tarea.cerrada && tarea.venceEl ? { venceEl: new Date(tarea.venceEl as string | Date).toISOString() } : {}),
        entregaron: destinatarios.filter((m) => entregadas.has(`${tarea.id}|${m.userId}`)).length,
        de,
      }
    })
    .filter((t) => datos.conLasDeCero || t.entregaron > 0)
    .sort((a, b) => a.id - b.id)
}

export function contarTareasPorAlumno(datos: {
  tareas: readonly TareaConDestinatario[]
  miembros: readonly { classroomId: number; userId: string }[]
  entregas: readonly { assignmentId: number; userId: string }[]
}): Map<string, TareasDeUnAlumno> {
  const entregadas = new Set(datos.entregas.map((e) => `${e.assignmentId}|${e.userId}`))
  const asignadasA = new Map<string, Set<number>>()
  for (const miembro of datos.miembros) {
    for (const tarea of datos.tareas) {
      if (tarea.classroomId !== miembro.classroomId || !visibleParaAlumno(tarea.destinatario, miembro.userId)) continue
      const lista = asignadasA.get(miembro.userId) ?? new Set<number>()
      lista.add(tarea.id)
      asignadasA.set(miembro.userId, lista)
    }
  }
  return new Map(
    [...asignadasA].map(([userId, ids]) => [
      userId,
      { asignadas: ids.size, entregadas: [...ids].filter((id) => entregadas.has(`${id}|${userId}`)).length },
    ]),
  )
}

/** EQC8.2 · Una tarea que ya cerró sin que la entregaran todos. */
export interface TareaVencida {
  id: number
  grupoId: number
  titulo: string
  venceEl: string
  faltan: number
}

/**
 * EQC8.2 · ¿Entró al grupo (o fue sumado por nombre) cuando la tarea ya había vencido? La usan «Para hoy», la tarjeta y
 * «Quién falta»: así las tres cuentas coinciden. Sin alguno de los dos datos, no.
 */
export function entroDespuesDelVencimiento(entro: unknown, venceEl: unknown): boolean {
  if (!entro || !venceEl) return false
  return new Date(entro as string | Date).getTime() > new Date(venceEl as string | Date).getTime()
}

/**
 * EQC8.2 · De las tareas ya vencidas, cuántos no las entregaron. No cuenta a quien entró al grupo (o fue sumado) después del
 * vencimiento. Los invitados que no entraron cuentan, como en `entregasPorTarea`. Sin lecturas propias.
 */
export function vencidasSinEntregar(datos: {
  tareas: readonly (TareaConDestinatario & { titulo: string; venceEl: string })[]
  miembros: readonly { classroomId: number; userId: string; entro: string | null }[]
  entregas: readonly { assignmentId: number; userId: string }[]
  invitados?: readonly { classroomId: number; id: number; creadaEl?: string }[]
}): TareaVencida[] {
  const entregadas = new Set(datos.entregas.map((e) => `${e.assignmentId}|${e.userId}`))
  return datos.tareas
    .map((tarea) => {
      const aTiempo = (fecha: string | null | undefined) => !entroDespuesDelVencimiento(fecha, tarea.venceEl)
      const { destinatario } = tarea
      const miembros = datos.miembros.filter(
        (m) => m.classroomId === tarea.classroomId && visibleParaAlumno(destinatario, m.userId) && aTiempo(m.entro) && !entregadas.has(`${tarea.id}|${m.userId}`),
      )
      const sinEntrar = (datos.invitados ?? []).filter(
        (i) =>
          i.classroomId === tarea.classroomId &&
          aTiempo(i.creadaEl) &&
          (esDelGrupo(destinatario) || destinatario.soloInvitacionId === i.id || Boolean(destinatario.lista?.invitacionIds.includes(i.id))),
      )
      return { id: tarea.id, grupoId: tarea.classroomId, titulo: tarea.titulo, venceEl: tarea.venceEl, faltan: miembros.length + sinEntrar.length }
    })
    .filter((t) => t.faltan > 0)
    .sort((a, b) => a.id - b.id)
}
