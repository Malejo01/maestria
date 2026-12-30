/**
 * Tanda AB · AB5 — «Esta semana»: quién practicó y qué le falta.
 *
 * El análisis Founder (docs/founder/offer.md) promete «cada lunes ves quién
 * practicó y qué tema le falta a cada uno». Esto arma la tarjeta del panel y
 * el texto para pegar en el WhatsApp del profe. Puro: los datos los trae
 * lib/esta-semana-server.ts.
 *
 * Las mismas reglas que lib/compartir-tarea.ts: texto plano, sin emojis, y NO
 * inventar. Sin respuestas corregidas no hay porcentaje; sin tema flojo
 * medido no se nombra ninguno; un alumno que no practicó dice eso y nada más.
 */

import { formatearNotaDeTareas } from '@/lib/dos-poblaciones'
import { esPertenenciaParticular, seMuestraComoParticular, trabajaSoloConCursos, type Modalidad } from '@/lib/modalidad'
import type { PerfilDeInicio } from '@/lib/perfil-de-inicio'
import { ESTA_SEMANA, REPORTE_DOS, TEMA_CON_MATERIA } from '@/lib/textos'
import { fechaCortaAR } from '@/lib/fecha-ar'

export const DIAS_DE_LA_SEMANA = 7

export interface AlumnoDeLaSemana {
  nombre: string
  /** AY1 · Identificador estable del alumno (la clave de la ficha): sirve para cruzar con sus exámenes sin depender del nombre. */
  alumnoClave?: string
  /** Intentos en los últimos 7 días (tareas y práctica en sus grupos): decide si «practicó». */
  intentos: number
  /**
   * AK3 · `ejercicios`, `correctas` y `calificadas` son sólo de la PRÁCTICA (sin
   * tarea): ejercicios respondidos y respuestas corregidas. Lo de las tareas va
   * aparte en `tareas`: nunca se suman en un mismo porcentaje.
   */
  ejercicios: number
  correctas: number
  calificadas: number
  /** AK3 · La nota de tareas de la semana (mejor intento de cada tarea, sin diagnósticos), sobre 10. Ausente o null: no hubo. */
  notaDeTareas?: number | null
  /** El tema más flojo de su ficha (de todo lo que practicó con el docente), o null si no hay. */
  temaMasFlojo: string | null
  /** EQD1.3: la materia de ese tema, solo si el alumno tiene más de una. */
  temaMasFlojoMateria?: string
  /** L62 (ux73-1) · Con qué materia se arma el repaso de ese tema (lib/alumnos-docente.ts); null: la elige la docente. */
  materiaParaArmar?: number | null
  /** AM7c · Lo agregó el docente pero todavía no entró con su link: «Camila todavía no entró», no «no practicó». */
  todaviaNoEntro?: boolean
  /** AQ2 · Tareas que tiene a la vista esta semana (abiertas, o vencidas en los últimos 7 días) y cuántas de ésas ya entregó. Ausente: no se sabe. */
  tareasAsignadas?: number
  tareasEntregadas?: number
  /** AR0 · La invitación pendiente (si todavía no entró): lleva a su link. */
  invitacionId?: number | null
  /** AR0 · Sólo está como particular (sin grupo): el texto dice «tus alumnos», no «tus grupos». */
  soloParticular?: boolean
}

export interface FilaDeLaSemana extends AlumnoDeLaSemana {
  /** Hizo práctica propia (sin tarea) esta semana: es lo que cuenta el titular. */
  practico: boolean
  /** Hizo algo (tarea o práctica) esta semana. */
  activo: boolean
  /** AK3 · Porcentaje de la práctica (0 a 100), o null sin respuestas corregidas. */
  porcentajePractica: number | null
  /** AK3 · Nota de tareas sobre 10, o null si no entregó o no hay respuestas corregidas. */
  notaDeTareas: number | null
}

export interface ResumenDeLaSemana {
  filas: FilaDeLaSemana[]
  total: number
  /** Los que hicieron práctica propia (sin tarea). */
  practicaron: number
  /** Los que hicieron algo (tarea o práctica). */
  conActividad: number
  frase: string
  /** Nadie hizo nada (y hay alumnos): según el caso, se ofrece el link de los que no entraron o un recordatorio. */
  nadie: boolean
}

/**
 * AY5 · Ninguna frase de examen repetida PARA EL MISMO ALUMNO en «Para hoy»: el mismo alumno con el mismo examen
 * en dos grupos de la misma materia dice lo mismo dos veces. Dos alumnos distintos con la misma frase se quedan
 * los dos (por eso la frase lleva su etiqueta: «Ana P.»); dos materias distintas, dos frases. Conserva el orden.
 */
export function sinFrasesRepetidas<E extends { alumnoClave: string; frase: string }>(examenes: readonly E[]): E[] {
  const vistas = new Set<string>()
  return examenes.filter((e) => {
    const k = `${e.alumnoClave}|${e.frase}`
    if (vistas.has(k)) return false
    vistas.add(k)
    return true
  })
}

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre.trim()

/** Lo que se lee del tema en una frase: lo de antes de los dos puntos, en minúscula y sin cortar a la mitad. */
const LARGO_EN_FRASE = 60
export function temaParaFrase(tema: string): string {
  const titulo = (tema.split(/[:.(]/)[0].trim() || tema.trim()).toLowerCase()
  if (titulo.length <= LARGO_EN_FRASE) return titulo
  const corte = titulo.slice(0, LARGO_EN_FRASE)
  return `${corte.slice(0, Math.max(corte.lastIndexOf(' '), 20)).replace(/[,;\s]+$/, '')}…`
}

/** BD12 · El tema como lo guardó la docente (con su mayúscula), recortado igual que `temaParaFrase`, para ir entre comillas. */
export function temaCitado(tema: string): string {
  const titulo = tema.split(/[:.(]/)[0].trim() || tema.trim()
  if (titulo.length <= LARGO_EN_FRASE) return titulo
  const corte = titulo.slice(0, LARGO_EN_FRASE)
  return `${corte.slice(0, Math.max(corte.lastIndexOf(' '), 20)).replace(/[,;\s]+$/, '')}…`
}

/** Cierra una oración sin dejar «….»: si ya termina en puntos suspensivos, no suma otro punto. */
const cerrar = (texto: string) => (texto.endsWith('…') ? texto : `${texto}.`)

function porcentajeDe(correctas: number, calificadas: number): number | null {
  return calificadas > 0 ? Math.round((100 * correctas) / calificadas) : null
}

/**
 * «3 de tus 4 alumnos practicaron esta semana.», con el singular y el «todos» bien dichos.
 * LS153 · Con 0 que practicaron importa cuántos ni siquiera entraron (`sinEntrar`, de `todaviaNoEntro`): si ninguno
 * entró, lo que falta es el link; si entraron y no practican, recordárselo; si hay de los dos, nombra a los que no entraron.
 */
export function cuantosPracticaron(practicaron: number, total: number, sinEntrar = 0): string {
  if (total === 0) return 'Todavía no tenés alumnos.'
  if (practicaron === 0) {
    if (sinEntrar >= total) return total === 1 ? REPORTE_DOS.todaviaNoEntro.uno : REPORTE_DOS.todaviaNoEntro.varios(total)
    if (sinEntrar > 0) return ESTA_SEMANA.nadiePractico.algunosSinEntrar(sinEntrar, total)
    return total === 1 ? ESTA_SEMANA.nadiePractico.entraron.uno : ESTA_SEMANA.nadiePractico.entraron.varios(total)
  }
  if (total === 1) return 'Tu alumno practicó esta semana.'
  if (practicaron === total) return `Tus ${total} alumnos practicaron esta semana.`
  return `${practicaron} de tus ${total} alumnos ${practicaron === 1 ? 'practicó' : 'practicaron'} esta semana.`
}

/**
 * A quién nombrar en la frase de arriba: alguien con un tema flojo medido.
 * Primero los que practicaron esta semana, el de menor porcentaje (es a quien
 * hay que mirar); si ninguno de ellos tiene tema flojo, el primero que tenga.
 */
function aQuienNombrar(filas: FilaDeLaSemana[]): FilaDeLaSemana | null {
  const conTema = filas.filter((f) => f.temaMasFlojo)
  if (conTema.length === 0) return null
  const practicaron = conTema
    .filter((f) => f.practico)
    .sort((a, b) => (a.porcentajePractica ?? 101) - (b.porcentajePractica ?? 101) || a.nombre.localeCompare(b.nombre, 'es'))
  return practicaron[0] ?? conTema[0]
}

/**
 * AT2 · Quién es de curso (entró a algún grupo con el código) y quién es
 * particular (lo sumó el docente, con su invitación). Sin el dato, particular:
 * es como se lo trató hasta ahora.
 */
export const esDeCurso = (f: Pick<AlumnoDeLaSemana, 'soloParticular'>) => f.soloParticular === false

export interface ClasesDeLaSemana {
  particulares: FilaDeLaSemana[]
  cursos: FilaDeLaSemana[]
  /** Hay de las dos clases: sólo entonces van las pestañas «Particulares» y «Cursos». */
  dosClases: boolean
}

export function repartirPorClase(filas: readonly FilaDeLaSemana[]): ClasesDeLaSemana {
  const cursos = filas.filter(esDeCurso)
  const particulares = filas.filter((f) => !esDeCurso(f))
  return { particulares, cursos, dosClases: cursos.length > 0 && particulares.length > 0 }
}

/**
 * AT6b · ¿Esta pertenencia (alumno en un grupo) es de un alumno particular? Es la MISMA regla que usa el cupo
 * (`tipoDeLugar`): con modalidad «particular», todos; con «curso» o sin dato, el que sumó el docente con su invitación.
 * Hace falta porque `usarInvitacion` borra la invitación cuando el alumno entra por su link («Soy X»): sin la
 * modalidad, ese alumno pasaba a verse de curso en «Esta semana» aunque el plan lo cuente como particular.
 * Sólo lectura: no cambia ningún lugar.
 */
export { esPertenenciaParticular }

/**
 * AT6b · `soloParticular` de una fila de alumno: quien no entró es particular; si no, todas sus pertenencias lo son.
 * EQD5.1: con la misma regla que Mis alumnos y el buscador (`seMuestraComoParticular`).
 */
export function esSoloParticular(fila: { pendiente?: unknown; pertenencias?: { particular: boolean }[] }, modalidad: Modalidad | null, inicio?: PerfilDeInicio | null): boolean {
  if (trabajaSoloConCursos(modalidad, inicio)) return false
  if (fila.pendiente) return true
  const pertenencias = fila.pertenencias ?? []
  return pertenencias.length > 0 && pertenencias.every((p) => seMuestraComoParticular(p, modalidad, inicio))
}

/**
 * AT6b · La pestaña con la que abre «Esta semana»: la que tiene más alumnos; con la misma cantidad, la de la
 * modalidad (curso → «Cursos», lo demás → «Particulares»).
 */
export function claseInicial(clases: Pick<ClasesDeLaSemana, 'particulares' | 'cursos'>, modalidad: 'particular' | 'curso' | null | undefined): 'particulares' | 'cursos' {
  if (clases.cursos.length > clases.particulares.length) return 'cursos'
  if (clases.particulares.length > clases.cursos.length) return 'particulares'
  return modalidad === 'curso' ? 'cursos' : 'particulares'
}

/** AT2 · La última tarea del grupo entero que el docente tiene a la vista esta semana, para recordarla. */
export interface TareaDelCurso {
  id: number
  titulo: string
  materia: string
  temas: string[]
  codigo: string
  /** ISO, o null si no tiene fecha límite. */
  hasta: string | null
}

/** AT2 · Una fila de «Cursos»: «3.º B · 12 entregaron · 18 no». */
export interface CursoDeLaSemana {
  grupoId: number
  nombre: string
  materia: string
  /** Null: el curso no tiene tareas a la vista esta semana. */
  tarea: TareaDelCurso | null
  entregaron: number
  /** Los que no entregaron, invitados que todavía no entraron incluidos. */
  noEntregaron: number
  /** Sus nombres, para «Recordarles» por WhatsApp. */
  faltan: string[]
}

/**
 * AT2 · Arma la fila de un curso con la última tarea del grupo entero: quién entregó (tiene un
 * intento de esa tarea) y quién no. Los invitados que no entraron cuentan como «no» (AT3):
 * hay que avisarles igual.
 */
export function armarCursoDeLaSemana(datos: {
  grupoId: number
  nombre: string
  materia: string
  tarea: TareaDelCurso | null
  miembros: { userId: string; nombre: string }[]
  entregaron: ReadonlySet<string>
  invitados: { nombre: string }[]
}): CursoDeLaSemana {
  const { grupoId, nombre, materia, tarea } = datos
  if (!tarea) return { grupoId, nombre, materia, tarea: null, entregaron: 0, noEntregaron: 0, faltan: [] }
  const porUsuario = new Map(datos.miembros.map((m) => [m.userId, m.nombre]))
  const entregaron = [...porUsuario.keys()].filter((id) => datos.entregaron.has(id)).length
  const faltan = [
    ...[...porUsuario].filter(([id]) => !datos.entregaron.has(id)).map(([, n]) => n),
    ...datos.invitados.map((i) => i.nombre),
  ]
  return { grupoId, nombre, materia, tarea, entregaron, noEntregaron: faltan.length, faltan }
}

/** CE1 · ¿Entregó alguna tarea esta semana? (alguna entregada, o una nota de tareas). */
export const entregoTarea = (f: Pick<AlumnoDeLaSemana, 'tareasEntregadas' | 'notaDeTareas'>) => (f.tareasEntregadas ?? 0) > 0 || (f.notaDeTareas !== null && f.notaDeTareas !== undefined)

/** CE1 · Entregó la tarea pero no practicó por su cuenta: es actividad, no «no hizo nada». El criterio único de «Esta semana» y «Hoy». */
export const entregoSinPracticar = (f: Pick<FilaDeLaSemana, 'practico' | 'tareasEntregadas' | 'notaDeTareas'>) => !f.practico && entregoTarea(f)

export function resumenDeLaSemana(alumnos: readonly AlumnoDeLaSemana[]): ResumenDeLaSemana {
  const filas = alumnos.map((a) => ({
    ...a,
    practico: a.ejercicios > 0,
    // AT2 · Una tarea entregada (de las que tiene a la vista esta semana) también es «hacer algo».
    activo: a.intentos > 0 || (a.tareasEntregadas ?? 0) > 0,
    porcentajePractica: a.ejercicios > 0 ? porcentajeDe(a.correctas, a.calificadas) : null,
    notaDeTareas: a.notaDeTareas ?? null,
  }))
  const total = filas.length
  const practicaron = filas.filter((f) => f.practico).length
  const conActividad = filas.filter((f) => f.activo).length
  const nadie = total > 0 && conActividad === 0
  // El titular cuenta sólo la práctica propia; si hubo tareas pero ninguna práctica, lo dice.
  // AT2 · Si hubo entregas, el titular las dice: «12 entregaron la tarea; nadie practicó por su cuenta.», no «Nadie practicó todavía».
  const entregaron = filas.filter(entregoTarea).length
  let frase =
    total > 0 && practicaron === 0 && conActividad > 0
      ? entregaron > 0
        ? ESTA_SEMANA.entregaronNadiePractico(entregaron)
        : ESTA_SEMANA.nadiePracticoPorSuCuenta
      : // AQ2 · Si nadie entró todavía, lo que falta es que entren; LS153: y si entraron, que practiquen. Cada caso, su frase.
        cuantosPracticaron(practicaron, total, filas.filter((f) => f.todaviaNoEntro).length)
  // EQB4.1 · La frase cuenta sólo la práctica propia: lo entregado va por tarea en «Para hoy» («23 de 24 entregaron …»), no como una cifra más acá.
  const nombrado = nadie ? null : aQuienNombrar(filas)
  if (nombrado?.temaMasFlojo) frase += ` ${cerrar(`A ${primerNombre(nombrado.nombre)} le cuesta «${TEMA_CON_MATERIA(temaCitado(nombrado.temaMasFlojo), nombrado.temaMasFlojoMateria)}»`)}`
  return { filas, total, practicaron, conActividad, frase, nadie }
}

/**
 * AK3 · Las dos líneas cortas de la fila: «Tareas: nota 1,7» y «Práctica: 20
 * ejercicios esta semana». Cada una sólo si hubo; nunca un número que las junte.
 */
/**
 * AQ2 · La línea de tareas: con lo asignado, «1 de 2 entregadas» (y la nota si hay);
 * sin ese dato, sólo la nota. Quien no entregó nada no tiene línea: queda «No practicó».
 */
function lineaDeTareas(f: FilaDeLaSemana): string | null {
  const nota = f.notaDeTareas !== null ? formatearNotaDeTareas(f.notaDeTareas) : null
  const asignadas = f.tareasAsignadas ?? 0
  const entregadas = f.tareasEntregadas ?? 0
  if (asignadas > 0 && entregadas > 0) return REPORTE_DOS.semana.tareasEntregadas(Math.min(entregadas, asignadas), asignadas, nota)
  return nota !== null ? REPORTE_DOS.semana.tareas(nota) : null
}

export function partesDelAlumno(f: FilaDeLaSemana): string[] {
  const partes: string[] = []
  const tareas = lineaDeTareas(f)
  if (tareas) partes.push(tareas)
  if (f.ejercicios > 0) partes.push(REPORTE_DOS.semana.practica(f.ejercicios))
  return partes
}

/**
 * «Juan practicó 12 ejercicios, 58 % de aciertos.» Con nota de tareas: «Juan:
 * Nota de tareas: 8 sobre 10. Practicó 12 ejercicios, 58 % de aciertos.» — o
 * «no practicó».
 */
export function renglonDelAlumno(f: FilaDeLaSemana): string {
  const nombre = primerNombre(f.nombre)
  if (!f.activo) return f.todaviaNoEntro ? REPORTE_DOS.todaviaNoEntro.renglon(nombre) : `${nombre}: no practicó.`
  const tareas = lineaDeTareas(f)
  const ejercicios = `${f.ejercicios} ${f.ejercicios === 1 ? 'ejercicio' : 'ejercicios'}`
  const practica = f.ejercicios > 0 ? `practicó ${ejercicios}${f.porcentajePractica === null ? '' : `, ${f.porcentajePractica} % de aciertos`}` : null
  const falta = f.temaMasFlojo ? ` ${cerrar(`Le falta: ${TEMA_CON_MATERIA(temaParaFrase(f.temaMasFlojo), f.temaMasFlojoMateria)}`)}` : ''
  let hecho: string
  if (tareas && practica) hecho = `${nombre}: ${tareas}. ${practica[0].toUpperCase()}${practica.slice(1)}.`
  else if (tareas) hecho = `${nombre}: ${tareas}.`
  else if (practica) hecho = `${nombre} ${practica}.`
  else hecho = `${nombre} practicó.`
  return `${hecho}${falta}`
}

const fecha = (d: Date) => fechaCortaAR(d) // LS350: días de Argentina, no los del servidor (UTC)

/** El texto plano para «Copiar resumen»: para pegar en el WhatsApp del profe o mandárselo a quien quiera. */
export function textoParaCopiar(resumen: ResumenDeLaSemana, ahora: Date, cursos: readonly CursoDeLaSemana[] = []): string {
  const desde = new Date(ahora.getTime() - DIAS_DE_LA_SEMANA * 24 * 60 * 60 * 1000)
  const renglones = [`Esta semana en MaestrIA (del ${fecha(desde)} al ${fecha(ahora)})`, resumen.frase]
  // AT2 · Los cursos van en una línea cada uno; sus alumnos, uno por uno, no se repiten.
  const deCursos = cursos.filter((c) => c.tarea)
  const filas = deCursos.length > 0 ? resumen.filas.filter((f) => !esDeCurso(f)) : resumen.filas
  if (deCursos.length > 0) renglones.push('', ...deCursos.map((c) => ESTA_SEMANA.cursos.renglon(c.nombre, c.entregaron, c.noEntregaron, c.tarea?.titulo ?? '')))
  if (filas.length > 0) renglones.push('', ...filas.map(renglonDelAlumno))
  return renglones.join('\n')
}
