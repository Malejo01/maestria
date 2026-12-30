import { invitacionesSinUsar, normalizarNombre } from '@/lib/alumnos-docente'
import type { InvitacionCruda, MiembroCrudo } from '@/lib/alumnos-docente'

/**
 * L59 (O3) · Quiénes quedan fuera del cupo de un plan pago (decisión del consejo, para revisar por Mauro).
 * Entran los primeros por fecha de llegada a la docente: la más vieja entre `joined_at` de sus grupos abiertos
 * y la creación de su invitación; a igual fecha, por id. Se cuenta como el cupo (`contarLugares`): por persona,
 * las invitaciones sin usar ocupan lugar, los de un grupo de ejemplo no. Quien llama ya sacó los grupos que no
 * entran en el plan. En Aula, primero el tope de cada curso y después el total de los cursos pagos.
 */

export interface LugaresParaElOrden {
  miembros: Pick<MiembroCrudo, 'userId' | 'nombre' | 'grupoId' | 'seSumoEl' | 'ejemplo'>[]
  invitaciones: Pick<InvitacionCruda, 'id' | 'nombre' | 'grupoId' | 'creadaEl'>[]
  quitados?: Pick<MiembroCrudo, 'nombre' | 'grupoId'>[]
}

export interface AfueraEnUnGrupo {
  userIds: string[]
  invitacionIds: number[]
}

export interface QuedanAfuera {
  /** Personas distintas (e invitaciones sin usar) afuera en algún grupo. */
  personas: number
  /** Solo los grupos con alguien afuera, cada lista en orden de llegada. */
  porGrupo: Map<number, AfueraEnUnGrupo>
}

interface Lugar {
  clave: string
  llegada: string
  userId?: string
  invitacionId?: number
  grupos: Set<number>
}

const porLlegada = (a: Lugar, b: Lugar) =>
  a.llegada.localeCompare(b.llegada) || a.clave.localeCompare(b.clave, 'en', { numeric: true })

export function quienesQuedanAfuera(
  lugares: LugaresParaElOrden,
  limite: { cupo: number | null; porCurso?: number | null },
): QuedanAfuera {
  const miembros = lugares.miembros.filter((m) => !m.ejemplo)
  const sinUsar = invitacionesSinUsar(miembros, lugares.invitaciones, lugares.quitados ?? [])

  const personas = new Map<string, Lugar>()
  for (const m of miembros) {
    const lugar = personas.get(m.userId) ?? { clave: m.userId, userId: m.userId, llegada: m.seSumoEl, grupos: new Set<number>() }
    lugar.grupos.add(m.grupoId)
    // La invitación con la que entró (mismo nombre en el mismo grupo), si es anterior, es cuándo llegó.
    const nombre = normalizarNombre(m.nombre)
    const suyas = lugares.invitaciones.filter((i) => i.grupoId === m.grupoId && normalizarNombre(i.nombre) === nombre)
    for (const fecha of [m.seSumoEl, ...suyas.map((i) => i.creadaEl)]) if (fecha < lugar.llegada) lugar.llegada = fecha
    personas.set(m.userId, lugar)
  }
  const todos: Lugar[] = [
    ...personas.values(),
    ...sinUsar.map((i) => ({ clave: `inv:${i.id}`, invitacionId: i.id, llegada: i.creadaEl, grupos: new Set([i.grupoId]) })),
  ].sort(porLlegada)

  const afuera = new Map<number, Set<string>>()
  const dejarAfuera = (grupoId: number, clave: string) => afuera.set(grupoId, (afuera.get(grupoId) ?? new Set()).add(clave))

  if (limite.porCurso != null) {
    const ocupados = new Map<number, number>()
    for (const lugar of todos) {
      for (const grupoId of lugar.grupos) {
        const n = (ocupados.get(grupoId) ?? 0) + 1
        ocupados.set(grupoId, n)
        if (n > limite.porCurso) dejarAfuera(grupoId, lugar.clave)
      }
    }
  }
  if (limite.cupo !== null) {
    const conLugar = todos.filter((l) => [...l.grupos].some((g) => !afuera.get(g)?.has(l.clave)))
    for (const lugar of conLugar.slice(Math.max(0, limite.cupo))) for (const grupoId of lugar.grupos) dejarAfuera(grupoId, lugar.clave)
  }

  const porGrupo = new Map<number, AfueraEnUnGrupo>()
  for (const [grupoId, claves] of afuera) {
    const deEste = todos.filter((l) => claves.has(l.clave))
    porGrupo.set(grupoId, {
      userIds: deEste.flatMap((l) => (l.userId === undefined ? [] : [l.userId])),
      invitacionIds: deEste.flatMap((l) => (l.invitacionId === undefined ? [] : [l.invitacionId])),
    })
  }
  return { personas: new Set([...afuera.values()].flatMap((s) => [...s])).size, porGrupo }
}

/** Si ese alumno del pedido está entre los de afuera. */
export const quedaAfuera = (fuera: AfueraEnUnGrupo, alumno: { userId?: string; invitacionId?: number }) =>
  (alumno.userId !== undefined && fuera.userIds.includes(alumno.userId)) ||
  (alumno.invitacionId !== undefined && fuera.invitacionIds.includes(alumno.invitacionId))
