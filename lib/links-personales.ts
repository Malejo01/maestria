/**
 * BS0b · Lo que no toca la base: el plazo y la forma del link personal de un alumno invitado, y cuándo dos miembros de un grupo
 * parecen la misma persona. La parte que lee y escribe es lib/links-personales-server.ts (migración 075).
 */

/** Cuánto dura un link personal. 30 días: alcanza para un trimestre de tareas por WhatsApp y un link filtrado se apaga solo. */
export const DIAS_DEL_LINK_PERSONAL = 30

/** Cuántos links vigentes tiene a la vez un miembro. El token se ve una sola vez, así que cada «Copiar» crea uno nuevo; al pasar de acá se revoca el más viejo. */
export const MAXIMO_DE_LINKS_VIGENTES = 5

export function venceElDelLinkPersonal(ahora: Date, dias: number = DIAS_DEL_LINK_PERSONAL): Date {
  return new Date(ahora.getTime() + dias * 86_400_000)
}

/** El link que abre la docente o el alumno: `/aula/p/<token>` (la ruta lo canjea y manda a «Mis tareas»). */
export function urlDelLinkPersonal(origen: string, token: string): string {
  return `${origen.replace(/\/+$/, '')}/aula/p/${token}`
}

/** El nombre para comparar: sin mayúsculas, tildes ni espacios de más. «  María  Pérez» y «maria perez» son el mismo. */
export function nombreParaComparar(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export interface MiembroParaComparar {
  memberId: number
  nombre: string
}

export interface ParDeNombreRepetido {
  /** El miembro más antiguo del grupo con ese nombre: el que se queda con todo si la docente los une. */
  viejo: MiembroParaComparar
  /** El que entró de nuevo. */
  nuevo: MiembroParaComparar
}

/**
 * Los pares «entró de nuevo»: por cada nombre repetido, el más antiguo (menor id de miembro) contra cada uno de los siguientes.
 * `descartados` trae los pares que la docente ya dijo «Son dos personas» (clave `viejo:nuevo`, ver `clavePar`).
 */
export function paresDeNombreRepetido(miembros: MiembroParaComparar[], descartados: ReadonlySet<string> = new Set()): ParDeNombreRepetido[] {
  const porNombre = new Map<string, MiembroParaComparar[]>()
  for (const m of [...miembros].sort((a, b) => a.memberId - b.memberId)) {
    const clave = nombreParaComparar(m.nombre)
    if (!clave) continue
    porNombre.set(clave, [...(porNombre.get(clave) ?? []), m])
  }
  const pares: ParDeNombreRepetido[] = []
  for (const grupo of porNombre.values()) {
    const [viejo, ...resto] = grupo
    for (const nuevo of resto) {
      if (!descartados.has(clavePar(viejo.memberId, nuevo.memberId))) pares.push({ viejo, nuevo })
    }
  }
  return pares.sort((a, b) => a.nuevo.memberId - b.nuevo.memberId)
}

export const clavePar = (viejo: number, nuevo: number) => `${viejo}:${nuevo}`
