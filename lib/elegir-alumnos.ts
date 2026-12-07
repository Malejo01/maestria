import { normalizar } from '@/lib/buscar-alumno'

/**
 * AS2 · La lógica pura de «Elegir alumnos»: filtrar sin tildes ni mayúsculas,
 * contar y armar los destinatarios que viajan al servidor.
 */

/** Un alumno que se puede elegir: un miembro activo o una invitación que todavía no entró. */
export interface AlumnoElegible {
  /** `u:<userId>` o `i:<invitacionId>`: identifica al alumno en la selección. */
  clave: string
  userId: string | null
  invitacionId: number | null
  nombre: string
  /** Invitado, todavía no entró. */
  pendiente: boolean
}

export type Destinatario = { userId: string } | { invitacionId: number }

export const claveDeMiembro = (userId: string) => `u:${userId}`
export const claveDeInvitacion = (invitacionId: number) => `i:${invitacionId}`

/** Los que coinciden con lo escrito (en cualquier parte del nombre). Sin texto, todos. */
export function filtrarElegibles(alumnos: readonly AlumnoElegible[], texto: string): AlumnoElegible[] {
  const buscado = normalizar(texto)
  if (!buscado) return [...alumnos]
  return alumnos.filter((alumno) => normalizar(alumno.nombre).includes(buscado))
}

/** Cuántos de los elegidos siguen existiendo en el grupo (una selección vieja no cuenta de más). */
export function contarElegidos(alumnos: readonly AlumnoElegible[], elegidos: ReadonlySet<string>): number {
  return alumnos.reduce((n, alumno) => (elegidos.has(alumno.clave) ? n + 1 : n), 0)
}

/** Los destinatarios del POST, en el orden de la lista. */
export function destinatariosDe(alumnos: readonly AlumnoElegible[], elegidos: ReadonlySet<string>): Destinatario[] {
  const salida: Destinatario[] = []
  for (const alumno of alumnos) {
    if (!elegidos.has(alumno.clave)) continue
    if (alumno.userId) salida.push({ userId: alumno.userId })
    else if (alumno.invitacionId !== null) salida.push({ invitacionId: alumno.invitacionId })
  }
  return salida
}

/** Marca o desmarca a todos los que se ven (los filtrados), sin tocar a los que no se ven. */
export function alternarVisibles(
  elegidos: ReadonlySet<string>,
  visibles: readonly AlumnoElegible[],
  marcar: boolean,
): Set<string> {
  const siguiente = new Set(elegidos)
  for (const alumno of visibles) {
    if (marcar) siguiente.add(alumno.clave)
    else siguiente.delete(alumno.clave)
  }
  return siguiente
}

/** ¿Están todos los que se ven elegidos? (y hay alguno). */
export function todosLosVisiblesElegidos(visibles: readonly AlumnoElegible[], elegidos: ReadonlySet<string>): boolean {
  return visibles.length > 0 && visibles.every((alumno) => elegidos.has(alumno.clave))
}

interface TareaGuardada {
  id: number
  teacher_program_id: number
  status?: string | null
  tipo?: string | null
  borrador?: string | boolean | null
}

/**
 * Las tareas de la materia que se pueden mandar a un alumno: guardadas y
 * aprobadas (no «sin aprobar»), ni borradores ni diagnósticos.
 */
export function tareasMandables<T extends TareaGuardada>(tareas: readonly T[], materiaId: number): T[] {
  return tareas.filter(
    (t) =>
      Number(t.teacher_program_id) === Number(materiaId) &&
      t.status === 'saved' &&
      (t.tipo ?? 'tarea') !== 'diagnostico' &&
      t.borrador !== true &&
      t.borrador !== 'true',
  )
}

/** Los nombres de los elegidos, en el orden de la lista. */
export function nombresDe(alumnos: readonly AlumnoElegible[], elegidos: ReadonlySet<string>): string[] {
  return alumnos.filter((alumno) => elegidos.has(alumno.clave)).map((alumno) => alumno.nombre)
}

/** «Ana Pérez», «Ana Pérez y Hugo Paz», «Ana Pérez y 2 más»: a quién le llegó la tarea. */
export function aQuienLlego(nombres: readonly string[]): string {
  if (nombres.length === 0) return ''
  if (nombres.length === 1) return nombres[0]
  if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`
  return `${nombres[0]} y ${nombres.length - 1} más`
}

/** El primer nombre de pila de «Ana Pérez». */
export function nombreDePila(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? ''
}

/**
 * Los elegidos para mostrar arriba de la lista: hasta `maximo` nombres y, si hay más,
 * cuántos quedan sin nombrar.
 */
export function resumenDeElegidos<T>(elegidos: readonly T[], maximo = 5): { vistos: T[]; restantes: number } {
  return { vistos: elegidos.slice(0, maximo), restantes: Math.max(0, elegidos.length - maximo) }
}

/** «Cleo Díaz, Hugo Paz y Karina Soto»: la lista de nombres en una frase. */
export function listaEnFrase(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres.join('')
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

/**
 * AS8b · Cuáles de las tareas mandables el alumno ya hizo, según los títulos de
 * las tareas de su ficha. La ficha sólo trae el título (no el id de la tarea
 * guardada), así que se compara sin mayúsculas ni espacios de más.
 */
export function idsDeTareasHechas<T extends { id: number; title: string }>(
  tareas: readonly T[],
  titulosHechos: readonly (string | null | undefined)[],
): Set<number> {
  const clave = (texto: string) => texto.trim().replace(/\s+/g, ' ').toLowerCase()
  const hechos = new Set(titulosHechos.filter((t): t is string => Boolean(t?.trim())).map(clave))
  return new Set(tareas.filter((t) => hechos.has(clave(t.title))).map((t) => t.id))
}
