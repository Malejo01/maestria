import { sql } from '@/lib/db'
import { esDocenteDePrueba } from '@/lib/aviso-semanal'
import { leerArranque } from '@/lib/arranque-docente-server'
import { diaArgentino } from '@/lib/avisos-guardados-server'
import { armarMensaje, linkDeWhatsApp, aQuienSaludar } from '@/lib/compartir-tarea'
import { enviarMailAlDocente, produccionRealAhora } from '@/lib/email/enviar-server'
import { armarMail } from '@/lib/email/plantillas'
import { DESTINATARIO_DE_PRUEBA } from '@/lib/ingreso-email'
import {
  mailDeBienvenidaQueCorresponde,
  topeDeLaCorrida,
  DIAS_DE_VENTANA,
  DIA_DEL_MAIL_2,
  MAX_CANDIDATOS_REVISADOS,
  type ResumenDeTipo,
} from '@/lib/mails-bienvenida'
import { tieneLa054 } from '@/lib/email/preferencias-server'
import { clavePractico } from '@/lib/mail-practico'
import { juntarPendientesDelDia } from '@/lib/mail-practico-server'
import { captureRouteFailure } from '@/lib/observability'
import { urlDelSitio } from '@/lib/sitio'
import { correrMailsDeSeguimiento, sumar } from '@/lib/mails-seguimiento-server'

/**
 * Tanda AI · AI2 — La bienvenida en 3 mails, del lado del servidor.
 *
 *  - `enviarBienvenida1`: lo llama el PATCH del perfil al pasar a DOCENTE.
 *  - `correrMailsDelDocente`: lo llama el cron diario (mail 2, mail 3 y los
 *    «tu alumno practicó» que quedaron del día anterior).
 *
 * Todo pasa por la puerta de lib/email/enviar-server.ts, que es la que decide
 * si de verdad sale (variable, preferencias, email verificado, idempotencia).
 */

type Env = Record<string, string | undefined>
type Fila = Record<string, unknown>

const CLAVE_UNICA = 'unico'

/** El rol que tiene ahora y el alta de la cuenta, para saber si el PATCH del perfil lo cambia a DOCENTE. Null si no se pudo leer. */
export async function rolYAltaDe(userId: string): Promise<{ rol: string | null; altaEl: string } | null> {
  try {
    const filas = (await sql`SELECT role, created_at FROM users WHERE id = ${userId} LIMIT 1`) as Fila[]
    if (!filas[0]) return null
    return { rol: (filas[0].role as string | null) ?? null, altaEl: new Date(filas[0].created_at as string | Date).toISOString() }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/mails-bienvenida-server', operation: 'rolYAltaDe' }) // LS318: sin esto no sale la bienvenida y nadie lo sabe
    return null
  }
}

/** Mail 1: «Tu primer paso: subí el programa». Nunca lanza ni demora a quien llama. */
export async function enviarBienvenida1(userId: string): Promise<void> {
  try {
    await enviarMailAlDocente({
      userId,
      tipo: 'bienvenida_1',
      clave: CLAVE_UNICA,
      armar: ({ nombre, urlDeBaja }) => armarMail({ tipo: 'bienvenida_1', nombre, urlDelBoton: `${urlDelSitio()}/teacher` }, { urlDeBaja }),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/mails-bienvenida-server', operation: 'enviarBienvenida1' })
  }
}

export interface ResumenDeLaCorrida {
  bienvenida_2: ResumenDeTipo
  bienvenida_3: ResumenDeTipo
  practico_resumen: ResumenDeTipo
  /** AY2 / AY3: los mails de seguimiento (apagados por defecto). */
  invitado_sin_entrar: ResumenDeTipo
  examen_cerca: ResumenDeTipo
  /** Cuántos mails se mandaron o fallaron antes de llegar al tope. */
  tope: number
  cortadoPorElTope: boolean
  /** LS375: la corrida llegó a su límite de tiempo (antes del de la función) y dejó docentes para el día siguiente. */
  cortadoPorTiempo: boolean
  /** Docentes revisados (tope aparte: MAX_CANDIDATOS_REVISADOS). */
  revisados: number
}

const vacio = (): ResumenDeTipo => ({ enviados: 0, omitidos: 0, errores: 0 })

/**
 * Los docentes dados de alta entre hace 2 y 14 días (más un día de margen por el
 * horario) a los que todavía no se les mandó el mail 3. El 2 NO excluye: quien lo
 * recibió sin materia puede recibir el 3 días después, ya con materia (el 2
 * repetido lo frena la idempotencia de la puerta).
 */
async function candidatos(ahora: Date): Promise<{ id: string; nombre: string | null; altaEl: string; ejemplo: boolean }[]> {
  const desde = new Date(ahora.getTime() - (DIAS_DE_VENTANA + 1) * 86_400_000).toISOString()
  const hasta = new Date(ahora.getTime() - DIA_DEL_MAIL_2 * 86_400_000).toISOString()
  const filas = (await sql`
    SELECT u.id, u.name, u.created_at,
           COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) AS ejemplo
    FROM users u
    WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
      AND u.created_at >= ${desde} AND u.created_at <= ${hasta}
      AND NOT EXISTS (
        SELECT 1 FROM mails_enviados m WHERE m.user_id = u.id AND m.tipo = 'bienvenida_3' AND m.estado = 'enviado'
      )
    ORDER BY u.created_at ASC
    LIMIT ${MAX_CANDIDATOS_REVISADOS}
  `) as Fila[]
  return filas.map((f) => ({
    id: String(f.id),
    nombre: (f.name as string | null) ?? null,
    altaEl: new Date(f.created_at as string | Date).toISOString(),
    ejemplo: Boolean(f.ejemplo),
  }))
}

/** LS375 · La función del cron tiene 300 s (`maxDuration`); la corrida corta antes, como el aviso semanal, para devolver su resumen en vez de que Vercel la mate a mitad de un mail. */
export const LIMITE_DE_LA_CORRIDA_MS = 240_000

export async function correrMailsDelDocente(
  ahora: Date,
  env: Env = process.env,
  opciones: { reloj?: () => number; limiteMs?: number } = {},
): Promise<ResumenDeLaCorrida> {
  const reloj = opciones.reloj ?? Date.now
  const empezo = reloj()
  const sinTiempo = () => reloj() - empezo >= (opciones.limiteMs ?? LIMITE_DE_LA_CORRIDA_MS)
  const resumen: ResumenDeLaCorrida = {
    bienvenida_2: vacio(),
    bienvenida_3: vacio(),
    practico_resumen: vacio(),
    invitado_sin_entrar: vacio(),
    examen_cerca: vacio(),
    tope: topeDeLaCorrida(env.MAESTRIA_MAILS_TOPE_CORRIDA),
    cortadoPorElTope: false,
    cortadoPorTiempo: false,
    revisados: 0,
  }
  // Si los mails no están prendidos no se gasta ni una consulta: la puerta los omitiría a todos.
  if (env.MAESTRIA_MAILS_ACTIVOS !== '1') return resumen
  // La válvula: sin la 054 no hay registro de envíos, así que no se evalúa nada.
  if (!(await tieneLa054())) return resumen

  const produccionReal = await produccionRealAhora(env)
  const destinoDePrueba = !produccionReal && env.MAESTRIA_MAILS_DESTINO_PRUEBA?.trim().toLowerCase() === DESTINATARIO_DE_PRUEBA
  let intentos = 0

  for (const d of await candidatos(ahora)) {
    if (intentos >= resumen.tope) {
      resumen.cortadoPorElTope = true
      break
    }
    if (sinTiempo()) {
      resumen.cortadoPorTiempo = true
      break
    }
    resumen.revisados++
    try {
      const esDePrueba = esDocenteDePrueba({ id: d.id, nombre: d.nombre, ejemplo: d.ejemplo })
      const arranque = await leerArranque(d.id, ahora)
      const cual = mailDeBienvenidaQueCorresponde({
        altaEl: d.altaEl,
        ahora,
        cargoMateria: arranque.hechos.programa,
        alumnosQuePracticaron: arranque.practicaron,
        esDePrueba,
        destinoDePrueba,
      })
      if (!cual) continue

      const sitio = urlDelSitio()
      const resultado =
        cual === 'bienvenida_2'
          ? await enviarMailAlDocente({
              userId: d.id,
              tipo: 'bienvenida_2',
              clave: CLAVE_UNICA,
              armar: ({ nombre, urlDeBaja }) =>
                armarMail(
                  { tipo: 'bienvenida_2', nombre, urlDelBoton: `${sitio}/teacher`, whatsapp: env.MAESTRIA_WHATSAPP_CONTACTO?.trim() || null },
                  { urlDeBaja },
                ),
            })
          : await enviarMailAlDocente({
              userId: d.id,
              tipo: 'bienvenida_3',
              clave: CLAVE_UNICA,
              armar: ({ nombre, urlDeBaja }) => {
                const t = arranque.ultimaTarea
                // Con una tarea mandada, el mensaje lleva su link y el botón abre WhatsApp con él;
                // sin tarea no hay mensaje (la plantilla lo sabe) y el botón va al panel.
                const mensaje = t
                  ? armarMensaje({
                      nombre: aQuienSaludar(t.alumnos),
                      temas: t.temas,
                      materia: t.materia,
                      link: `${sitio}/aula/${t.codigo}`,
                      hasta: t.hasta ? new Date(t.hasta) : null,
                      desde: t.desde ? new Date(t.desde) : null,
                    }, ahora)
                  : ''
                return armarMail(
                  {
                    tipo: 'bienvenida_3',
                    nombre,
                    urlDelBoton: mensaje ? linkDeWhatsApp(mensaje) : `${sitio}/teacher`,
                    mensajeParaAlumnos: mensaje,
                  },
                  { urlDeBaja },
                )
              },
            })
      if (resultado.motivo !== 'ya_enviado') intentos++
      sumar(resumen[cual], resultado)
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'lib/mails-bienvenida-server', operation: 'correrMailsDelDocente' })
    }
  }

  // AI3: los «tu alumno practicó» que quedaron del día anterior.
  try {
    const ayer = diaArgentino(new Date(ahora.getTime() - 86_400_000))
    const filas = (await sql`
      SELECT DISTINCT user_id FROM mails_enviados WHERE tipo = 'practico' AND clave = ${clavePractico(ayer)} AND estado = 'enviado'
    `) as Fila[]
    for (const f of filas) {
      if (intentos >= resumen.tope) {
        resumen.cortadoPorElTope = true
        break
      }
      if (sinTiempo()) {
        resumen.cortadoPorTiempo = true
        break
      }
      const r = await juntarPendientesDelDia(String(f.user_id), ayer)
      if (r) {
        intentos++
        sumar(resumen.practico_resumen, r)
      }
    }
  } catch (error) {
    // Sin la 054 la tabla no existe: no es un error del cron.
    if ((error as { code?: string })?.code !== '42P01') captureRouteFailure(error, { endpoint: 'lib/mails-bienvenida-server', operation: 'pendientes' })
  }

  // AY2 / AY3: el resumen diario de invitados sin entrar y de exámenes cercanos (cada uno, detrás de su variable).
  if (resumen.cortadoPorTiempo || sinTiempo()) {
    resumen.cortadoPorTiempo = true
  } else if (intentos < resumen.tope) {
    const seguimiento = await correrMailsDeSeguimiento(ahora, env, resumen.tope - intentos, sinTiempo)
    resumen.invitado_sin_entrar = seguimiento.invitado_sin_entrar
    resumen.examen_cerca = seguimiento.examen_cerca
    if (sinTiempo()) resumen.cortadoPorTiempo = true
  } else {
    resumen.cortadoPorElTope = true
  }

  return resumen
}
