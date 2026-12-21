import { createHash } from 'node:crypto'

/**
 * CZ1 · ¿El nombre de la invitada es el de la cuenta con la que se entró? Es la regla que frena el traspaso automático en una compu
 * compartida (C203): sin tildes, sin mayúsculas, sin signos y con los espacios juntados. Coincide si la primera palabra de la invitada
 * es la primera de la cuenta, o si el nombre entero de la invitada aparece como palabras seguidas en el de la cuenta. Con cualquiera de
 * los dos vacío o nulo, no coincide (ante la duda se pregunta). Pura: sin base ni red.
 */
function palabras(nombre: string | null | undefined): string[] {
  if (!nombre) return []
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}

export function mismoNombre(invitada: string | null | undefined, cuenta: string | null | undefined): boolean {
  const a = palabras(invitada)
  const c = palabras(cuenta)
  if (a.length === 0 || c.length === 0) return false
  if (a[0] === c[0]) return true
  for (let i = 0; i + a.length <= c.length; i++) {
    if (a.every((p, j) => c[i + j] === p)) return true
  }
  return false
}

/** Los nombres que leyó la base para un traspaso: el de la invitada de la cookie, el de la vigente (si hubo salto de BS0b2) y el de la cuenta. */
export interface NombresDelTraspaso {
  invitada: string | null
  vigente: string | null
  cuenta: string | null
}

/** Con el salto de BS0b2 alcanza con que coincida uno de los dos nombres de la invitada. */
export function algunNombreCoincide(n: NombresDelTraspaso): boolean {
  return mismoNombre(n.invitada, n.cuenta) || mismoNombre(n.vigente, n.cuenta)
}

/**
 * CZ1 · Un identificador opaco del par (invitada de la cookie, cuenta): 16 hex de un hash. El 409 lo devuelve para que el navegador
 * recuerde «No soy …» solo para ESTE par; no expone ids y no se puede deshacer. Solo del servidor.
 */
export function parDelTraspaso(guestId: string, userId: string): string {
  return createHash('sha256').update(`cz1:${guestId}:${userId}`).digest('hex').slice(0, 16)
}
