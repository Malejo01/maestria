/**
 * P3 · Los avisos del alumno (con cuenta o invitado). Puro: de las filas que
 * lee lib/avisos-alumno-server.ts a avisos del modelo común. Todo sale de lo
 * que ya está en la base: sin correo ni push.
 *
 *   tareaNueva        una tarea de un grupo suyo, o una individual (L0)
 *   vencePronto       una tarea sin hacer que vence en menos de 24 h
 *   tareaCambio       EQE6.2: cambió el cierre de una tarea que todavía puede hacer, o se volvió a abrir (uno por cambio)
 *   otroIntento       EQE6.1: su docente le dio otro intento, y todavía no lo usó
 *   tareaCorregida    EQD2.1: su docente le corrigió algo de un intento (uno por intento y por última corrección)
 *   diagnosticoNuevo  le armaron un diagnóstico (J/L0) → el primer cuestionario
 *   reporteResuelto   lo de N1: su reporte se resolvió
 *   temaSuperado      un tema de "A reforzar" pasó a "Ya lo dominás" (O2)
 *   repasoDelDia      hay preguntas para repasar hoy (X2), una vez por día y
 *                     sólo si practicó en la última semana
 *   novedad           una novedad de MaestrIA (Y3), una vez por novedad
 *   sugerenciaDelCurso DB2: la docente de su curso le sugirió temas (vigente 7 días, solo cuentas)
 *   examenCerca       BY4: la cuenta regresiva de una materia personal (7, 3 y 1 días antes, el día y el día después)
 */
import { fechaYHoraNumAR } from '@/lib/fecha-ar'
import { notaConEscala } from '@/lib/nota'
import { sinMarcaDeVersion } from '@/lib/duplicar-tarea'
import { etiquetasDeTareas } from '@/lib/etiqueta-de-tarea'
import { diaEnArgentina, ordenarAvisos } from '@/lib/avisos/armar'
import { crearAviso, type Aviso, type Lectura } from '@/lib/avisos/tipos'
import { sugerenciaVigente, temasSugeridosEnLaMateria } from '@/lib/cursos-institucion'
import { nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { AVISOS_ALUMNO as T, CURSOS_INSTITUTO as TC, NOVEDADES as TN, REPASO as TR } from '@/lib/textos'

export const VENTANA_DIAS = 14
export const HORAS_VENCE_PRONTO = 24

const MS_HORA = 3_600_000

export type FilaDeAvisoAlumno =
  | { tipo: 'tareaNueva'; asignacionId: number; grupo: string; tarea: string; disponibleDesde: string; venceEl?: string | null; ingresoEl?: string | null }
  | { tipo: 'vencePronto'; asignacionId: number; grupo: string; tarea: string; venceEl: string; creadaEl: string; ingresoEl?: string | null }
  /** `diagnosticoId`: las partes de un diagnóstico dan un solo aviso. */
  | { tipo: 'tareaCambio'; asignacionId: number; diagnosticoId?: number; grupo: string; tarea: string; cambio: 'fecha' | 'reabierta'; cambioEl: string; venceEl: string | null; ingresoEl?: string | null }
  | { tipo: 'otroIntento'; asignacionId: number; grupo: string; tarea: string; dadoEl: string; hasta: string | null; ingresoEl?: string | null }
  | { tipo: 'tareaCorregida'; intentoId: number; grupo: string; tarea: string; corregidaEl: string; ingresoEl?: string | null; nota?: number | null }
  | { tipo: 'diagnosticoNuevo'; diagnosticoId: number; primeraAsignacionId: number; grupo: string; cuestionarios: number; creadoEl: string; venceEl?: string | null; ingresoEl?: string | null }
  | { tipo: 'reporteResuelto'; reporteId: number; respondidoPor: string | null; conMensaje: boolean; resueltoEl: string; soloRevisado?: boolean }
  | { tipo: 'temaSuperado'; misconceptionId: number; tema: string; porDocente: boolean; superadoEl: string }
  /** `portada`: la invitada del portal (EQD2.5) va a la portada de su instituto. */
  | { tipo: 'repaso'; cuantas: number; practicoEnLaSemana: boolean; portada?: string }
  | { tipo: 'novedad'; slug: string; titulo: string; resumen: string; fecha: string }
  | { tipo: 'examenCerca'; materiaId: number; materia: string; fechaExamen: string; archivada?: boolean }
  | {
      /** DB2 · Lo crudo de la base: el puro decide si está vigente y qué temas siguen en la materia. */
      tipo: 'sugerenciaDelCurso'
      cursoId: number
      materiaId: number
      materia: string
      docente: string
      sugerencia: unknown
      sugeridaEl: string | null
      unidades: unknown
    }

/** A una tarea de Mis tareas. Query y no `#`: la navegación de Next no avisa los cambios de `#`. */
export const hrefDeTarea = (asignacionId: number) => `/aulas?tarea=${asignacionId}`

/** EQD2.1 · «Ver cómo me fue» de ese intento (sirve con cuenta y de invitado). */
export const hrefDeIntento = (intentoId: number) => `/history?intento=${intentoId}`

/** Desde esta hora (de Argentina) se avisa el repaso del día (X2). */
export const HORA_REPASO = 9

/**
 * X2: el instante del aviso del repaso de hoy, o null. Hay algo para repasar,
 * practicó en la última semana (a quien dejó no se le insiste) y ya son las
 * 9 h en Argentina. Uno por día: la clave lleva el día.
 */
export function repasoDesde(cuantas: number, practicoEnLaSemana: boolean, ahora: Date): string | null {
  if (cuantas <= 0 || !practicoEnLaSemana) return null
  const desde = new Date(`${diaEnArgentina(ahora)}T${String(HORA_REPASO + 3).padStart(2, '0')}:00:00.000Z`)
  return ahora.getTime() >= desde.getTime() ? desde.toISOString() : null
}

/** BY4 · Los días (de Argentina) que avisan: cada hito vale solo ese día. Negativo = ya pasó («¿Cómo te fue?»). */
export const HITOS_DE_EXAMEN = [7, 3, 1, 0, -1] as const

/**
 * BY4 · Los días que faltan para el examen (negativo si pasó), contados por el calendario de Argentina. null si
 * la fecha no es válida.
 */
export function diasParaElExamen(fechaExamen: string, ahora: Date): number | null {
  const examen = Date.parse(`${fechaExamen.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(examen)) return null
  return Math.round((examen - Date.parse(`${diaEnArgentina(ahora)}T00:00:00Z`)) / 86_400_000)
}

/**
 * BY4 · El aviso del examen de hoy, o null: solo si hoy es un hito (7, 3, 1, 0 o -1 días) y ya son las 9 h de
 * Argentina (como el repaso). La clave lleva fecha e hito: cambiar la fecha del examen rearma el aviso.
 */
export function examenCercaDesde(fechaExamen: string, ahora: Date): { dias: number; clave: string; desde: string } | null {
  const dias = diasParaElExamen(fechaExamen, ahora)
  if (dias === null || !(HITOS_DE_EXAMEN as readonly number[]).includes(dias)) return null
  const desde = new Date(`${diaEnArgentina(ahora)}T${String(HORA_REPASO + 3).padStart(2, '0')}:00:00.000Z`)
  if (ahora.getTime() < desde.getTime()) return null
  return { dias, clave: `${fechaExamen.slice(0, 10)}|${dias}`, desde: desde.toISOString() }
}

/**
 * LS45 · Lo anterior a un momento (el ingreso al grupo, la creación de la cuenta) no puede estar «sin leer»: la persona
 * todavía no existía para eso. El aviso se muestra igual; sólo se cuenta como leído. Sin dato o sin «sin leer», no cambia.
 */
export function lecturaDesde(lectura: Lectura, desde: string | null | undefined): Lectura {
  if (!desde || !lectura.puedeMarcar) return lectura
  if (lectura.vistoEl && lectura.vistoEl >= desde) return lectura
  return { ...lectura, vistoEl: desde }
}

/** LS45 · «Lengua · Lengua»: si la tarea ya empieza con el nombre del grupo (o es el mismo), no se repite. */
export function detalleDeTarea(grupo: string, titulo: string): string {
  const tarea = sinMarcaDeVersion(titulo) // EQD4.1
  const g = grupo.trim().toLowerCase()
  const t = tarea.trim().toLowerCase()
  if (!g || t === g) return grupo.trim() || tarea.trim()
  if (['·', '-', '–', ':'].some((sep) => t.startsWith(`${g} ${sep} `) || t.startsWith(`${g}${sep} `))) return tarea.trim()
  return T.detalleTarea(grupo, tarea)
}

/** LS45 · La lectura que vale para esa fila: lo de un grupo cuenta desde el ingreso al grupo; las novedades, desde la cuenta. */
function lecturaDeLaFila(f: FilaDeAvisoAlumno, lectura: Lectura, cuentaDesde: string | null): Lectura {
  switch (f.tipo) {
    case 'tareaNueva':
    case 'vencePronto':
    case 'tareaCambio':
    case 'otroIntento':
    case 'diagnosticoNuevo':
    case 'tareaCorregida':
      return lecturaDesde(lectura, f.ingresoEl)
    case 'novedad':
      return lecturaDesde(lectura, cuentaDesde)
    default:
      return lectura
  }
}

function avisoDe(f: FilaDeAvisoAlumno, lecturaGeneral: Lectura, ahora: Date, esInvitado: boolean, cuentaDesde: string | null): Aviso | null {
  const lectura = lecturaDeLaFila(f, lecturaGeneral, cuentaDesde)
  switch (f.tipo) {
    case 'tareaNueva':
      return crearAviso(
        'tareaNueva',
        { clave: `tareaNueva|${f.asignacionId}`, titulo: f.venceEl && new Date(f.venceEl) <= ahora ? T.tareaNuevaCerrada : T.tareaNueva, detalle: detalleDeTarea(f.grupo, f.tarea), href: hrefDeTarea(f.asignacionId), fecha: f.disponibleDesde },
        lectura,
      )
    case 'vencePronto': {
      const faltan = new Date(f.venceEl).getTime() - ahora.getTime()
      if (faltan <= 0 || faltan > HORAS_VENCE_PRONTO * MS_HORA) return null
      // Entra a la lista cuando le quedan 24 h (o cuando se creó, si fue después).
      const desde = Math.max(new Date(f.venceEl).getTime() - HORAS_VENCE_PRONTO * MS_HORA, new Date(f.creadaEl).getTime())
      return crearAviso(
        'vencePronto',
        {
          clave: `vencePronto|${f.asignacionId}`,
          titulo: T.vencePronto(Math.floor(faltan / MS_HORA)),
          detalle: detalleDeTarea(f.grupo, f.tarea),
          href: hrefDeTarea(f.asignacionId),
          fecha: new Date(desde).toISOString(),
        },
        lectura,
      )
    }
    case 'tareaCambio': {
      const cierra = f.venceEl ? fechaYHoraNumAR(f.venceEl) : null
      return crearAviso(
        'tareaCambio',
        { clave: `tareaCambio|${f.diagnosticoId ? `d${f.diagnosticoId}` : f.asignacionId}|${f.cambioEl}`, titulo: (f.cambio === 'reabierta' ? T.seReabrio : T.cambioLaFecha)(cierra), detalle: detalleDeTarea(f.grupo, f.tarea), href: hrefDeTarea(f.asignacionId), fecha: f.cambioEl },
        lectura,
      )
    }
    case 'otroIntento':
      return crearAviso(
        'otroIntento',
        { clave: `otroIntento|${f.asignacionId}|${f.dadoEl}`, titulo: T.otroIntento(f.hasta ? fechaYHoraNumAR(f.hasta) : null), detalle: detalleDeTarea(f.grupo, f.tarea), href: hrefDeTarea(f.asignacionId), fecha: f.dadoEl },
        lectura,
      )
    case 'tareaCorregida':
      return crearAviso(
        'tareaCorregida',
        { clave: `tareaCorregida|${f.intentoId}|${f.corregidaEl}`, titulo: T.tareaCorregida, detalle: [detalleDeTarea(f.grupo, f.tarea), f.nota == null ? '' : T.notaDelIntento(notaConEscala(f.nota))].filter(Boolean).join(' · '), href: hrefDeIntento(f.intentoId), fecha: f.corregidaEl },
        lectura,
      )
    case 'diagnosticoNuevo':
      return crearAviso(
        'diagnosticoNuevo',
        {
          clave: `diagnosticoNuevo|${f.diagnosticoId}`,
          titulo: f.venceEl && new Date(f.venceEl) <= ahora ? T.diagnosticoNuevoCerrado : T.diagnosticoNuevo,
          detalle: T.detalleDiagnostico(f.grupo, f.cuestionarios),
          href: hrefDeTarea(f.primeraAsignacionId),
          fecha: f.creadoEl,
        },
        lectura,
      )
    case 'reporteResuelto':
      return crearAviso(
        'reporteResuelto',
        {
          clave: `reporteResuelto|${f.reporteId}`,
          titulo: f.soloRevisado ? T.reporteRevisado : T.reporteResuelto,
          detalle: f.soloRevisado ? T.detalleRevisado : T.detalleReporte(f.respondidoPor, f.conMensaje),
          href: `/reportes/${f.reporteId}`,
          fecha: f.resueltoEl,
        },
        lectura,
      )
    case 'temaSuperado':
      return crearAviso(
        'temaSuperado',
        { clave: `temaSuperado|${f.misconceptionId}`, titulo: T.temaSuperado, detalle: T.detalleTema(nombreDeTemaParaAlumno(f.tema), f.porDocente), href: '/history', fecha: f.superadoEl },
        lectura,
      )
    case 'novedad':
      return crearAviso(
        'novedad',
        { clave: `novedad|${f.slug}`, titulo: TN.aviso(f.titulo), detalle: f.resumen, href: `/novedades/${f.slug}`, fecha: f.fecha },
        lectura,
      )
    case 'repaso': {
      const desde = repasoDesde(f.cuantas, f.practicoEnLaSemana, ahora)
      // El invitado no tiene práctica libre: tampoco repaso, salvo con una materia del portal (EQD2.5).
      if (!desde || (esInvitado && !f.portada)) return null
      return crearAviso(
        'repasoDelDia',
        { clave: `repasoDelDia|${diaEnArgentina(ahora)}`, titulo: TR.aviso(f.cuantas), detalle: TR.detalleAviso, href: f.portada ?? '/aulas', fecha: desde },
        lectura,
      )
    }
    case 'examenCerca': {
      // El invitado no tiene materias personales: tampoco este aviso. Una archivada («Aprobé») ya no cuenta.
      if (esInvitado || f.archivada) return null
      const e = examenCercaDesde(f.fechaExamen, ahora)
      if (!e) return null
      return crearAviso(
        'examenCerca',
        { clave: `examenCerca|${f.materiaId}|${e.clave}`, titulo: T.examenCerca(e.dias, f.materia), detalle: T.detalleExamenCerca(e.dias), href: `/autodidacta/${f.materiaId}`, fecha: e.desde },
        lectura,
      )
    }
    case 'sugerenciaDelCurso': {
      // Los cursos son solo de cuentas: el invitado no recibe nada. Vencida o sin temas en su materia, tampoco.
      if (esInvitado) return null
      const vigente = sugerenciaVigente(f.sugerencia, f.sugeridaEl, ahora)
      if (!vigente) return null
      const suyos = temasSugeridosEnLaMateria(vigente.temas, f.unidades)
      if (!suyos || !f.sugeridaEl) return null
      const fecha = new Date(f.sugeridaEl).toISOString()
      return crearAviso(
        'sugerenciaDelCurso',
        { clave: `sugerenciaDelCurso|${f.cursoId}|${fecha}`, titulo: TC.sugerencia.titulo(f.docente, suyos), detalle: f.materia, href: `/autodidacta/${f.materiaId}`, fecha },
        lectura,
      )
    }
    // AO4: un tipo que ya no existe (la racha) no arma aviso ni tumba la campanita.
    default:
      return null
  }
}

/** Dos «Tarea nueva» del mismo grupo y con el mismo título (la vieja vuelta a mandar y la corregida) suman su fecha. */
function conFechaSiSeRepiten(filas: readonly FilaDeAvisoAlumno[]): FilaDeAvisoAlumno[] {
  const resultado = [...filas]
  const porGrupo = new Map<string, number[]>()
  filas.forEach((f, i) => {
    if (f.tipo === 'tareaNueva') porGrupo.set(f.grupo, [...(porGrupo.get(f.grupo) ?? []), i])
  })
  for (const indices of porGrupo.values()) {
    const nuevas = indices.map((i) => filas[i] as Extract<FilaDeAvisoAlumno, { tipo: 'tareaNueva' }>)
    const etiquetas = etiquetasDeTareas(
      nuevas.map((f) => ({ titulo: sinMarcaDeVersion(f.tarea), creada: f.disponibleDesde, preguntas: null })),
      { sinPreguntas: true },
    )
    indices.forEach((i, k) => {
      resultado[i] = { ...nuevas[k], tarea: etiquetas[k] }
    })
  }
  return resultado
}

export function armarAvisosDelAlumno(
  filas: readonly FilaDeAvisoAlumno[],
  lectura: Lectura,
  ahora: Date,
  { esInvitado = false, max = 30, cuentaDesde = null }: { esInvitado?: boolean; max?: number; /** Cuándo se creó la cuenta: las novedades anteriores no cuentan como «sin leer». */ cuentaDesde?: string | null } = {},
): Aviso[] {
  const avisos = conFechaSiSeRepiten(filas).map((f) => avisoDe(f, lectura, ahora, esInvitado, cuentaDesde)).filter((a): a is Aviso => a !== null)
  // Una tarea que vence pronto ya avisa de sí misma: no se repite como "nueva".
  const vencen = new Set(avisos.filter((a) => a.tipo === 'vencePronto').map((a) => a.href))
  return ordenarAvisos(
    avisos.filter((a) => !(a.tipo === 'tareaNueva' && vencen.has(a.href))),
    max,
  )
}
