/**
 * P3 · Los avisos del alumno (con cuenta o invitado). Puro: de las filas que
 * lee lib/avisos-alumno-server.ts a avisos del modelo común. Todo sale de lo
 * que ya está en la base: sin correo ni push.
 *
 *   tareaNueva        una tarea de un grupo suyo, o una individual (L0)
 *   vencePronto       una tarea sin hacer que vence en menos de 24 h
 *   diagnosticoNuevo  le armaron un diagnóstico (J/L0) → el primer cuestionario
 *   reporteResuelto   lo de N1: su reporte se resolvió
 *   temaSuperado      un tema de "A reforzar" pasó a "Ya lo dominás" (O2)
 *   repasoDelDia      hay preguntas para repasar hoy (X2), una vez por día y
 *                     sólo si practicó en la última semana
 *   novedad           una novedad de MaestrIA (Y3), una vez por novedad
 */
import { diaEnArgentina, ordenarAvisos } from '@/lib/avisos/armar'
import { crearAviso, type Aviso, type Lectura } from '@/lib/avisos/tipos'
import { AVISOS_ALUMNO as T, NOVEDADES as TN, REPASO as TR } from '@/lib/textos'

export const VENTANA_DIAS = 14
export const HORAS_VENCE_PRONTO = 24

const MS_HORA = 3_600_000

export type FilaDeAvisoAlumno =
  | { tipo: 'tareaNueva'; asignacionId: number; grupo: string; tarea: string; disponibleDesde: string }
  | { tipo: 'vencePronto'; asignacionId: number; grupo: string; tarea: string; venceEl: string; creadaEl: string }
  | { tipo: 'diagnosticoNuevo'; diagnosticoId: number; primeraAsignacionId: number; grupo: string; cuestionarios: number; creadoEl: string }
  | { tipo: 'reporteResuelto'; reporteId: number; respondidoPor: string | null; conMensaje: boolean; resueltoEl: string }
  | { tipo: 'temaSuperado'; misconceptionId: number; tema: string; porDocente: boolean; superadoEl: string }
  | { tipo: 'repaso'; cuantas: number; practicoEnLaSemana: boolean }
  | { tipo: 'novedad'; slug: string; titulo: string; resumen: string; fecha: string }

/** A una tarea de Mis tareas. Query y no `#`: la navegación de Next no avisa los cambios de `#`. */
export const hrefDeTarea = (asignacionId: number) => `/aulas?tarea=${asignacionId}`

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

function avisoDe(f: FilaDeAvisoAlumno, lectura: Lectura, ahora: Date, esInvitado: boolean): Aviso | null {
  switch (f.tipo) {
    case 'tareaNueva':
      return crearAviso(
        'tareaNueva',
        { clave: `tareaNueva|${f.asignacionId}`, titulo: T.tareaNueva, detalle: T.detalleTarea(f.grupo, f.tarea), href: hrefDeTarea(f.asignacionId), fecha: f.disponibleDesde },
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
          detalle: T.detalleTarea(f.grupo, f.tarea),
          href: hrefDeTarea(f.asignacionId),
          fecha: new Date(desde).toISOString(),
        },
        lectura,
      )
    }
    case 'diagnosticoNuevo':
      return crearAviso(
        'diagnosticoNuevo',
        {
          clave: `diagnosticoNuevo|${f.diagnosticoId}`,
          titulo: T.diagnosticoNuevo,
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
          titulo: T.reporteResuelto,
          detalle: T.detalleReporte(f.respondidoPor, f.conMensaje),
          href: `/reportes/${f.reporteId}`,
          fecha: f.resueltoEl,
        },
        lectura,
      )
    case 'temaSuperado':
      return crearAviso(
        'temaSuperado',
        { clave: `temaSuperado|${f.misconceptionId}`, titulo: T.temaSuperado, detalle: T.detalleTema(f.tema, f.porDocente), href: '/history', fecha: f.superadoEl },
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
      // El invitado no tiene práctica libre: tampoco repaso.
      if (!desde || esInvitado) return null
      return crearAviso(
        'repasoDelDia',
        { clave: `repasoDelDia|${diaEnArgentina(ahora)}`, titulo: TR.aviso(f.cuantas), detalle: TR.detalleAviso, href: '/aulas', fecha: desde },
        lectura,
      )
    }
    // AO4: un tipo que ya no existe (la racha) no arma aviso ni tumba la campanita.
    default:
      return null
  }
}

export function armarAvisosDelAlumno(
  filas: readonly FilaDeAvisoAlumno[],
  lectura: Lectura,
  ahora: Date,
  { esInvitado = false, max = 30 }: { esInvitado?: boolean; max?: number } = {},
): Aviso[] {
  const avisos = filas.map((f) => avisoDe(f, lectura, ahora, esInvitado)).filter((a): a is Aviso => a !== null)
  // Una tarea que vence pronto ya avisa de sí misma: no se repite como "nueva".
  const vencen = new Set(avisos.filter((a) => a.tipo === 'vencePronto').map((a) => a.href))
  return ordenarAvisos(
    avisos.filter((a) => !(a.tipo === 'tareaNueva' && vencen.has(a.href))),
    max,
  )
}
