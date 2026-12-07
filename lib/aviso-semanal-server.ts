import { sql } from '@/lib/db'
import { guardarAviso } from '@/lib/avisos-guardados-server'
import { armarResumenDelLunes, asuntoDelResumen, parrafosDelResumen, preheaderDelResumen, resumenLunesPorMailPrendido } from '@/lib/resumen-lunes'
import { leerEstaSemana } from '@/lib/esta-semana-server'
import { armarAvisoSemanal, claveDelAvisoSemanal, datosDelMailSemanal, esDocenteDePrueba, recibeElAviso } from '@/lib/aviso-semanal'
import { enviarMailAlDocente } from '@/lib/email/enviar-server'
import { armarMail } from '@/lib/email/plantillas'
import { urlDelSitio } from '@/lib/sitio'
import { captureRouteFailure } from '@/lib/observability'
import { AVISO_SEMANAL } from '@/lib/textos'

export interface ResultadoDelAvisoSemanal {
  docentes: number
  creados: number
  /** Ya tenían el de este lunes (el cron corrió dos veces). */
  yaEstaban: number
  /** Sin alumnos, de ejemplo o de prueba. */
  omitidos: number
  fallidos: number
  /** AI4 · El mail de los lunes (aparte de la campanita). */
  mails: { mandados: number; omitidos: number; errores: number; topeAlcanzado: boolean }
}

/** AI4 · Cuántos mails como máximo por corrida (MAESTRIA_MAILS_TOPE_CORRIDA, 200 por defecto). */
export function topeDeMailsPorCorrida(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.MAESTRIA_MAILS_TOPE_CORRIDA)
  return Number.isInteger(n) && n > 0 ? n : 200
}

async function tieneGrupoOTarea(teacherId: string): Promise<boolean> {
  const filas = (await sql`
    SELECT 1 FROM classrooms c
    WHERE c.teacher_id = ${teacherId} AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
    LIMIT 1
  `) as unknown[]
  return filas.length > 0
}

/**
 * AC5 · Para cada docente con al menos un alumno, el resumen de «Esta semana»
 * en la campanita. AI4: y por mail (si la preferencia `semanal` lo permite). Idempotente: la clave es el lunes (`avisos_guardados`,
 * ON CONFLICT DO NOTHING). Sin la 050, `guardarAviso` no escribe: todo cuenta
 * como «ya estaba» y no se rompe nada.
 */
export async function correrAvisoSemanal(ahora: Date = new Date()): Promise<ResultadoDelAvisoSemanal> {
  const docentes = (await sql`
    SELECT id, name, COALESCE((to_jsonb(users) ->> 'ejemplo')::boolean, false) AS ejemplo
    FROM users
    WHERE role = 'DOCENTE' AND COALESCE(is_guest, false) = false
    ORDER BY created_at
  `) as { id: string; name: string | null; ejemplo: boolean }[]

  const r: ResultadoDelAvisoSemanal = {
    docentes: docentes.length,
    creados: 0,
    yaEstaban: 0,
    omitidos: 0,
    fallidos: 0,
    mails: { mandados: 0, omitidos: 0, errores: 0, topeAlcanzado: false },
  }
  const tope = topeDeMailsPorCorrida()
  const clave = claveDelAvisoSemanal(ahora)
  for (const d of docentes) {
    try {
      const datos = { id: String(d.id), nombre: d.name, ejemplo: d.ejemplo }
      const esta = await leerEstaSemana(datos.id)
      const { resumen } = esta
      const recibeCampanita = recibeElAviso(datos, resumen)
      if (recibeCampanita) {
        const aviso = armarAvisoSemanal(resumen, ahora, AVISO_SEMANAL.titulo)
        const guardado = await guardarAviso({ userId: datos.id, tipo: 'resumenSemanal', ...aviso })
        if (guardado) r.creados++
        else r.yaEstaban++
      } else {
        r.omitidos++
      }
      // AI4: el mismo resumen por mail, en serie y con tope. Va en su propio try/catch:
      // si falla es un error de mail, no un fallido de la campanita.
      // El tope no se reintenta: lo que no se mandó espera al lunes siguiente.
      if (!esDocenteDePrueba(datos)) {
        if (r.mails.mandados + r.mails.errores >= tope) {
          r.mails.topeAlcanzado = true
        } else {
          try {
            const datosDelMail = datosDelMailSemanal(resumen, resumen.total > 0 || (await tieneGrupoOTarea(datos.id)), ahora)
            // AY1: con MAESTRIA_MAIL_RESUMEN_LUNES=1 el mail de los lunes lleva el resumen ampliado (mismo tipo, misma baja).
            const ampliado = resumenLunesPorMailPrendido() ? armarResumenDelLunes(esta) : null
            if (datosDelMail || ampliado) {
              const envio = await enviarMailAlDocente({
                userId: datos.id,
                tipo: ampliado ? 'resumen_lunes' : 'semanal',
                clave,
                armar: ({ nombre, urlDeBaja }) =>
                  armarMail(
                    {
                      tipo: 'semanal',
                      nombre,
                      hayActividad: datosDelMail?.hayActividad ?? true,
                      resumen: datosDelMail?.resumen ?? null,
                      ...(ampliado ? { resumenLunes: { asunto: asuntoDelResumen(ampliado), preheader: preheaderDelResumen(ampliado), parrafos: parrafosDelResumen(ampliado) } } : {}),
                      practicaron: resumen.practicaron,
                      alumnos: resumen.total,
                      urlDelBoton: `${urlDelSitio()}/teacher`,
                    },
                    { urlDeBaja },
                  ),
              })
              if (envio.estado === 'enviado') r.mails.mandados++
              else if (envio.estado === 'error') r.mails.errores++
              else r.mails.omitidos++
            }
          } catch (error) {
            r.mails.errores++
            captureRouteFailure(error, { endpoint: '/api/cron/aviso-semanal', operation: 'mail' })
          }
        }
      }
    } catch (error) {
      r.fallidos++
      captureRouteFailure(error, { endpoint: '/api/cron/aviso-semanal', operation: 'docente' })
    }
  }
  return r
}
