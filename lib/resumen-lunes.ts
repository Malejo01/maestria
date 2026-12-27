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
import { etiquetarNombres } from '@/lib/nombres-cortos'
import { RESUMEN_LUNES as T, TEMA_CON_MATERIA } from '@/lib/textos'

/** Cuántos nombres como máximo por lista: más que eso es una lista, no un resumen. */
export const MAXIMO_POR_LISTA = 6

type Env = Record<string, string | undefined>

/** Lo que el resumen necesita de `EstaSemana` (el servidor lo cumple de sobra). */
export interface DatosDelResumen {
  resumen: { total: number; filas: ResumenDeLaSemana['filas'] }
  cursos?: readonly CursoDeLaSemana[]
  /** Todos los exámenes de los próximos 14 días, por clave estable del alumno (no el recortado de «Para hoy»). */
  examenesDeLaSemana?: readonly { alumnoClave: string; dias: number }[]
}

/** Una lista de nombres cortada en `MAXIMO_POR_LISTA`: lo que sobra se cuenta en `mas`. */
export interface ListaCorta {
  items: string[]
  mas: number
}

export interface ResumenDelLunes {
  /** «3 de tus 4 alumnos practicaron esta semana.» Solo con alumnos particulares. */
  titular: string | null
  /** Una línea por alumno que practicó, con su tema más flojo y su examen. */
  practicaron: ListaCorta
  /** Entraron alguna vez pero esta semana no hicieron nada. */
  sinPracticar: ListaCorta
  /** Los que el docente agregó y todavía no entraron con su link. */
  noEntraron: ListaCorta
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

const cortar = (items: string[]): ListaCorta => ({ items: items.slice(0, MAXIMO_POR_LISTA), mas: Math.max(0, items.length - MAXIMO_POR_LISTA) })

/**
 * El resumen, o null si no hay nada que decir (sin alumnos y sin cursos con tarea):
 * ni la tarjeta ni el mail del lunes salen vacíos.
 */
export function armarResumenDelLunes(datos: DatosDelResumen): ResumenDelLunes | null {
  const cursos = (datos.cursos ?? []).filter((c) => c.tarea)
  // Con cursos a la vista, sus alumnos van en la línea del curso y no uno por uno.
  const filas = cursos.length > 0 ? datos.resumen.filas.filter((f) => !esDeCurso(f)) : datos.resumen.filas
  if (filas.length === 0 && cursos.length === 0) return null

  // El examen más cercano de cada alumno, por su clave (dos alumnos con el mismo nombre no se mezclan).
  const diasDe = new Map<string, number>()
  for (const e of datos.examenesDeLaSemana ?? []) {
    if (!Number.isFinite(e.dias)) continue
    const antes = diasDe.get(e.alumnoClave)
    if (antes === undefined || e.dias < antes) diasDe.set(e.alumnoClave, e.dias)
  }

  const activos = filas.filter((f) => f.activo && !f.todaviaNoEntro)
  // Cada persona una vez (la misma en dos grupos no se repite) y, si dos comparten nombre de pila, con la inicial del apellido.
  // Sin clave estable no se asume que dos son la misma persona: cada fila sin clave es una persona distinta.
  const deNombre = (f: (typeof filas)[number], i: number) => ({ nombre: f.nombre, clave: f.alumnoClave ?? `fila-${i}` })
  const nombresDe = (lista: typeof filas) => etiquetarNombres(lista.map((f, i) => ({ ...deNombre(f, i), fila: f })), { juntar: true }).map((x) => x.etiqueta)
  // La misma persona en dos grupos aparece una vez en «Practicaron».
  const activosUnicos = activos.filter((f, i) => !f.alumnoClave || activos.findIndex((g) => g.alumnoClave === f.alumnoClave) === i)
  const practicaron = etiquetarNombres(activosUnicos.map((f, i) => ({ ...deNombre(f, i), fila: f })), { juntar: false }).map(({ etiqueta, items: [{ fila: f }] }) => {
    const dias = f.alumnoClave ? diasDe.get(f.alumnoClave) : undefined
    return T.alumno(etiqueta, f.temaMasFlojo ? TEMA_CON_MATERIA(temaParaFrase(f.temaMasFlojo), f.temaMasFlojoMateria) : null, dias === undefined ? null : T.rinde(dias))
  })

  return {
    titular: filas.length > 0 ? (activos.length === 0 ? T.nadiePractico : cuantosPracticaron(activos.length, filas.length)) : null,
    practicaron: cortar(practicaron),
    sinPracticar: cortar(nombresDe(filas.filter((f) => !f.activo && !f.todaviaNoEntro))),
    noEntraron: cortar(nombresDe(filas.filter((f) => f.todaviaNoEntro))),
    cursos: cursos.map((c) => T.curso(c.nombre, c.entregaron, c.noEntregaron)),
    practicaronCuantos: activos.length,
    total: filas.length,
  }
}

const nombres = (l: ListaCorta) => `${l.items.join(', ')}${l.mas > 0 ? ` y ${l.mas} más` : ''}`

/** Los párrafos del mail (y de la tarjeta): el titular y cada lista con su encabezado. */
export function parrafosDelResumen(r: ResumenDelLunes): string[] {
  return [
    ...(r.titular ? [r.titular] : []),
    ...(r.practicaron.items.length > 0 ? [T.encabezados.practicaron, ...r.practicaron.items, ...(r.practicaron.mas > 0 ? [T.yMas(r.practicaron.mas)] : [])] : []),
    ...(r.sinPracticar.items.length > 0 ? [T.encabezados.sinPracticar(nombres(r.sinPracticar))] : []),
    ...(r.noEntraron.items.length > 0 ? [T.encabezados.noEntraron(nombres(r.noEntraron))] : []),
    // Cada línea de curso empieza con su nombre: no hace falta un encabezado.
    ...r.cursos,
  ]
}

export function asuntoDelResumen(r: ResumenDelLunes): string {
  return r.total > 0 ? T.asunto(r.practicaronCuantos, r.total) : T.asuntoCursos
}

/** El preheader acorde: con solo cursos no habla de «quién practicó». */
export function preheaderDelResumen(r: ResumenDelLunes): string {
  return r.total > 0 ? T.mail.preheader : T.mail.preheaderCursos
}
