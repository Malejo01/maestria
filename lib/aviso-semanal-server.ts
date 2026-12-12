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
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

export interface ResultadoDelAvisoSemanal {
  docentes: number
  creados: number
  /** Ya tenían el de este lunes (el cron corrió dos veces). */
  yaEstaban: number
  /** Sin alumnos, de ejemplo o de prueba. */
  omitidos: number
  fallidos: number
  /** LS316 · La corrida paró antes de recorrer a todos (se acercaba el corte de Vercel). */
  cortadoPorTiempo: boolean
  /** LS316 · Cuántos docentes no se llegaron a procesar (los retoma la próxima llamada). */
  sinProcesar: number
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

/** LS316 · Cuántos docentes se procesan a la vez (cada uno son ~15 consultas más el envío a Resend). */
export const CONCURRENCIA_DEL_AVISO = 3
/** LS316 · Pasado este tiempo no se empieza con nadie más: el cron tiene `maxDuration` 300 s y cortarlo en medio de un envío deja la reserva colgada. */
export const LIMITE_DEL_AVISO_MS = 240_000

type Docente = { id: string; name: string | null; ejemplo: boolean }

/**
 * LS316 · Los docentes, primero los que todavía no tienen esta semana ni el aviso de la campanita ni el mail
 * (así, si la corrida se corta o se vuelve a llamar, retoma por los que faltan), y dentro de cada grupo en un
 * orden que cambia cada semana (md5 de id + clave): si alcanza para todos no importa, y si no, no son siempre
 * los mismos los que quedan al final. Sin la 050 o la 054 (las tablas no existen) cae al orden de siempre.
 */
async function leerDocentes(clave: string, conMails: boolean = process.env.MAESTRIA_MAILS_ACTIVOS === '1'): Promise<Docente[]> {
  try {
    // LS316b: «hecho» es lo que le falta a ESA vía. Con los mails prendidos, sólo cuenta el mail enviado: quien tiene la
    // campanita pero su mail falló o quedó cortado por el tope sigue pendiente (si no, pasaría al fondo de la cola).
    // Con los mails apagados, sólo cuenta la campanita.
    if (conMails) {
      return (await sql`
        SELECT u.id, u.name, COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) AS ejemplo,
               EXISTS (SELECT 1 FROM mails_enviados m WHERE m.user_id = u.id AND m.clave = ${clave}
                       AND m.tipo IN ('semanal', 'resumen_lunes') AND m.estado = 'enviado') AS hecho
        FROM users u
        WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
        ORDER BY hecho, md5(u.id || ${clave}), u.created_at
      `) as Docente[]
    }
    return (await sql`
      SELECT u.id, u.name, COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) AS ejemplo,
             EXISTS (SELECT 1 FROM avisos_guardados a WHERE a.user_id = u.id AND a.clave = ${clave}) AS hecho
      FROM users u
      WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
      ORDER BY hecho, md5(u.id || ${clave}), u.created_at
    `) as Docente[]
  } catch (error) {
    if (!esFaltaDeMigracion(error)) throw error
    return (await sql`
      SELECT id, name, COALESCE((to_jsonb(users) ->> 'ejemplo')::boolean, false) AS ejemplo
      FROM users
      WHERE role = 'DOCENTE' AND COALESCE(is_guest, false) = false
      ORDER BY created_at
    `) as Docente[]
  }
}

export interface OpcionesDelAviso {
  concurrencia?: number
  limiteMs?: number
  /** Para los tests: el reloj en milisegundos. */
  reloj?: () => number
}

/**
 * AC5 · Para cada docente con al menos un alumno, el resumen de «Esta semana»
 * en la campanita. AI4: y por mail (si la preferencia `semanal` lo permite). Idempotente: la clave es el lunes (`avisos_guardados`,
 * ON CONFLICT DO NOTHING). Sin la 050, `guardarAviso` no escribe: todo cuenta
 * como «ya estaba» y no se rompe nada.
 *
 * LS316: de a `CONCURRENCIA_DEL_AVISO` docentes a la vez, los que faltan primero, y se frena el reparto a los
 * `LIMITE_DEL_AVISO_MS`. Cada docente sigue siendo uno solo en curso a la vez, y la idempotencia no cambia: la
 * reserva en `mails_enviados` antes de mandar y la Idempotency-Key a Resend.
 */
export async function correrAvisoSemanal(ahora: Date = new Date(), opciones: OpcionesDelAviso = {}): Promise<ResultadoDelAvisoSemanal> {
  const clave = claveDelAvisoSemanal(ahora)
  const docentes = await leerDocentes(clave)
  const reloj = opciones.reloj ?? Date.now
  const limiteMs = opciones.limiteMs ?? LIMITE_DEL_AVISO_MS
  const concurrencia = Math.max(1, opciones.concurrencia ?? CONCURRENCIA_DEL_AVISO)

  const r: ResultadoDelAvisoSemanal = {
    docentes: docentes.length,
    creados: 0,
    yaEstaban: 0,
    omitidos: 0,
    fallidos: 0,
    cortadoPorTiempo: false,
    sinProcesar: 0,
    mails: { mandados: 0, omitidos: 0, errores: 0, topeAlcanzado: false },
  }
  const tope = topeDeMailsPorCorrida()
  /** Mails que se están armando o mandando ahora: cuentan para el tope antes de saber cómo terminan. */
  let enCurso = 0

  const procesar = async (d: Docente): Promise<void> => {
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
      // AI4: el mismo resumen por mail, con tope. Va en su propio try/catch:
      // si falla es un error de mail, no un fallido de la campanita.
      // El tope no se reintenta: lo que no se mandó espera al lunes siguiente (o a la próxima llamada).
      if (!esDocenteDePrueba(datos)) {
        if (r.mails.mandados + r.mails.errores + enCurso >= tope) {
          r.mails.topeAlcanzado = true
        } else {
          enCurso++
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
          } finally {
            enCurso--
          }
        }
      }
    } catch (error) {
      r.fallidos++
      captureRouteFailure(error, { endpoint: '/api/cron/aviso-semanal', operation: 'docente' })
    }
  }

  const empezo = reloj()
  let siguiente = 0
  const trabajador = async (): Promise<void> => {
    // `siguiente++` es síncrono: dos trabajadores nunca toman al mismo docente.
    while (siguiente < docentes.length) {
      if (reloj() - empezo >= limiteMs) {
        r.cortadoPorTiempo = true
        return
      }
      await procesar(docentes[siguiente++])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrencia, Math.max(1, docentes.length)) }, trabajador))
  r.sinProcesar = Math.max(0, docentes.length - siguiente)
  return r
}
