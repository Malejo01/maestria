import { normalizar } from '@/lib/buscar-alumno'
import { esEmpiezaFlojo, temaMasFlojoDe, temasParaArmarle, type TemaDeAlumno } from '@/lib/alumnos-docente'
import { andaFlojoEn } from '@/lib/tarea-para-alumno'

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
  /** CE4 · El tema en el que peor le va (con 5 respuestas o más), para mostrarlo junto al nombre. */
  temaFlojo?: string | null
  /** CE2 · Sin tema «Flojo», el que «Empieza flojo» (menos de 5 respuestas y menos de la mitad bien). */
  temaEmpiezaFlojo?: string | null
  /** CE4 · Todos los temas en los que anda flojo («Flojo» y «Empieza flojo»): para elegir a los que andan flojos en los de la tarea. */
  flojos?: string[]
  /** CE7b · Los temas en «Flojo» (el peor primero), para la línea de cada alumno. */
  temasFlojo?: string[]
  /** CE7b · Los temas que «Empiezan flojo» (menos de 5 respuestas y menos de la mitad bien). */
  temasEmpiezanFlojo?: string[]
  /** CE4 · Cuándo hizo algo por última vez (ISO), tareas y práctica. */
  ultimaVez?: string | null
}

/** CE4 · A cada alumno, su tema flojo y su última actividad. Todo viene ya leído: acá no se toca la base. */
export function conContextoDeActividad(
  alumnos: readonly AlumnoElegible[],
  temasPorAlumno: ReadonlyMap<string, readonly TemaDeAlumno[]>,
  ultimaVezPorAlumno: ReadonlyMap<string, string>,
): AlumnoElegible[] {
  return alumnos.map((alumno) => {
    if (!alumno.userId) return alumno
    const temas = [...(temasPorAlumno.get(alumno.userId) ?? [])]
    return {
      ...alumno,
      temaFlojo: temaMasFlojoDe(temas)?.tema ?? null,
      temaEmpiezaFlojo:
        [...temas]
          .filter((t) => t.estado === 'sin_datos' && esEmpiezaFlojo(t.correctas, t.calificadas))
          .sort((a, b) => a.correctas / a.calificadas - b.correctas / b.calificadas || a.tema.localeCompare(b.tema, 'es'))[0]?.tema ?? null,
      flojos: temasParaArmarle(temas),
      temasFlojo: temasParaArmarle(temas.filter((t) => t.estado === 'flojo')),
      temasEmpiezanFlojo: temasParaArmarle(temas.filter((t) => t.estado !== 'flojo')),
      ultimaVez: ultimaVezPorAlumno.get(alumno.userId) ?? null,
    }
  })
}

/** CE4 · Las claves de los que andan flojos en alguno de los temas de la tarea. */
export function clavesDeLosFlojosEn(alumnos: readonly AlumnoElegible[], temasDeLaTarea: readonly string[]): string[] {
  return alumnos.filter((alumno) => andaFlojoEn(alumno.flojos, temasDeLaTarea)).map((alumno) => alumno.clave)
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

/** CE7b · Cuántos temas se nombran en la línea de cada alumno antes de «y N más». */
export const TEMAS_EN_LA_LINEA = 2

/**
 * CE7b · La línea de temas de un alumno: sus temas «Flojo» y los que «Empiezan flojo» (mismo criterio que la ficha),
 * con tope de `TEMAS_EN_LA_LINEA` entre los dos grupos; el resto se cuenta en `resto`. Los «Flojo» van primero.
 * Sin `temasFlojo`/`temasEmpiezanFlojo` (una respuesta vieja) se usan los campos de un solo tema.
 */
export function lineaDeTemas(
  alumno: Pick<AlumnoElegible, 'temaFlojo' | 'temaEmpiezaFlojo' | 'temasFlojo' | 'temasEmpiezanFlojo'>,
  tope: number = TEMAS_EN_LA_LINEA,
): { flojo: string[]; empieza: string[]; resto: number } {
  const flojos = alumno.temasFlojo ?? (alumno.temaFlojo ? [alumno.temaFlojo] : [])
  const empiezan = alumno.temasEmpiezanFlojo ?? (alumno.temaEmpiezaFlojo ? [alumno.temaEmpiezaFlojo] : [])
  const flojo = flojos.slice(0, tope)
  const empieza = empiezan.slice(0, Math.max(0, tope - flojo.length))
  return { flojo, empieza, resto: flojos.length + empiezan.length - flojo.length - empieza.length }
}

/** CE7b · Las claves de los destinatarios de una asignación (filas `{ user_id, invitation_id }`), en el orden dado y sin repetir. */
export function clavesDeDestinatarios(filas: readonly { user_id?: unknown; invitation_id?: unknown }[]): string[] {
  const claves: string[] = []
  for (const fila of filas) {
    const clave =
      fila.user_id != null && fila.user_id !== ''
        ? claveDeMiembro(String(fila.user_id))
        : fila.invitation_id != null && Number.isFinite(Number(fila.invitation_id))
          ? claveDeInvitacion(Number(fila.invitation_id))
          : null
    if (clave && !claves.includes(clave)) claves.push(clave)
  }
  return claves
}
