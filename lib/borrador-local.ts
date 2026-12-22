import { DIAS_DE_VIGENCIA, almacenDelNavegador, type Almacen } from './borrador-cuestionario'

/**
 * EQB7.5 (LS479) · El borrador local de los formularios largos del docente.
 *
 * Si la sesión vence (o se cierra la pestaña) a mitad de un formulario, lo escrito se pierde. Acá se guarda en `localStorage`, con la
 * clave atada al id de la persona (otra cuenta del mismo dispositivo no lo ve), que vence a los 7 días y que se borra cuando el envío sale
 * bien. Solo guarda lo que la docente escribió: quien llama decide qué valor entra.
 *
 * Puro (sin `window`): el `Almacen` se inyecta, igual que en `borrador-cuestionario.ts`, que ya resolvía el vencimiento y el almacén.
 */

export { DIAS_DE_VIGENCIA, almacenDelNavegador }
export type { Almacen }

/** Si cambia la forma de lo guardado, se sube y los borradores viejos se descartan. */
export const VERSION_DEL_ESQUEMA = 1
/** Un borrador más grande que esto no se guarda (la cuota del navegador es chica y compartida). */
export const TOPE_DE_BYTES = 200_000

const PREFIJO = 'maestria:borrador-local:'
const MS_POR_DIA = 24 * 60 * 60 * 1000

interface Guardado<T> {
  version: number
  duenio: string
  guardadoEl: string
  valor: T
}

export interface BorradorLocal<T> {
  valor: T
  guardadoEl: string
}

export function claveLocal(duenio: string, clave: string): string {
  return `${PREFIJO}${duenio}:${clave}`
}

/** `true` si quedó guardado. Con almacén roto, lleno o un valor sobre el tope, no rompe: devuelve `false`. */
export function guardar<T>(almacen: Almacen | null, duenio: string, clave: string, valor: T, ahora: Date = new Date()): boolean {
  if (!almacen || !duenio) return false
  try {
    const texto = JSON.stringify({ version: VERSION_DEL_ESQUEMA, duenio, guardadoEl: ahora.toISOString(), valor } satisfies Guardado<T>)
    if (texto.length > TOPE_DE_BYTES) return false
    almacen.setItem(claveLocal(duenio, clave), texto)
    return true
  } catch {
    return false
  }
}

/** `null` si no hay, si venció, si es de otra persona o si no tiene la forma esperada (en esos casos lo vencido o ajeno se limpia). */
export function leer<T>(almacen: Almacen | null, duenio: string, clave: string, ahora: Date = new Date()): BorradorLocal<T> | null {
  if (!almacen || !duenio) return null
  try {
    const crudo = almacen.getItem(claveLocal(duenio, clave))
    if (!crudo) return null
    const dato = JSON.parse(crudo) as Partial<Guardado<T>> | null
    const forma = dato && typeof dato === 'object' && dato.version === VERSION_DEL_ESQUEMA && typeof dato.guardadoEl === 'string' && 'valor' in dato
    const edad = forma ? ahora.getTime() - Date.parse(dato.guardadoEl as string) : NaN
    if (!forma || dato.duenio !== duenio || !Number.isFinite(edad) || edad > DIAS_DE_VIGENCIA * MS_POR_DIA) {
      borrar(almacen, duenio, clave)
      return null
    }
    return { valor: dato.valor as T, guardadoEl: dato.guardadoEl as string }
  } catch {
    return null
  }
}

export function borrar(almacen: Almacen | null, duenio: string, clave: string): void {
  if (!almacen || !duenio) return
  try {
    almacen.removeItem(claveLocal(duenio, clave))
  } catch {
    // Nada que hacer: el peor caso es que el aviso vuelva a aparecer.
  }
}
