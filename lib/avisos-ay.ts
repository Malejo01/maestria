/**
 * Tanda AY · AY2 y AY3 — Los avisos de seguimiento del docente, puros: de
 * filas ya leídas a avisos del modelo común (lib/avisos/tipos.ts). Se calculan
 * al leer la campanita: no hay cron, y la clave de cada aviso es estable (la
 * misma invitación o el mismo examen da siempre la misma clave: no se duplica).
 *
 *  AY2 · A las 48 h de una invitación sin usar: «Lucía todavía no entró», con
 *        «Mandarle el link» (WhatsApp con el mensaje armado; no se le escribe al alumno).
 *  AY3 · 7 y 2 días antes de la fecha de examen de un alumno: «Juan rinde el
 *        viernes y le cuesta «X», con el tema más flojo de su ficha.
 */
import { etiquetarNombres } from '@/lib/nombres-cortos'
import { temaCorto } from '@/lib/alumnos-docente'
import { crearAviso, type Aviso, type Lectura } from '@/lib/avisos/tipos'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { diasHasta } from '@/lib/preparacion'
import { AVISOS_SEGUIMIENTO as T } from '@/lib/textos'

const MS_HORA = 60 * 60 * 1000
const MS_DIA = 24 * MS_HORA

/** A las cuántas horas una invitación sin usar se avisa. */
export const HORAS_PARA_AVISAR_INVITACION = 48
/** Cuántos días sigue en la campanita un aviso después de que le tocó (después, se da por perdido). */
export const DIAS_QUE_SE_MUESTRA = 14
/** Los días antes del examen en que se avisa. */
export const DIAS_DEL_PRIMER_AVISO = 7
export const DIAS_DEL_SEGUNDO_AVISO = 2

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? ''

// ─── AY2 ────────────────────────────────────────────────────────────────────

export interface InvitacionParaAvisar {
  id: number
  nombre: string
  grupoNombre: string
  /** El código del grupo: el link de entrada es `/aula/<codigo>`. */
  codigo: string
  /** ISO. */
  creadaEl: string
}

/** El momento en que una invitación pasa a avisarse: 48 h exactas después de crearla. */
export const momentoDelAvisoDeInvitacion = (creadaEl: string): number => new Date(creadaEl).getTime() + HORAS_PARA_AVISAR_INVITACION * MS_HORA

export function avisosDeInvitadosSinEntrar(invitaciones: readonly InvitacionParaAvisar[], ahora: Date, lectura: Lectura, sitio: string): Aviso[] {
  const t = ahora.getTime()
  const base = sitio.replace(/\/+$/, '')
  const aAvisar = invitaciones.filter((i) => {
    const cuando = momentoDelAvisoDeInvitacion(i.creadaEl)
    return Number.isFinite(cuando) && cuando <= t && cuando >= t - DIAS_QUE_SE_MUESTRA * MS_DIA
  })
  // Dos «Ernesto» no se confunden en la lista: inicial del apellido o grupo en el título (cada invitación, su aviso).
  const titulos = new Map(etiquetarNombres(aAvisar.map((i) => ({ nombre: i.nombre, grupo: i.grupoNombre, invitacion: i })), { juntar: false }).map((x) => [x.items[0].invitacion, x.etiqueta]))
  return aAvisar
    .map((i) => {
      const nombre = primerNombre(i.nombre) || i.nombre
      const dias = Math.max(1, Math.floor((t - new Date(i.creadaEl).getTime()) / MS_DIA))
      const mensaje = T.invitado.mensaje(nombre, i.grupoNombre, `${base}/aula/${i.codigo}`)
      return crearAviso(
        'invitadoSinEntrar',
        {
          clave: `invitado-sin-entrar|${i.id}`,
          titulo: T.invitado.titulo(titulos.get(i) ?? nombre),
          detalle: T.invitado.detalle(i.grupoNombre, dias),
          href: `/teacher/alumnos/invitacion/${i.id}`,
          fecha: new Date(momentoDelAvisoDeInvitacion(i.creadaEl)).toISOString(),
          accion: { etiqueta: T.invitado.accion, href: linkDeWhatsAppA(mensaje), externa: true },
        },
        lectura,
      )
    })
}

// ─── AY3 ────────────────────────────────────────────────────────────────────

export interface AlumnoParaExamen {
  /** Estable: la clave de la fila de «Mis alumnos» (`alumno-<id>` o `invitacion-<id>`). */
  clave: string
  nombre: string
  /** A dónde lleva su ficha (null si no hay). */
  href: string | null
  /** Todas las fechas de examen que tiene (AAAA-MM-DD): una por materia, y la de su ficha. */
  fechas: readonly (string | null)[]
  /** El tema más flojo (de la ficha), o null. */
  tema: string | null
  /** Todavía no entró (es una invitación). */
  pendiente: boolean
}

/** La fecha de examen más cercana de hoy en adelante (Argentina), o null. */
export function examenMasCercano(fechas: readonly (string | null)[], ahora: Date): string | null {
  const validas = fechas.filter((f): f is string => Boolean(f) && /^\d{4}-\d{2}-\d{2}$/.test(f as string) && diasHasta(f as string, ahora) >= 0)
  return validas.sort()[0] ?? null
}

/**
 * Cuál de los dos avisos corresponde según los días que faltan: de 7 a 3, el de
 * 7 días; de 2 a 0 (el día mismo incluido), el de 2 días; con más de 7, ninguno.
 */
export function avisoDeExamenQueCorresponde(dias: number): 7 | 2 | null {
  if (dias < 0 || dias > DIAS_DEL_PRIMER_AVISO) return null
  return dias <= DIAS_DEL_SEGUNDO_AVISO ? 2 : 7
}

/** «hoy», «mañana», «el viernes» y, a 7 días (mismo día de la semana que hoy), «el viernes 13/12». */
export function cuandoRinde(fecha: string, dias: number): string {
  if (dias <= 0) return T.examen.cuando.hoy
  if (dias === 1) return T.examen.cuando.manana
  const dia = new Intl.DateTimeFormat('es-AR', { weekday: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(`${fecha}T12:00:00-03:00`))
  const [, mes, d] = fecha.split('-')
  return T.examen.cuando.elDia(dias >= DIAS_DEL_PRIMER_AVISO ? `${dia} ${Number(d)}/${Number(mes)}` : dia)
}

/** El instante (ISO) desde el que corre un aviso: `n` días antes de las 00:00 del examen, hora de Argentina. */
export const inicioDelAvisoDeExamen = (fecha: string, n: number): string => new Date(new Date(`${fecha}T00:00:00-03:00`).getTime() - n * MS_DIA).toISOString()

export function avisosDeExamenCerca(alumnos: readonly AlumnoParaExamen[], ahora: Date, lectura: Lectura): Aviso[] {
  const avisos: Aviso[] = []
  const titulos = new Map(etiquetarNombres(alumnos.map((a) => ({ nombre: a.nombre, clave: a.clave, alumno: a })), { juntar: false }).map((x) => [x.items[0].alumno, x.etiqueta]))
  for (const a of alumnos) {
    if (!a.href) continue
    const fecha = examenMasCercano(a.fechas, ahora)
    if (!fecha) continue
    const dias = diasHasta(fecha, ahora)
    const cual = avisoDeExamenQueCorresponde(dias)
    if (!cual) continue
    const nombre = primerNombre(a.nombre) || a.nombre
    const tema = a.pendiente ? null : a.tema ? temaCorto(a.tema) || null : null
    avisos.push(
      crearAviso(
        'examenCerca',
        {
          clave: `examen-cerca|${a.clave}|${fecha}|${cual}`,
          titulo: T.examen.titulo(titulos.get(a) ?? nombre, cuandoRinde(fecha, dias), tema),
          detalle: a.pendiente ? T.examen.detalleSinEntrar : a.tema ? T.examen.detalleConTema(a.tema) : T.examen.detalleSinTema,
          href: a.href,
          fecha: inicioDelAvisoDeExamen(fecha, cual),
          // Hoy «Mandar la tarea» no se abre con alumno y tema elegidos por URL: lleva a la ficha, donde está «Mandarle una tarea».
          accion: { etiqueta: T.examen.accion, href: a.href },
        },
        lectura,
      ),
    )
  }
  return avisos
}
