import { avisoDelFinDelPiloto } from '@/lib/aviso-piloto-instituto'
import { cursosActivos } from '@/lib/cursos-institucion'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { enviarMailAlDocente } from '@/lib/email/enviar-server'
import { armarMail } from '@/lib/email/plantillas'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { topeDeLaCorrida, type ResumenDeTipo } from '@/lib/mails-bienvenida'
import { captureRouteFailure } from '@/lib/observability'
import { urlDelSitio } from '@/lib/sitio'

/**
 * L48-7 (J4) · El mail del fin del piloto a la docente con cursos del instituto abiertos. Lo llama el cron diario de
 * mails-docente. Una sola vez por docente: se registra en mails_enviados con tipo 'aviso_plan' y una clave fija. Solo lo
 * frena la baja general. VÁLVULA: sin la 085 el CHECK no acepta el tipo, no se manda nada y el cron reintenta al otro día.
 */
export const CLAVE_DEL_AVISO_DEL_PILOTO = 'instituto-al-plan'

/** Sin hora de corte del cron, lo que puede tardar esta parte. */
const LIMITE_PROPIO_MS = 60_000

export async function correrAvisoDelPilotoDelInstituto(
  ahora: Date,
  env: Record<string, string | undefined> = process.env,
  opciones: { reloj?: () => number; hasta?: number } = {},
): Promise<ResumenDeTipo> {
  const reloj = opciones.reloj ?? Date.now
  const hasta = opciones.hasta ?? reloj() + LIMITE_PROPIO_MS
  const resumen: ResumenDeTipo = { enviados: 0, omitidos: 0, errores: 0 }
  const aviso = avisoDelFinDelPiloto(env, ahora)
  if (!aviso || env.MAESTRIA_MAILS_ACTIVOS !== '1' || !cursosActivos(env)) return resumen
  try {
    if (!(await cursosDisponibles(env))) return resumen
    // Las mismas condiciones que `cursosDeLaDocente`: un curso que ella todavía ve.
    const filas = (await sql`
      SELECT DISTINCT c.docente_id
      FROM cursos_institucion c
      JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol IN ('docente', 'coordinacion')
      JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'
      WHERE c.cerrado_el IS NULL
        AND NOT EXISTS (SELECT 1 FROM mails_enviados e WHERE e.user_id = c.docente_id AND e.tipo = 'aviso_plan' AND e.clave = ${CLAVE_DEL_AVISO_DEL_PILOTO} AND e.estado = 'enviado')
      ORDER BY c.docente_id
      LIMIT 500
    `) as { docente_id: string }[]
    const tope = topeDeLaCorrida(env.MAESTRIA_MAILS_TOPE_CORRIDA)
    const fecha = (dia: string) => fechaLargaAR(`${dia}T12:00:00Z`)
    let intentos = 0
    for (const { docente_id } of filas) {
      if (intentos >= tope || reloj() >= hasta) break
      const r = await enviarMailAlDocente(
        {
          userId: String(docente_id),
          tipo: 'aviso_plan',
          clave: CLAVE_DEL_AVISO_DEL_PILOTO,
          armar: ({ nombre, urlDeBaja }) =>
            armarMail(
              { tipo: 'instituto_al_plan', nombre, ultimoDiaGratis: fecha(aviso.ultimoDiaGratis), primerDiaEnElPlan: fecha(aviso.primerDiaEnElPlan), urlDelBoton: `${urlDelSitio()}/precios` },
              { urlDeBaja },
            ),
        },
        { env, ahora },
      )
      // El tope es de lo que llega a Resend: un omitido (baja, email sin verificar) vuelve cada día y no puede gastarlo.
      if (r.estado !== 'omitido') intentos++
      if (r.estado === 'enviado') resumen.enviados++
      else if (r.estado === 'error') resumen.errores++
      else resumen.omitidos++
      if (r.motivo === 'sin_migracion') break
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/aviso-piloto-instituto-server', operation: 'correrAvisoDelPilotoDelInstituto' })
    resumen.errores++
  }
  return resumen
}
