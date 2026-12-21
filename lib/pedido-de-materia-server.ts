import { sql } from '@/lib/db'
import { destinatarioPermitido, emailDisponible } from '@/lib/ingreso-email'
import { guardAiCall } from '@/lib/ai-guard'
import { produccionRealAhora } from '@/lib/email/enviar-server'
import { tieneLa054 } from '@/lib/email/preferencias-server'
import { cerrarEnvio, reservarEnvio } from '@/lib/email/registro-server'
import { elCheckAceptaElTipo } from '@/lib/email/tipos-server'
import { direccionesDeAdmin } from '@/lib/gasto-ia-alerta-server'
import { captureRouteFailure } from '@/lib/observability'
import {
  CLAVE_DEL_PEDIDO,
  PEDIDOS_POR_INSTITUTO_POR_DIA,
  PEDIDOS_POR_INVITADO_POR_DIA,
  armarMailDelPedido,
  type MarcaDelPedido,
} from '@/lib/pedido-de-materia'
import { DEPENDENCIAS_REALES_DE_LECTURA, leerArchivoDePrograma, type DependenciasDeLectura } from '@/lib/programas-compartidos-lectura-server'
import type { UnidadDePrograma } from '@/lib/programas-compartidos'
import { urlDelSitio } from '@/lib/sitio'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * BW1b · Pedir una materia, la parte que toca la base y el mail. Sin migración: la marca vive en `programas_compartidos.perfil`
 * (`perfil.pedidoDeAlumno`) y los topes se cuentan sobre esos mismos borradores (los pedidos que quedaron guardados, últimas 24 h).
 */

type Env = Record<string, string | undefined>

/** La lectura de /admin/programas, pero con el guard del pool de invitados: el invitado cuenta como alumno (8 por día) y suma al tope diario de invitados. */
export const DEPENDENCIAS_DEL_PEDIDO: DependenciasDeLectura = {
  ...DEPENDENCIAS_REALES_DE_LECTURA,
  guard: (opciones) => guardAiCall({ ...opciones, actor: 'alumno' }),
}

export const leerProgramaDelPedido = (archivo: Parameters<typeof leerArchivoDePrograma>[0], deps: DependenciasDeLectura = DEPENDENCIAS_DEL_PEDIDO) =>
  leerArchivoDePrograma(archivo, deps)

/** Cuántos pedidos guardados hay en las últimas 24 h de este instituto y de este invitado. null si falta la 071 o la 074. */
export async function contarPedidosDelDia(institucionId: number, invitadoId: string): Promise<{ delInstituto: number; delInvitado: number } | null> {
  try {
    const [f] = (await sql`
      SELECT COUNT(*)::int AS instituto,
             COUNT(*) FILTER (WHERE perfil -> ${CLAVE_DEL_PEDIDO} ->> 'invitadoId' = ${invitadoId}
                                OR perfil -> ${CLAVE_DEL_PEDIDO} ->> 'invitadoHash' = md5(${invitadoId}))::int AS invitado
      FROM programas_compartidos
      WHERE institucion_id = ${institucionId}
        AND perfil -> ${CLAVE_DEL_PEDIDO} ->> 'fecha' IS NOT NULL
        AND (perfil -> ${CLAVE_DEL_PEDIDO} ->> 'fecha')::timestamptz > NOW() - INTERVAL '24 hours'
    `) as { instituto: number; invitado: number }[]
    return { delInstituto: Number(f?.instituto ?? 0), delInvitado: Number(f?.invitado ?? 0) }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
}

export type TopeDelPedido = 'invitado' | 'instituto' | null

export function topeSuperado(cuentas: { delInstituto: number; delInvitado: number }): TopeDelPedido {
  if (cuentas.delInvitado >= PEDIDOS_POR_INVITADO_POR_DIA) return 'invitado'
  if (cuentas.delInstituto >= PEDIDOS_POR_INSTITUTO_POR_DIA) return 'instituto'
  return null
}

export interface BorradorDelPedido {
  institucionId: number
  unidades: UnidadDePrograma[]
  perfil: Record<string, unknown>
  marca: MarcaDelPedido
  archivoNombre: string
  creadoPor: string
}

/** El borrador del pedido: sin publicar (`estado = 'borrador'`, sin slug) y asignado al instituto. */
export async function crearBorradorDelPedido(b: BorradorDelPedido): Promise<{ id: number } | 'sin_migracion'> {
  try {
    const perfil = { ...b.perfil, [CLAVE_DEL_PEDIDO]: b.marca }
    const filas = (await sql`
      INSERT INTO programas_compartidos (nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_por, institucion_id)
      VALUES (${b.marca.nombre}, ${b.marca.carrera}, ${b.marca.anio}, 'Superior', ${JSON.stringify(b.unidades)}::jsonb,
              ${JSON.stringify(perfil)}::jsonb, ${b.archivoNombre}, 'borrador', ${b.creadoPor}, ${b.institucionId})
      RETURNING id
    `) as { id: number }[]
    return { id: Number(filas[0].id) }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}

export interface ResultadoDelAviso {
  estado: 'apagado' | 'sin_destinatarios' | 'enviado' | 'error'
  enviados: number
  /** Cuántos salieron sin quedar en el registro de mails (la dirección no es de un usuario, o falta la 054/065). */
  sinRegistro: number
}

/**
 * El mail a los ADMIN_EMAILS (nunca al alumno): «Pedido de materia: <materia> · <año>», con el link al borrador. Mismas guardas que la
 * alerta de gasto (MAESTRIA_MAILS_ACTIVOS, Resend, y fuera de producción real solo a ADMIN_EMAILS o delivered@resend.dev). Registra el
 * envío con el tipo de aviso a admin que ya existe (`alerta_gasto`, clave `pedido-<id>`); si falta la 054/065 o la dirección no es de un
 * usuario, sale igual sin registro. Nunca lanza: un mail que no sale no tira el pedido.
 */
export async function avisarDelPedido(
  datos: { programaId: number; instituto: string; marca: MarcaDelPedido },
  env: Env = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoDelAviso> {
  const vacio = (estado: ResultadoDelAviso['estado']): ResultadoDelAviso => ({ estado, enviados: 0, sinRegistro: 0 })
  try {
    if (env.MAESTRIA_MAILS_ACTIVOS !== '1' || !emailDisponible(env)) return vacio('apagado')
    const produccionReal = await produccionRealAhora(env)
    const destinos = direccionesDeAdmin(env).filter((e) => destinatarioPermitido(e, { produccionReal, adminEmails: env.ADMIN_EMAILS }))
    if (destinos.length === 0) return vacio('sin_destinatarios')

    const mail = armarMailDelPedido({ instituto: datos.instituto, marca: datos.marca, url: `${urlDelSitio()}/admin/programas/${datos.programaId}` })
    const registra = (await tieneLa054()) && (await elCheckAceptaElTipo('alerta_gasto'))
    const usuarios = registra
      ? ((await sql`SELECT id, LOWER(email) AS email FROM users WHERE LOWER(email) = ANY(${destinos})`) as { id: string; email: string }[])
      : []
    const clave = `pedido-${datos.programaId}`
    let enviados = 0
    let sinRegistro = 0
    let fallos = 0
    for (const to of destinos) {
      const usuario = usuarios.find((u) => u.email === to)
      let reserva: number | null = null
      if (usuario) {
        reserva = await reservarEnvio(usuario.id, 'alerta_gasto', clave)
        if (reserva === null) continue
      }
      try {
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(20_000),
          headers: { Authorization: `Bearer ${env.AUTH_RESEND_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `pedido-materia:${datos.programaId}:${to}` },
          body: JSON.stringify({ from: env.AUTH_EMAIL_FROM, to: [to], subject: mail.asunto, text: mail.texto, html: mail.html }),
        })
        if (!res.ok) {
          if (reserva !== null) await cerrarEnvio(reserva, { estado: 'error', motivo: `resend_${res.status}` })
          fallos++
          continue
        }
        const cuerpo = (await res.json().catch(() => null)) as { id?: unknown } | null
        if (reserva !== null) await cerrarEnvio(reserva, { estado: 'enviado', resendId: typeof cuerpo?.id === 'string' ? cuerpo.id : undefined })
        else sinRegistro++
        enviados++
      } catch (error) {
        if (reserva !== null) await cerrarEnvio(reserva, { estado: 'error', motivo: 'error_interno' }).catch(() => undefined)
        captureRouteFailure(error, { endpoint: 'lib/pedido-de-materia-server', operation: 'avisar' })
        fallos++
      }
    }
    return { estado: enviados === 0 && fallos > 0 ? 'error' : 'enviado', enviados, sinRegistro }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/pedido-de-materia-server', operation: 'avisarDelPedido' })
    return vacio('error')
  }
}
