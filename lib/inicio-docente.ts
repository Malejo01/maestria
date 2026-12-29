/**
 * AG3 · El inicio del docente como centro. Puro: de lo que ya leen el panel y
 * «Esta semana», qué es urgente y en qué orden. Los textos salen de
 * lib/textos.ts (INICIO_DOCENTE); acá sólo se decide qué entra y cómo se ordena.
 */
import { INICIO_DOCENTE as T, vocabularioDe } from '@/lib/textos'
import type { Modalidad } from '@/lib/modalidad'
import { urlDeRevisionDelAlumno, urlDeVerQuien } from '@/lib/revision-del-alumno'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { notaConEscala } from '@/lib/nota'
import type { TareaConNotaBaja } from '@/lib/notas-bajas'
import { rutaDePestana } from '@/lib/grupo-del-docente'
import { diaDeSemanaLargoDeDiaAR, diaEnAR } from '@/lib/fecha-ar'
import type { TareaVencida } from '@/lib/tareas-por-alumno'
import { ALUMNOS_PARA_ARRANCAR } from '@/lib/arranque-docente'
import { urlDeArmarConClaves } from '@/lib/banco-a-tarea'

export type TipoDeUrgente = 'examen' | 'sinAprobar' | 'sinPracticar' | 'entregaron' | 'avisos' | 'rindiendo' | 'corregir' | 'revisarCortas' | 'notaBaja' | 'vencida' | 'cerro'

/** C502 · Desde cuándo una tarea cerrada deja de anunciarse. */
export const DIAS_DE_UNA_CERRADA = 7

/** C502 · Una tarea que cerró, con lo que dio «Las que más erraron»: cuántas erró la mitad o más y con qué armar el repaso. */
export interface TareaQueCerro {
  id: number
  grupoId: number
  titulo: string
  /** El nombre del grupo y la modalidad de la docente: solo se dicen si dos filas comparten título. */
  grupo: string
  modalidad: Modalidad | null
  venceEl: string
  porLaMitad: number
  repaso: { materiaId: number; claves: string[]; temas: string[] }
}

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
  entregasPorTarea?: { id: number; titulo: string; entregaron: number; de: number; cerrada?: boolean; grupoId?: number }[]
  /** C502 · Las que cerraron con preguntas erradas, a lo sumo una por grupo. Ausente: ninguna. */
  cerradas?: TareaQueCerro[]
  /** C494 · Las tareas cuyas entregas ya cuenta «El resumen del lunes», si está a la vista: acá no se repiten. */
  tareasDelResumen?: number[]
  /** LS5 · Alumnos rindiendo ahora (al cargar) y la vista en vivo a la que lleva. */
  rindiendoAhora?: { alumnos: number; href: string } | null
  /** EQC8.2 · Las que vencieron en los últimos 7 días sin todas las entregas. */
  vencidas?: TareaVencida[]
  /** EQC8.2 · Desde cuándo se cuenta «ayer» o «el lunes» (y los 7 días de C502); por defecto, ya. */
  ahora?: Date
  avisosSinLeer: number
  /** BM2a · Respuestas largas esperando corrección: el alumno no ve su nota hasta que el docente confirma. */
  paraCorregir?: number
  /** BO3 · Respuestas cortas que la IA dio por malas (o no pudo corregir) y esperan la revisión de la docente. */
  cortasParaRevisar?: number
  /** L14-d · Tareas con notas bajas de los últimos 7 días (ya recortadas a 3). */
  notasBajas?: TareaConNotaBaja[]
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

type EntregasDeUna = { id: number; titulo: string; entregaron: number; de: number; cerrada?: boolean; grupoId?: number; venceEl?: string }

/**
 * EQB9.5 · De varias tareas, la que pide acción: primero las abiertas (`cerrada` calculado por el servidor, nunca acá); entre ellas,
 * la que tiene más faltantes (`de - entregaron`) y, con igual cantidad, la más nueva (id mayor).
 * EQE5.6 · Si todas cerraron, entre las que tienen faltantes, la que cerró más recientemente (sin el dato, rige lo de las abiertas).
 */
export function tareaConMasFaltantes<T extends { id: number; entregaron: number; de: number; cerrada?: boolean; grupoId?: number; venceEl?: string }>(tareas: readonly T[]): T | null {
  const faltan = (t: T) => (Number.isFinite(t.de - t.entregaron) ? t.de - t.entregaron : 0)
  const abiertas = tareas.filter((t) => !t.cerrada)
  const conFaltantes = tareas.filter((t) => faltan(t) > 0)
  const candidatas = abiertas.length > 0 ? abiertas : conFaltantes.length > 0 ? conFaltantes : tareas
  const cerro = (t: T) => (abiertas.length > 0 ? 0 : Date.parse(t.venceEl ?? '') || 0)
  const gana = (a: T, b: T) => (cerro(a) - cerro(b) || faltan(a) - faltan(b) || a.id - b.id) > 0
  let mejor: T | null = null
  for (const t of candidatas) if (!mejor || gana(t, mejor)) mejor = t
  return mejor
}

const CONECTORES = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'a', 'en', 'para'])
/** EQB9.5c · ¿Puede empezar un nombre? Con letras, sin ser conector o artículo, ni signo («·», «-», «:») ni número suelto. */
function empiezaConPalabraConContenido(texto: string): boolean {
  const primera = texto.trim().split(/\s+/)[0] ?? ''
  return /\p{L}/u.test(primera) && !CONECTORES.has(primera.toLowerCase())
}

/**
 * EQB9.5 · Quita el prefijo común (por palabras) de los títulos: «EQB Tarea de Lengua 1 · Gramática» y «EQB Tarea de Lengua 2 · El cuento»
 * quedan «Lengua 1 · Gramática» y «Lengua 2 · El cuento». Prueba quitar todo el prefijo menos su última palabra, y si lo que queda no
 * arranca con una palabra con contenido, una palabra menos. Ante la duda (queda vacío, igual a otro, o ningún corte sirve), los títulos enteros.
 */
export function recortarPrefijoComun(titulos: readonly string[]): string[] {
  if (titulos.length < 2) return [...titulos]
  const palabras = titulos.map((t) => t.trim().split(/\s+/))
  const largo = Math.min(...palabras.map((p) => p.length))
  let n = 0
  while (n < largo && palabras.every((p) => p[n] === palabras[0][n])) n++
  if (n >= largo) return [...titulos] // un título es prefijo (o igual) de otro: no hay nada propio que dejar
  for (let quitar = n - 1; quitar >= 1; quitar--) {
    const restos = palabras.map((p) => p.slice(quitar).join(' '))
    if (restos.every((r) => r !== '' && empiezaConPalabraConContenido(r)) && new Set(restos).size === restos.length) return restos
  }
  return [...titulos]
}

/** EQB9.5 · «1 de 1 entregó «Lengua 2 · El cuento» y 1 tarea más»: una sola tarea nombrada (la que más falta) y el resto contado. */
export function fraseDeEntregasPorTarea(tareas: readonly EntregasDeUna[]): string {
  const E = T.entregaron
  const elegida = tareaConMasFaltantes(tareas)
  if (!elegida) return ''
  // EQB9.5c · El prefijo se busca entre las tareas de su mismo grupo (si se sabe cuál es), no entre las de otros grupos.
  const delGrupo = elegida.grupoId === undefined ? tareas : tareas.filter((t) => t.grupoId === elegida.grupoId)
  const titulo = recortarPrefijoComun(delGrupo.map((t) => t.titulo))[delGrupo.indexOf(elegida)]
  const frase = E.primeraTarea(elegida.entregaron, elegida.de, titulo)
  return tareas.length > 1 ? E.yMasTareas(frase, tareas.length - 1) : frase
}

function fraseConNombres(F: { uno: (a: string) => string; dos: (a: string, b: string) => string; varios: (a: string, b: string, mas: number) => string; muchos: (n: number) => string }, nombres: string[]): string {
  if (nombres.length >= MUCHOS_PARA_NOMBRAR) return F.muchos(nombres.length)
  const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || n.trim()
  const [a, b, ...resto] = nombres.map(primerNombre)
  if (nombres.length === 1) return F.uno(a)
  if (nombres.length === 2) return F.dos(a, b)
  return F.varios(a, b, resto.length)
}

/**
 * CE5 / EQB9.5c · «Ver quién entregó» abre el grupo y la tarea que nombra la frase (la misma elegida). Sin tarea elegida
 * (servidor viejo, sin grupo en el dato), el destino de antes: el de la última entrega, o «Esta semana».
 */
function hrefDeVerQuien(e: EntradaDelInicio): string {
  const elegida = e.entregasPorTarea ? tareaConMasFaltantes(e.entregasPorTarea) : null
  if (elegida && elegida.grupoId !== undefined && Number.isFinite(elegida.id)) return urlDeVerQuien(elegida.grupoId, elegida.id)
  if (!e.ultimaEntrega) return '#esta-semana-titulo'
  return urlDeVerQuien(e.ultimaEntrega.grupoId, e.ultimaEntrega.tareaId)
}

/** EQC8.2 · «hoy», «ayer», «el lunes»: en días del calendario de Argentina. */
function diaEnQueVencio(venceEl: string, ahora: Date): string {
  const vencio = diaEnAR(new Date(venceEl))
  const dias = Math.round((diaEnAR(ahora) - vencio) / 86_400_000)
  if (dias <= 0) return T.vencida.hoy
  if (dias === 1) return T.vencida.ayer
  const nombre = diaDeSemanaLargoDeDiaAR(new Date(vencio).toISOString().slice(0, 10))
  return dias < 7 ? T.vencida.el(nombre) : T.vencida.elPasado(nombre)
}

/** C502 · Una por grupo (la que cerró último), de los últimos 7 días, con erradas y que no esté ya dicha (resumen del lunes o, C503, la fila de vencida). */
function cerradasParaDecir(cerradas: readonly TareaQueCerro[], yaDichas: ReadonlySet<number>, ahora: Date): TareaQueCerro[] {
  const desde = ahora.getTime() - DIAS_DE_UNA_CERRADA * 86_400_000
  const porGrupo = new Map<number, TareaQueCerro>()
  for (const t of [...cerradas].sort((a, b) => Date.parse(b.venceEl) - Date.parse(a.venceEl) || b.id - a.id)) {
    const vencio = Date.parse(t.venceEl)
    if (porGrupo.has(t.grupoId) || yaDichas.has(t.id) || t.porLaMitad < 1 || vencio < desde || vencio > ahora.getTime()) continue
    porGrupo.set(t.grupoId, t)
  }
  return [...porGrupo.values()]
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

  // L14-d · Una nota baja es algo que atender: un alumno lleva a lo que erró; con varios, a la planilla de la tarea (las notas).
  for (const t of e.notasBajas ?? []) {
    const uno = t.alumnos.length === 1 ? t.alumnos[0] : null
    urgentes.push({
      clave: `nota-baja-${t.asignacionId}`,
      tipo: 'notaBaja',
      texto: uno ? T.notaBaja.uno(uno.nombre, notaConEscala(uno.nota), t.tarea) : T.notaBaja.varios(t.alumnos.length, NOTA_DE_APROBACION, t.tarea),
      boton: uno ? T.notaBaja.botonUno : T.notaBaja.botonVarios,
      etiqueta: uno ? T.notaBaja.etiquetaUno(uno.nombre, t.tarea) : T.notaBaja.etiquetaVarios(t.tarea),
      href: uno ? urlDeRevisionDelAlumno(uno.id, t.asignacionId) : urlDeVerQuien(t.grupoId, t.asignacionId),
    })
  }

  for (const examen of [...e.examenes].sort((a, b) => a.dias - b.dias).slice(0, MAXIMO_DE_EXAMENES_EN_EL_INICIO)) {
    urgentes.push({ clave: `examen-${examen.clave}`, tipo: 'examen', texto: examen.frase, boton: T.examen.boton, etiqueta: examen.nombre ? T.examen.etiqueta(examen.nombre) : T.examen.boton, href: '/teacher?seccion=tareas&armar=1' })
  }
  if (!conArranque && e.tareasSinAprobar > 0) {
    urgentes.push({ clave: 'sin-aprobar', tipo: 'sinAprobar', texto: T.sinAprobar.texto(e.tareasSinAprobar), boton: T.sinAprobar.boton, etiqueta: T.sinAprobar.etiqueta(e.tareasSinAprobar), href: e.primeraSinAprobar ? `/teacher?seccion=tareas&revisar=${e.primeraSinAprobar}` : '/teacher?seccion=tareas' })
  }
  // EQC8.2 · Se nombra una y el resto se cuenta. EQE5.6: la que venció último (a igual momento, la que más falta).
  const vencidas = e.vencidas ?? []
  const [vencida] = [...vencidas].sort((a, b) => Date.parse(b.venceEl) - Date.parse(a.venceEl) || b.faltan - a.faltan || b.id - a.id)
  if (vencida) {
    const frase = T.vencida.texto(vencida.faltan, vencida.titulo, diaEnQueVencio(vencida.venceEl, e.ahora ?? new Date()))
    urgentes.push({
      clave: 'vencida',
      tipo: 'vencida',
      texto: vencidas.length > 1 ? `${frase} ${T.vencida.yMas(vencidas.length - 1)}` : frase,
      boton: T.vencida.boton,
      etiqueta: T.vencida.etiqueta(vencida.titulo),
      href: rutaDePestana(vencida.grupoId, 'tareas', new URLSearchParams({ faltan: String(vencida.id) })),
    })
  }
  const sinActividad = (e.sinPracticar ?? []).filter((n) => !(e.sinPracticarQueEntregaron ?? []).includes(n))
  const entregaron = e.entregaron ?? []
  // EQC8.2 · La tarea de la fila de arriba no se vuelve a nombrar en «entregaron»: se habla de las otras, y si no hay, no hay línea.
  // C494 · Lo mismo con las que ya cuenta el resumen del lunes; sin el detalle por tarea, no se sabe cuál nombraría la frase: se calla.
  const delResumen = e.tareasDelResumen ?? []
  const dichas = new Set(vencida ? [...delResumen, vencida.id] : delResumen)
  // C502 · El mismo camino de repaso que «Las que más erraron», con este grupo ya elegido al mandar.
  const queCerraron = cerradasParaDecir(e.cerradas ?? [], dichas, e.ahora ?? new Date())
  // C505 · Las que salen en «Cerró» tampoco se vuelven a nombrar en «entregaron».
  for (const t of queCerraron) dichas.add(t.id)
  const otras = dichas.size > 0 ? e.entregasPorTarea?.filter((t) => !dichas.has(t.id)) : e.entregasPorTarea
  const yaDicha = (e.entregasPorTarea?.length ?? 0) > 0 ? otras?.length === 0 : delResumen.length > 0
  for (const t of queCerraron) {
    const repetido = queCerraron.filter((o) => o.titulo === t.titulo).length > 1
    const donde = repetido ? T.cerro.donde(t.grupo, t.modalidad === 'particular', vocabularioDe(t.modalidad)) : ''
    urgentes.push({
      clave: `cerro-${t.id}`,
      tipo: 'cerro',
      texto: T.cerro.texto(t.porLaMitad, t.titulo, donde),
      boton: T.cerro.boton,
      etiqueta: T.cerro.etiqueta(t.titulo, donde),
      href: `${urlDeArmarConClaves(t.repaso.materiaId, t.repaso.claves, t.repaso.temas, 'repaso')}&grupo=${t.grupoId}`,
    })
  }
  if (!conArranque && e.alumnosTotal > 0 && entregaron.length > 0 && !yaDicha) {
    urgentes.push({ clave: 'entregaron', tipo: 'entregaron', texto: otras && otras.length > 0 ? fraseDeEntregasPorTarea(otras) : fraseDeLosQueEntregaron(entregaron), boton: T.entregaron.boton, etiqueta: T.entregaron.etiqueta, href: hrefDeVerQuien({ ...e, entregasPorTarea: otras }) })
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
