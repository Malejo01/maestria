import { sql } from '@/lib/db'
import { invitacionesSinUsarDelDocente, leerExamenesCercanos } from '@/lib/alumnos-docente-server'
import { diaArgentino } from '@/lib/avisos-guardados-server'
import { enviarMailAlDocente, type ResultadoDeEnvio } from '@/lib/email/enviar-server'
import { armarMail } from '@/lib/email/plantillas'
import { tieneLa054 } from '@/lib/email/preferencias-server'
import {
  alumnosEnUnHitoDeExamen,
  inicioDelDiaArgentino,
  invitacionesQueCumplieronEnElDia,
  lineasDeExamen,
  mailDeSeguimientoPrendido,
  nombresDeInvitados,
} from '@/lib/mails-seguimiento'
import type { ResumenDeTipo } from '@/lib/mails-bienvenida'
import { captureRouteFailure } from '@/lib/observability'
import { hoyArgentino } from '@/lib/preparacion'
import { urlDelSitio } from '@/lib/sitio'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * AY2 y AY3 · Los mails opcionales de seguimiento, del lado del servidor. Los
 * llama `correrMailsDelDocente` (el cron diario de mails-docente: no hay cron
 * nuevo). Todo pasa por la puerta de lib/email/enviar-server.ts. La clave de
 * cada envío es el día (Argentina): como mucho uno por docente y por tipo y día.
 *
 * Sin la variable del tipo (o sin MAESTRIA_MAILS_ACTIVOS) no se hace ni una consulta.
 */
type Env = Record<string, string | undefined>
type Fila = Record<string, unknown>

export interface ResumenDeSeguimiento {
  invitado_sin_entrar: ResumenDeTipo
  examen_cerca: ResumenDeTipo
}

const vacio = (): ResumenDeTipo => ({ enviados: 0, omitidos: 0, errores: 0 })

export function sumar(r: ResumenDeTipo, resultado: ResultadoDeEnvio): void {
  if (resultado.estado === 'enviado') r.enviados++
  else if (resultado.estado === 'error') r.errores++
  else r.omitidos++
}

const ids = (filas: Fila[]) => [...new Set(filas.map((f) => String(f.teacher_id)))]

/** Docentes con una invitación que cumplió 48 h durante el día argentino anterior (creada entre 72 y 48 h antes de las 00:00 de hoy). */
async function docentesConInvitadosQueCumplen(ahora: Date): Promise<string[]> {
  const hoy = inicioDelDiaArgentino(ahora)
  const desde = new Date(hoy - 72 * 3_600_000).toISOString()
  const hasta = new Date(hoy - 48 * 3_600_000).toISOString()
  return ids(
    (await sql`
      SELECT DISTINCT c.teacher_id FROM classroom_invitations i
      JOIN classrooms c ON c.id = i.classroom_id
      WHERE c.status = 'open' AND i.created_at >= ${desde} AND i.created_at < ${hasta}
    `) as Fila[],
  )
}

/** Docentes con un alumno (o una invitación) cuyo examen es dentro de 7 o de 2 días. Sin la 051 (columna), ninguno. */
async function docentesConExamenEnUnHito(ahora: Date): Promise<string[]> {
  const dia = (n: number) => new Date(new Date(`${hoyArgentino(ahora)}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)
  const fechas = [dia(7), dia(2)]
  try {
    return ids(
      (await sql`
        SELECT DISTINCT c.teacher_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
        WHERE c.status = 'open' AND m.status = 'active' AND m.user_id <> c.teacher_id AND m.fecha_examen::text = ANY(${fechas}::text[])
        UNION
        SELECT DISTINCT c.teacher_id FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
        WHERE c.status = 'open' AND i.fecha_examen::text = ANY(${fechas}::text[])
      `) as Fila[],
    )
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') throw error
    return []
  }
}

/** Lo mismo con la fecha de la ficha (027): el mail también la toma, igual que la campanita. */
async function docentesConFichaConExamenEnUnHito(ahora: Date): Promise<string[]> {
  const dia = (n: number) => new Date(new Date(`${hoyArgentino(ahora)}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)
  try {
    return ids((await sql`SELECT DISTINCT teacher_id FROM fichas_alumno WHERE fecha_examen::text = ANY(${[dia(7), dia(2)]}::text[])`) as Fila[])
  } catch (error) {
    if (!esFaltaDeMigracion(error)) throw error
    return []
  }
}

export async function correrMailsDeSeguimiento(ahora: Date, env: Env, tope: number, sinTiempo: () => boolean = () => false): Promise<ResumenDeSeguimiento & { intentos: number }> {
  const resumen = { invitado_sin_entrar: vacio(), examen_cerca: vacio(), intentos: 0 }
  const conInvitados = mailDeSeguimientoPrendido(env, 'invitado_sin_entrar')
  const conExamen = mailDeSeguimientoPrendido(env, 'examen_cerca')
  if (!conInvitados && !conExamen) return resumen
  if (!(await tieneLa054())) return resumen

  const sitio = urlDelSitio()
  const clave = diaArgentino(ahora)

  if (conInvitados) {
    try {
      for (const docenteId of await docentesConInvitadosQueCumplen(ahora)) {
        if (resumen.intentos >= tope || sinTiempo()) break
        const invitaciones = invitacionesQueCumplieronEnElDia(
          (await invitacionesSinUsarDelDocente(docenteId)).map((f) => ({ id: f.id, nombre: f.nombre, grupoNombre: f.grupoNombre, codigo: f.codigo, creadaEl: f.creadaEl })),
          ahora,
        )
        if (invitaciones.length === 0) continue
        const nombres = nombresDeInvitados(invitaciones)
        const r = await enviarMailAlDocente({
          userId: docenteId,
          tipo: 'invitado_sin_entrar',
          clave,
          armar: ({ nombre, urlDeBaja }) => armarMail({ tipo: 'invitado_sin_entrar', nombre, nombres, urlDelBoton: `${sitio}/teacher?seccion=alumnos` }, { urlDeBaja }),
        })
        if (r.motivo !== 'ya_enviado') resumen.intentos++
        sumar(resumen.invitado_sin_entrar, r)
      }
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'lib/mails-seguimiento-server', operation: 'invitado_sin_entrar' })
    }
  }

  if (conExamen) {
    try {
      const candidatos = [...new Set([...(await docentesConExamenEnUnHito(ahora)), ...(await docentesConFichaConExamenEnUnHito(ahora))])]
      for (const docenteId of candidatos) {
        if (resumen.intentos >= tope || sinTiempo()) break
        const paraMail = await leerExamenesCercanos(docenteId, ahora)
        const lineas = lineasDeExamen(alumnosEnUnHitoDeExamen(paraMail, ahora))
        if (lineas.length === 0) continue
        const r = await enviarMailAlDocente({
          userId: docenteId,
          tipo: 'examen_cerca',
          clave,
          armar: ({ nombre, urlDeBaja }) => armarMail({ tipo: 'examen_cerca', nombre, lineas, urlDelBoton: `${sitio}/teacher?seccion=alumnos` }, { urlDeBaja }),
        })
        if (r.motivo !== 'ya_enviado') resumen.intentos++
        sumar(resumen.examen_cerca, r)
      }
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'lib/mails-seguimiento-server', operation: 'examen_cerca' })
    }
  }
  return resumen
}
