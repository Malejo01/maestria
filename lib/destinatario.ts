/**
 * L0: a quién va una asignación. Puro y con tests (lib/destinatario.test.ts).
 *
 * Con `soloUserId` y `soloInvitacionId` en null, la asignación es del grupo,
 * como fue siempre. Con uno cargado, es sólo para esa persona: un diagnóstico
 * armado desde la ficha de un alumno no lo ve el resto del grupo.
 *
 * Las consultas leen las dos columnas con `to_jsonb(a) ->> 'solo_user_id'` y
 * no con `a.solo_user_id`: sin la migración 028 la clave no existe, da NULL, y
 * todo queda del grupo, como hoy (la válvula). Por eso el filtro vive acá y no
 * en el SQL: una sola regla, con tests, para la lista del alumno, la entrada
 * al cuestionario y el guardado del intento.
 */

/**
 * AD3a: una tarea para varios alumnos del grupo (migración 052). Una lista
 * vacía, o ausente, no es una lista: la tarea es del grupo o individual, como
 * antes. Con la lista, la ven sólo ellos.
 */
export interface ListaDeDestinatarios {
  userIds: string[]
  invitacionIds: number[]
}

export interface DestinatarioDeAsignacion {
  soloUserId: string | null
  soloInvitacionId: number | null
  /** Sólo si la tarea va a varios (052). Ausente en todo lo anterior. */
  lista?: ListaDeDestinatarios
  /**
   * La marca `classroom_assignments.para_varios` (052). Es la que decide que una
   * tarea es «para varios», no que la lista tenga filas: con la marca y la lista
   * vacía (se fueron todos, se borraron sus cuentas) NADIE la ve; nunca pasa a ser del grupo.
   */
  paraVarios?: boolean
}

function esParaVarios(asignacion: DestinatarioDeAsignacion): boolean {
  const lista = asignacion.lista
  return asignacion.paraVarios === true || (lista !== undefined && lista.userIds.length + lista.invitacionIds.length > 0)
}

/** ¿Es del grupo entero? */
export function esDelGrupo(asignacion: DestinatarioDeAsignacion): boolean {
  return asignacion.soloUserId === null && asignacion.soloInvitacionId === null && !esParaVarios(asignacion)
}

/** ¿Va a varios alumnos elegidos (no al grupo, no a uno solo)? */
export function esDeVarios(asignacion: DestinatarioDeAsignacion): boolean {
  return asignacion.soloUserId === null && asignacion.soloInvitacionId === null && esParaVarios(asignacion)
}

/**
 * ¿La ve este alumno? Las del grupo, sí; las individuales, sólo la suya; las de
 * varios, sólo los de la lista. Una asignación de una invitación que todavía no
 * se reclamó no la ve nadie: el "Soy yo" la pasa a `soloUserId` (o, en la
 * lista, de `invitacionIds` a `userIds`) en el momento en que la invitación se usa.
 */
export function visibleParaAlumno(asignacion: DestinatarioDeAsignacion, userId: string): boolean {
  if (esDelGrupo(asignacion)) return true
  if (asignacion.soloUserId !== null && asignacion.soloUserId === userId) return true
  return asignacion.lista?.userIds.includes(userId) ?? false
}

/**
 * ¿Entre cuántos se reparte la tarea? Para «entregaron X de N» y los pendientes.
 * Del grupo: los miembros activos. Individual: uno. De varios: los de la lista
 * que siguen en el grupo, más las invitaciones todavía sin usar (la lista no
 * incluye a quien se fue del grupo).
 */
export function cantidadDeDestinatarios(asignacion: DestinatarioDeAsignacion, miembrosActivos: readonly string[]): number {
  if (esDelGrupo(asignacion)) return miembrosActivos.length
  if (asignacion.soloUserId !== null || asignacion.soloInvitacionId !== null) return 1
  const lista = asignacion.lista
  if (!lista) return 0
  const activos = new Set(miembrosActivos)
  return lista.userIds.filter((id) => activos.has(id)).length + lista.invitacionIds.length
}

function numeroOnull(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isFinite(n) ? n : null
}

/** La lista de una fila que trae `destinatarios`: un arreglo (o su JSON) de `{ user_id, invitation_id }`. Vacía o ilegible: sin lista. */
export function listaDeFila(fila: Record<string, unknown>): ListaDeDestinatarios | undefined {
  let crudo = fila.destinatarios
  if (typeof crudo === 'string') {
    try {
      crudo = JSON.parse(crudo)
    } catch {
      return undefined
    }
  }
  if (!Array.isArray(crudo)) return undefined
  const userIds: string[] = []
  const invitacionIds: number[] = []
  for (const item of crudo) {
    if (typeof item !== 'object' || item === null) continue
    const { user_id: usuario, invitation_id: invitacion } = item as Record<string, unknown>
    if (typeof usuario === 'string' && usuario !== '') userIds.push(usuario)
    else {
      const id = numeroOnull(invitacion)
      if (id !== null) invitacionIds.push(id)
    }
  }
  return userIds.length + invitacionIds.length > 0 ? { userIds, invitacionIds } : undefined
}

/**
 * Lee el destinatario de una fila que trae `solo_user_id` y `solo_invitacion_id`
 * (pueden faltar: sin la 028) y, si se le agregó, `destinatarios` (sin la 052 no
 * está: lib/destinatarios-server.ts).
 */
export function destinatarioDeFila(fila: Record<string, unknown>): DestinatarioDeAsignacion {
  const usuario = fila.solo_user_id
  const invitacion = fila.solo_invitacion_id
  const lista = listaDeFila(fila)
  const marca = fila.para_varios
  const paraVarios = marca === true || marca === 't' || marca === 'true'
  return {
    soloUserId: typeof usuario === 'string' && usuario !== '' ? usuario : null,
    soloInvitacionId: invitacion === null || invitacion === undefined || invitacion === '' ? null : Number(invitacion),
    ...(lista ? { lista } : {}),
    ...(paraVarios ? { paraVarios } : {}),
  }
}

/**
 * ¿Este diagnóstico es de esta persona? Para la ficha: un alumno ve los suyos
 * y los de la invitación con la que entró. Uno del grupo (null) no es de nadie
 * en particular: se ve en el grupo, no en la ficha.
 */
export function diagnosticoEsDe(
  destinatario: { userId: string } | { invitacionId: number } | null,
  quien: { userId: string | null; invitacionId: number | null },
): boolean {
  if (destinatario === null) return false
  if ('userId' in destinatario) return quien.userId !== null && destinatario.userId === quien.userId
  return quien.invitacionId !== null && destinatario.invitacionId === quien.invitacionId
}
