/**
 * Tanda AY · AY1 — El resumen del lunes. Puro: arma, con los datos de «Esta
 * semana», las líneas que van en la tarjeta de «Para hoy» y en el mail de los
 * lunes. Quién practicó, quién todavía no entró, el tema más flojo por alumno
 * (particular), una línea por curso (curso, como «Esta semana» de AT2) y «rinde
 * en N días» si hay fecha. Los datos los trae lib/esta-semana-server.ts.
 */
import { cuantosPracticaron, esDeCurso, temaParaFrase, type CursoDeLaSemana, type ResumenDeLaSemana } from '@/lib/esta-semana'
import { lunesDe } from '@/lib/aviso-semanal'
import { diaArgentinoDe } from '@/lib/mail-practico'
import { RESUMEN_LUNES as T } from '@/lib/textos'

/** Cuántos nombres como máximo por lista: más que eso es una lista, no un resumen. */
export const MAXIMO_POR_LISTA = 6

type Env = Record<string, string | undefined>

/** Lo que el resumen necesita de `EstaSemana` (el servidor lo cumple de sobra). */
export interface DatosDelResumen {
  resumen: Pick<ResumenDeLaSemana, 'filas' | 'total'>
  cursos?: readonly CursoDeLaSemana[]
  /** Exámenes cercanos: `nombre` es el primer nombre del alumno. */
  examenes?: readonly { dias: number; nombre?: string }[]
}

export interface ResumenDelLunes {
  /** «3 de tus 4 alumnos practicaron esta semana.» Solo con alumnos particulares. */
  titular: string | null
  practicaron: string[]
  /** Los que el docente agregó y todavía no entraron con su link. */
  noEntraron: string[]
  /** Entraron alguna vez pero esta semana no hicieron nada. */
  sinPracticar: string[]
  /** Una línea por curso con tarea a la vista. */
  cursos: string[]
  practicaronCuantos: number
  total: number
}

/** ¿Hoy, en Argentina, es lunes? */
export function esLunesEnArgentina(ahora: Date): boolean {
  return lunesDe(ahora) === diaArgentinoDe(ahora)
}

/** La válvula del mail: `MAESTRIA_MAILS_ACTIVOS` y `MAESTRIA_MAIL_RESUMEN_LUNES`, las dos en `1`. Apagadas por defecto. */
export function resumenLunesPorMailPrendido(env: Env = process.env): boolean {
  return env.MAESTRIA_MAILS_ACTIVOS === '1' && env.MAESTRIA_MAIL_RESUMEN_LUNES === '1'
}

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre.trim()

function recortar(lineas: string[]): string[] {
  if (lineas.length <= MAXIMO_POR_LISTA) return lineas
  return [...lineas.slice(0, MAXIMO_POR_LISTA), T.yMas(lineas.length - MAXIMO_POR_LISTA)]
}

/**
 * El resumen, o null si no hay nada que decir (sin alumnos y sin cursos con tarea):
 * ni la tarjeta ni el mail del lunes salen vacíos.
 */
export function armarResumenDelLunes(datos: DatosDelResumen): ResumenDelLunes | null {
  const cursos = (datos.cursos ?? []).filter((c) => c.tarea)
  // Con cursos a la vista, sus alumnos van en la línea del curso y no uno por uno.
  const filas = cursos.length > 0 ? datos.resumen.filas.filter((f) => !esDeCurso(f)) : datos.resumen.filas
  if (filas.length === 0 && cursos.length === 0) return null

  const diasDe = new Map<string, number>()
  for (const e of datos.examenes ?? []) {
    if (e.nombre && (!diasDe.has(e.nombre) || e.dias < (diasDe.get(e.nombre) as number))) diasDe.set(e.nombre, e.dias)
  }

  const activos = filas.filter((f) => f.activo && !f.todaviaNoEntro)
  const practicaron = activos.map((f) => {
    const nombre = primerNombre(f.nombre)
    const dias = diasDe.get(nombre)
    return T.alumno(nombre, f.temaMasFlojo ? temaParaFrase(f.temaMasFlojo) : null, dias === undefined ? null : T.rinde(dias))
  })
  const noEntraron = filas.filter((f) => f.todaviaNoEntro).map((f) => primerNombre(f.nombre))
  const sinPracticar = filas.filter((f) => !f.activo && !f.todaviaNoEntro).map((f) => primerNombre(f.nombre))

  return {
    titular: filas.length > 0 ? cuantosPracticaron(activos.length, filas.length) : null,
    practicaron: recortar(practicaron),
    noEntraron: recortar(noEntraron),
    sinPracticar: recortar(sinPracticar),
    cursos: cursos.map((c) => T.curso(c.nombre, c.entregaron, c.noEntregaron)),
    practicaronCuantos: activos.length,
    total: filas.length,
  }
}

/** Los párrafos del mail (y de la tarjeta): el titular y cada lista con su encabezado. */
export function parrafosDelResumen(r: ResumenDelLunes): string[] {
  return [
    ...(r.titular ? [r.titular] : []),
    ...(r.practicaron.length > 0 ? [T.encabezados.practicaron, ...r.practicaron] : []),
    ...(r.sinPracticar.length > 0 ? [T.encabezados.sinPracticar(r.sinPracticar.join(', '))] : []),
    ...(r.noEntraron.length > 0 ? [T.encabezados.noEntraron(r.noEntraron.join(', '))] : []),
    ...(r.cursos.length > 0 ? [T.encabezados.cursos, ...r.cursos] : []),
  ]
}

export function asuntoDelResumen(r: ResumenDelLunes): string {
  return r.total > 0 ? T.asunto(r.practicaronCuantos, r.total) : T.asuntoCursos
}
