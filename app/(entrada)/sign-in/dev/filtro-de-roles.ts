/**
 * Ingreso de desarrollo · el filtro por rol (solo staging).
 *
 * La lista se reparte por rol: con un solo `LIMIT`, los docentes que crean los
 * recorridos llenaban todo y las alumnas de las pruebas no aparecían.
 */

/** Cuántos usuarios de cada rol se muestran cuando no hay filtro. */
export const POR_ROL = 25
/** Con el filtro puesto hay un solo rol, así que entran más. */
export const CON_FILTRO = 60

export const ROLES = [
  { clave: 'docente', rol: 'DOCENTE', etiqueta: 'Docentes' },
  { clave: 'alumno', rol: 'ALUMNO', etiqueta: 'Alumnos' },
  { clave: 'sin-rol', rol: 'sin rol', etiqueta: 'Sin rol' },
] as const

/** El valor de `?rol=` convertido al rol de la base, o null (sin filtro) si no es uno conocido. */
export function rolDelFiltro(valor: string | string[] | undefined): string | null {
  const clave = Array.isArray(valor) ? valor[0] : valor
  return ROLES.find((r) => r.clave === clave)?.rol ?? null
}

export function limiteDelFiltro(rol: string | null): number {
  return rol ? CON_FILTRO : POR_ROL
}

/** «mostrando 25 de 112». */
export function textoDeConteo(mostrados: number, total: number): string {
  return `mostrando ${mostrados} de ${total}`
}
