/**
 * AG3 · El inicio del docente como centro. Puro: de lo que ya leen el panel y
 * «Esta semana», qué es urgente y en qué orden. Los textos salen de
 * lib/textos.ts (INICIO_DOCENTE); acá sólo se decide qué entra y cómo se ordena.
 */
import { INICIO_DOCENTE as T } from '@/lib/textos'
import { urlDeVerQuien } from '@/lib/revision-del-alumno'
import { ALUMNOS_PARA_ARRANCAR } from '@/lib/arranque-docente'

export type TipoDeUrgente = 'examen' | 'sinAprobar' | 'sinPracticar' | 'entregaron' | 'avisos' | 'rindiendo' | 'corregir' | 'revisarCortas'

export interface EntradaDelInicio {
  /** Exámenes de los próximos 14 días (de «Esta semana»), el más cercano primero. */
  examenes: { clave: string; frase: string; dias: number; nombre?: string }[]
  /** Tareas guardadas que quedaron en «Revisá y aprobá». */
  tareasSinAprobar: number
  /** La primera de ellas: «Revisar» lleva directo a su revisión. */
  primeraSinAprobar?: number | null
  alumnosTotal: number
  /** Nombres de los alumnos que no practicaron en los últimos 7 días. */
  sinPracticar: string[]
  /** AU6c · Los de `sinPracticar` que sí entregaron la tarea esta semana: si son todos, la frase lo aclara. */
  sinPracticarQueEntregaron?: string[]
  /** BF5 · Quiénes entregaron una tarea esta semana, por nombre. */
  entregaron?: string[]
  /** CE5 · «Ver quién» abre el grupo en Tareas, con la tarea abierta si fue una sola (`tareaId` null: tareas distintas, ninguna abierta). Sin dato, lleva a «Esta semana» como antes. */
  ultimaEntrega?: { grupoId: number; tareaId: number | null } | null
  /** EQB4.1 · De cada tarea de la semana, cuántos de cuántos entregaron. Ausente o vacío: frase por nombres, como antes. */
  entregasPorTarea?: { id: number; titulo: string; entregaron: number; de: number }[]
  /** LS5 · Alumnos rindiendo ahora (al cargar) y la vista en vivo a la que lleva. */
  rindiendoAhora?: { alumnos: number; href: string } | null
  avisosSinLeer: number
  /** BM2a · Respuestas largas esperando corrección: el alumno no ve su nota hasta que el docente confirma. */
  paraCorregir?: number
  /** BO3 · Respuestas cortas que la IA dio por malas (o no pudo corregir) y esperan la revisión de la docente. */
  cortasParaRevisar?: number
  /** Lo que el arranque guiado muestra ahora (lib/arranque-docente.ts), o null si no corresponde. */
  arranque: 'lista' | 'listo' | null
}

export interface Urgente {
  clave: string
  tipo: TipoDeUrgente
  texto: string
  boton: string
  /** El nombre accesible del botón: dice a qué lleva, no sólo «Revisar». */
  etiqueta: string
  /** A dónde lleva; null = abre la campanita. */
  href: string | null
}

export interface Inicio {
  urgentes: Urgente[]
}

/** Más que esto es una lista, no un vistazo. */
export const MAXIMO_DE_EXAMENES_EN_EL_INICIO = 2

/** AT6b · Desde acá deja de nombrar: «90 alumnos no practicaron por su cuenta esta semana». */
export const MUCHOS_PARA_NOMBRAR = 8

export function fraseDeLosQueNoPracticaron(nombres: string[], entregaron: string[] = []): string {
  // BF5 · Entregar una tarea es actividad: con mezcla, «no practicó» nombra sólo a quien no hizo nada (los que entregaron van en su propia línea).
  return fraseConNombres(T.sinPracticar, nombres.filter((n) => !entregaron.includes(n)))
}

export function fraseDeLosQueEntregaron(nombres: string[]): string {
  const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || n.trim()
  if (nombres.length >= MUCHOS_PARA_NOMBRAR) return T.entregaron.muchos(nombres.length)
  const [a, b, ...resto] = nombres.map(primerNombre)
  if (nombres.length === 1) return T.entregaron.uno(a)
  if (nombres.length === 2) return T.entregaron.dos(a, b)
  return T.entregaron.varios(a, b, resto.length)
}

/** EQB4.1 · «23 de 24 entregaron «Tarea 1» · 10 de 24, «Tarea 2»»: hasta tres tareas, el resto contado. */
export const MAXIMO_DE_TAREAS_EN_LA_FRASE = 3
export function fraseDeEntregasPorTarea(tareas: readonly { titulo: string; entregaron: number; de: number }[]): string {
  const E = T.entregaron
  const nombradas = tareas.slice(0, MAXIMO_DE_TAREAS_EN_LA_FRASE)
  const partes = nombradas.map((t, i) => (i === 0 ? E.primeraTarea(t.entregaron, t.de, t.titulo) : E.otraTarea(t.entregaron, t.de, t.titulo)))
  const resto = tareas.length - nombradas.length
  if (resto > 0) partes.push(`y ${E.masTareas(resto)}`)
  return partes.join(' · ')
}

function fraseConNombres(F: { uno: (a: string) => string; dos: (a: string, b: string) => string; varios: (a: string, b: string, mas: number) => string; muchos: (n: number) => string }, nombres: string[]): string {
  if (nombres.length >= MUCHOS_PARA_NOMBRAR) return F.muchos(nombres.length)
  const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || n.trim()
  const [a, b, ...resto] = nombres.map(primerNombre)
  if (nombres.length === 1) return F.uno(a)
  if (nombres.length === 2) return F.dos(a, b)
  return F.varios(a, b, resto.length)
}

export function armarInicio(e: EntradaDelInicio): Inicio {
  // Mientras el arranque guía (lista), él ya pide la tarea y que practiquen: no se repite.
  const conArranque = e.arranque === 'lista'
  const urgentes: Urgente[] = []

  // BM2a · Lo que bloquea la nota de un alumno va arriba de todo.
  if ((e.paraCorregir ?? 0) > 0) {
    const n = e.paraCorregir ?? 0
    urgentes.push({ clave: 'corregir', tipo: 'corregir', texto: T.corregir.texto(n), boton: T.corregir.boton, etiqueta: T.corregir.etiqueta(n), href: '/teacher/correcciones' })
  }

  // BO3 · Lo que la IA dio por malo y la docente todavía no miró: también cambia la nota de un alumno.
  if ((e.cortasParaRevisar ?? 0) > 0) {
    const n = e.cortasParaRevisar ?? 0
    urgentes.push({ clave: 'revisar-cortas', tipo: 'revisarCortas', texto: T.revisarCortas.texto(n), boton: T.revisarCortas.boton, etiqueta: T.revisarCortas.etiqueta(n), href: '/teacher/correcciones#cortas' })
  }

  // LS5 · Quien rinde ahora va primero, también con el arranque a la vista.
  if (e.rindiendoAhora && e.rindiendoAhora.alumnos > 0) {
    urgentes.push({ clave: 'rindiendo', tipo: 'rindiendo', texto: T.rindiendo.texto(e.rindiendoAhora.alumnos), boton: T.rindiendo.boton, etiqueta: T.rindiendo.etiqueta(e.rindiendoAhora.alumnos), href: e.rindiendoAhora.href })
  }

  for (const examen of [...e.examenes].sort((a, b) => a.dias - b.dias).slice(0, MAXIMO_DE_EXAMENES_EN_EL_INICIO)) {
    urgentes.push({ clave: `examen-${examen.clave}`, tipo: 'examen', texto: examen.frase, boton: T.examen.boton, etiqueta: examen.nombre ? T.examen.etiqueta(examen.nombre) : T.examen.boton, href: '/teacher?seccion=tareas&armar=1' })
  }
  if (!conArranque && e.tareasSinAprobar > 0) {
    urgentes.push({ clave: 'sin-aprobar', tipo: 'sinAprobar', texto: T.sinAprobar.texto(e.tareasSinAprobar), boton: T.sinAprobar.boton, etiqueta: T.sinAprobar.etiqueta(e.tareasSinAprobar), href: e.primeraSinAprobar ? `/teacher?seccion=tareas&revisar=${e.primeraSinAprobar}` : '/teacher?seccion=tareas' })
  }
  const sinActividad = (e.sinPracticar ?? []).filter((n) => !(e.sinPracticarQueEntregaron ?? []).includes(n))
  const entregaron = e.entregaron ?? []
  if (!conArranque && e.alumnosTotal > 0 && entregaron.length > 0) {
    urgentes.push({ clave: 'entregaron', tipo: 'entregaron', texto: e.entregasPorTarea && e.entregasPorTarea.length > 0 ? fraseDeEntregasPorTarea(e.entregasPorTarea) : fraseDeLosQueEntregaron(entregaron), boton: T.entregaron.boton, etiqueta: T.entregaron.etiqueta, href: e.ultimaEntrega ? urlDeVerQuien(e.ultimaEntrega.grupoId, e.ultimaEntrega.tareaId) : '#esta-semana-titulo' })
  }
  if (!conArranque && e.alumnosTotal > 0 && e.sinPracticar.length > 0 && (sinActividad.length > 0 || entregaron.length === 0)) {
    urgentes.push({ clave: 'sin-practicar', tipo: 'sinPracticar', texto: fraseDeLosQueNoPracticaron(e.sinPracticar, e.sinPracticarQueEntregaron), boton: T.sinPracticar.boton, etiqueta: T.sinPracticar.etiqueta, href: '#esta-semana-titulo' })
  }
  if (e.avisosSinLeer > 0) {
    urgentes.push({ clave: 'avisos', tipo: 'avisos', texto: T.avisos.texto(e.avisosSinLeer), boton: T.avisos.boton, etiqueta: T.avisos.etiqueta(e.avisosSinLeer), href: null })
  }
  return { urgentes }
}

/**
 * EQB8.5 · El arranque guiado lo decide el navegador (lee lo que la docente cerró en este equipo), así que el servidor no lo sabe.
 * Pero si ya dos alumnos entregaron, el arranque no puede estar en «lista» (termina cuando practican dos): «Para hoy» se puede
 * dibujar ya, con `null`. Con menos, devuelve `undefined`: hay que esperar al arranque para no mostrar una fila que después desaparece.
 */
export function arranqueSabidoPorLaSemana(alumnosQueEntregaron: number): null | undefined {
  return alumnosQueEntregaron >= ALUMNOS_PARA_ARRANCAR ? null : undefined
}
