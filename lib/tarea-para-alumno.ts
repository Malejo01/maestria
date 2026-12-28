import { temasDeMateria, temasParaArmarle, type TemaDeAlumno } from '@/lib/alumnos-docente'
import { normalizarTema } from '@/lib/a-reforzar'
import { CATEGORIA_POR_DEFECTO } from '@/lib/importar-moodle-constantes'

/**
 * CE2 · «Armarle una tarea nueva» desde la ficha: el alumno y sus temas flojos viajan en la URL del armado.
 * Todo esto es puro. Lo que llega en la URL NO es de fiar: se valida contra los alumnos y la materia de la docente
 * (`validarAlumnoParaArmar`) y contra el temario de la materia (`temasParaTildar`); lo que no corresponde se descarta en silencio.
 */

/** Cuántos temas viajan en la URL como máximo: una tarea con más no se lee, y la URL no crece sin tope. */
export const TEMAS_EN_LA_URL = 6

export interface PedidoDeArmado {
  materiaId: number | null
  alumnoId: string | null
  temas: string[]
}

/** El enlace al armado de una tarea, con el alumno y los temas si los hay. */
export function hrefDeArmarParaAlumno({ materiaId, alumnoId, temas = [] }: { materiaId: number | null; alumnoId?: string | null; temas?: readonly string[] }): string {
  const partes = ['seccion=tareas', 'armar=1']
  if (materiaId) partes.push(`materia=${materiaId}`)
  if (alumnoId) {
    partes.push(`alumno=${encodeURIComponent(alumnoId)}`)
    // L14-a: la categoría por defecto de lo importado de Moodle no es un tema del temario.
    for (const tema of temas.filter((t) => t !== CATEGORIA_POR_DEFECTO).slice(0, TEMAS_EN_LA_URL)) partes.push(`temas=${encodeURIComponent(tema)}`)
  }
  return `/teacher?${partes.join('&')}`
}

/** Lo que pide la URL del armado: nada que no sea un texto no vacío entra. */
export function pedidoDeArmado(parametros: { get(nombre: string): string | null; getAll(nombre: string): string[] }): PedidoDeArmado {
  const materia = Number(parametros.get('materia'))
  const alumno = (parametros.get('alumno') ?? '').trim()
  return {
    materiaId: Number.isInteger(materia) && materia > 0 ? materia : null,
    alumnoId: alumno && alumno.length <= 200 ? alumno : null,
    temas: parametros.getAll('temas').map((t) => t.trim()).filter(Boolean),
  }
}

export interface AlumnoParaValidar {
  userId: string | null
  nombre: string
  materias: { id: number }[]
}

/**
 * El alumno pedido, si es de esta docente (está en SU lista) y de esa materia. Sin materia no se asigna a nadie: el armado
 * no sabría de qué materia es. Cualquier otra cosa: null, sin ruido.
 */
export function validarAlumnoParaArmar(
  alumnoId: string | null,
  materiaId: number | null,
  alumnos: readonly AlumnoParaValidar[],
): { userId: string; nombre: string } | null {
  if (!alumnoId || !materiaId) return null
  const alumno = alumnos.find((a) => a.userId === alumnoId)
  if (!alumno?.userId) return null
  if (!alumno.materias.some((m) => Number(m.id) === Number(materiaId))) return null
  return { userId: alumno.userId, nombre: alumno.nombre }
}

/** ¿Algún tema de `flojos` es uno de los `temas` de la tarea? (sin mayúsculas, tildes ni signos). */
export function andaFlojoEn(flojos: readonly string[] | undefined, temasDeLaTarea: readonly string[]): boolean {
  if (!flojos?.length || temasDeLaTarea.length === 0) return false
  const pedidos = new Set(temasDeLaTarea.map(normalizarTema).filter(Boolean))
  return flojos.some((t) => pedidos.has(normalizarTema(t)))
}

/**
 * EQC9.1 · Con qué materia y qué temas se le arma la tarea a un alumno de varias: la materia donde más temas le cuestan según
 * lo que respondió en ELLA (dos materias pueden tener un tema con el mismo nombre), y solo esos temas. Sin datos, la primera.
 * Con una sola materia, los temas de siempre.
 * EQC9.5 · Si un tema es flojo solo sumando las materias (ninguna llega sola), viajan esos, en la materia que más de ellos
 * tenga respondidos.
 */
export function materiaParaArmarle(
  materias: readonly number[],
  temas: readonly TemaDeAlumno[],
  nombreDe?: (materiaId: number) => string | undefined,
): { materiaId: number | null; temas: string[] } {
  // EQD1.3: los cursos con el mismo nombre son una materia, y se arma en el último al que se sumó.
  const clave = (id: number) => normalizarTema(nombreDe?.(id) ?? '') || String(id)
  const actual = (id: number) => [...materias].reverse().find((otra) => clave(otra) === clave(id)) ?? id
  if (new Set(materias.map(clave)).size <= 1) {
    const materiaId = materias.length ? actual(materias[0]) : null
    const suyos = materiaId === null ? temas : temas.flatMap((t) => (t.materia ? temasDeMateria([t], materiaId, nombreDe?.(materiaId)) : [t]))
    return { materiaId, temas: temasParaArmarle(suyos) }
  }
  let elegida = { materiaId: materias[0], temas: [] as string[] }
  for (const materiaId of materias) {
    const suyos = temasParaArmarle(temasDeMateria(temas, materiaId, nombreDe?.(materiaId)))
    if (suyos.length > elegida.temas.length) elegida = { materiaId, temas: suyos }
  }
  if (elegida.temas.length > 0) return { ...elegida, materiaId: actual(elegida.materiaId) }
  const juntos = temasParaArmarle(temas)
  for (const materiaId of materias) {
    const respondidos = new Set(temasDeMateria(temas, materiaId, nombreDe?.(materiaId)).filter((t) => t.calificadas > 0).map((t) => t.tema))
    const suyos = juntos.filter((t) => respondidos.has(t))
    if (suyos.length > elegida.temas.length) elegida = { materiaId, temas: suyos }
  }
  return { ...elegida, materiaId: actual(elegida.materiaId) }
}
