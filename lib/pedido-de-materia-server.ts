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
  DIAS_QUE_VIVE_EL_EMAIL,
  PEDIDOS_POR_INSTITUTO_POR_DIA,
  PEDIDOS_POR_INVITADO_POR_DIA,
  armarMailDeMateriaPublicada,
  armarMailDelPedido,
  type MarcaDelPedido,
} from '@/lib/pedido-de-materia'
import { DEPENDENCIAS_REALES_DE_LECTURA, leerArchivoDePrograma, type DependenciasDeLectura } from '@/lib/programas-compartidos-lectura-server'
import type { UnidadDePrograma } from '@/lib/programas-compartidos'
import { urlDelSitio } from '@/lib/sitio'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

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


/* ───────────────────────── COM8 · El aviso cuando se publica la materia pedida (migración 083) ───────────────────────── */

let confirmada083 = false
let sinLa083Desde = 0
let fallo083 = 0
const RECORDAR_EL_NO_MS083 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS083 = 10 * 1000

/**
 * Si la 083 corrió (la tabla `avisos_de_pedido`). Recuerda el sí para siempre y el no unos 5 minutos. Sin ella el pedido es el de antes
 * (el email va en la marca). No alcanza para ofrecer la casilla: para eso está `elAvisoPuedeSalir`.
 */
export async function tieneLa083(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada083) return true
  if (sinLa083Desde && ahora - sinLa083Desde < RECORDAR_EL_NO_MS083) return false
  if (fallo083 && ahora - fallo083 < RECORDAR_EL_FALLO_MS083) return false
  try {
    const filas = (await sql`SELECT to_regclass('avisos_de_pedido') AS tabla`) as { tabla: string | null }[]
    confirmada083 = Boolean(filas[0]?.tabla)
    sinLa083Desde = confirmada083 ? 0 : ahora
    fallo083 = 0
    return confirmada083
  } catch (error) {
    avisarFalloDeValvula('tieneLa083', error)
    fallo083 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa083(): void {
  confirmada083 = false
  sinLa083Desde = 0
  fallo083 = 0
}

/** COM8c · Las guardas de entorno del aviso: su variable, la de los mails y Resend. */
export function elAvisoEstaPrendido(env: Env = process.env): boolean {
  return env.MAESTRIA_AVISO_MATERIA_PUBLICADA === '1' && env.MAESTRIA_MAILS_ACTIVOS === '1' && emailDisponible(env)
}

/** COM8c · Las guardas de la base: la tabla de la 083 y el tipo `materia_publicada` en el CHECK (la 083 puede quedar a medias). */
async function laBaseAceptaElAviso(): Promise<boolean> {
  return (await tieneLa083()) && (await elCheckAceptaElTipo('materia_publicada'))
}

/**
 * COM8c · Si el mail de «ya está la materia que pediste» puede salir hoy. Es la única fuente de las guardas: la usan el formulario (para
 * ofrecer la casilla), el POST del pedido (para guardar el email) y, por sus dos partes, el envío. Nunca lanza: ante un error, no.
 */
export async function elAvisoPuedeSalir(env: Env = process.env): Promise<boolean> {
  try {
    return elAvisoEstaPrendido(env) && (await laBaseAceptaElAviso())
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/pedido-de-materia-server', operation: 'elAvisoPuedeSalir' })
    return false
  }
}

/**
 * COM8a (C294, C295) · Guarda el aviso de quien tildó la casilla: su email, hasta que se mande el aviso, y qué texto de la casilla vio.
 * Una fila por (programa, persona). Sin la 083 no guarda nada. El llamador solo la usa con la casilla tildada, un email escrito y
 * `elAvisoPuedeSalir` en sí (COM8c): no se guarda el email de un mail que no va a salir.
 */
export async function guardarAvisoDelPedido(d: { programaId: number; userId: string; email: string; textoVersion: string }): Promise<'guardado' | 'sin_migracion'> {
  if (!(await tieneLa083())) return 'sin_migracion'
  try {
    await sql`
      INSERT INTO avisos_de_pedido (programa_id, user_id, email, consentido_el, texto_version, estado)
      VALUES (${d.programaId}, ${d.userId}, ${d.email}, NOW(), ${d.textoVersion}, 'pendiente')
      ON CONFLICT (programa_id, user_id) DO NOTHING
    `
    return 'guardado'
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}

export interface ResultadoDelAvisoPublicada {
  estado: 'apagado' | 'sin_migracion' | 'sin_pendientes' | 'enviado' | 'error'
  enviados: number
  omitidos: number
  errores: number
}

type FilaDeAviso = { id: number; user_id: string; email: string; materia: string; instituto: string | null; instituto_slug: string | null }

/**
 * Cierra la fila de un aviso. En los tres casos el email se borra: el error es DEFINITIVO (PARA REVISAR con Mauro: hoy no hay reintento
 * posible porque archivar borra el email; si se quisiera reintentar, habría que conservarlo hasta los 90 días y volver a leer las filas en `error`).
 */
async function cerrarAviso(id: number, como: 'enviado' | 'omitido' | 'error'): Promise<void> {
  if (como === 'enviado') await sql`UPDATE avisos_de_pedido SET estado = 'enviado', enviado_el = NOW(), email = NULL WHERE id = ${id}`
  else if (como === 'omitido') await sql`UPDATE avisos_de_pedido SET estado = 'omitido', email = NULL WHERE id = ${id}`
  else await sql`UPDATE avisos_de_pedido SET estado = 'error', email = NULL WHERE id = ${id}`
}

/**
 * COM8b (C296) · El mail a quien pidió una materia, cuando se publica. Lo llama la ruta del admin DESPUÉS de publicar, sin esperarlo y sin
 * poder hacerla fallar: nunca lanza. Guardas: las de `elAvisoPuedeSalir` (si falla el entorno, `apagado`; si falla la base,
 * `sin_migracion`); fuera de producción real, solo a ADMIN_EMAILS o delivered@resend.dev (lo demás se omite). Cada envío se registra en
 * `mails_enviados` (tipo `materia_publicada`, clave `materia-<programa>`) y lleva su Idempotency-Key: es uno solo por persona.
 */
export async function avisarMateriaPublicada(programaId: number, env: Env = process.env, fetchFn: typeof fetch = fetch): Promise<ResultadoDelAvisoPublicada> {
  const resumen = (estado: ResultadoDelAvisoPublicada['estado'], enviados = 0, omitidos = 0, errores = 0): ResultadoDelAvisoPublicada => ({ estado, enviados, omitidos, errores })
  try {
    if (!elAvisoEstaPrendido(env)) return resumen('apagado')
    if (!(await laBaseAceptaElAviso())) return resumen('sin_migracion')

    const filas = (await sql`
      SELECT a.id, a.user_id, a.email, p.nombre AS materia, i.nombre AS instituto, i.slug AS instituto_slug
      FROM avisos_de_pedido a
      JOIN programas_compartidos p ON p.id = a.programa_id
      LEFT JOIN instituciones i ON i.id = p.institucion_id
      WHERE a.programa_id = ${programaId}
        AND p.estado = 'publicado'
        AND a.estado = 'pendiente'
        AND a.email IS NOT NULL
      ORDER BY a.id
    `) as FilaDeAviso[]
    if (filas.length === 0) return resumen('sin_pendientes')

    const produccionReal = await produccionRealAhora(env)
    const registra = await tieneLa054()
    const clave = `materia-${programaId}`
    let enviados = 0
    let omitidos = 0
    let errores = 0
    for (const fila of filas) {
      let reserva: number | null = null
      try {
        if (!destinatarioPermitido(fila.email, { produccionReal, adminEmails: env.ADMIN_EMAILS })) {
          await cerrarAviso(fila.id, 'omitido')
          omitidos++
          continue
        }
        if (registra) {
          reserva = await reservarEnvio(fila.user_id, 'materia_publicada', clave)
          if (reserva === null) {
            // Ese envío ya se hizo o está en curso: no se manda otro y la fila queda como está (sin PII en el log).
            console.warn(`[avisos_de_pedido] aviso ${fila.id}: el envío ya estaba reservado, no se manda`)
            continue
          }
        }
        const url = fila.instituto_slug ? `${urlDelSitio()}/i/${fila.instituto_slug}` : urlDelSitio()
        const mail = armarMailDeMateriaPublicada({ materia: fila.materia, instituto: fila.instituto ?? '', url })
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(20_000),
          headers: { Authorization: `Bearer ${env.AUTH_RESEND_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `materia-publicada:${programaId}:${fila.user_id}` },
          body: JSON.stringify({ from: env.AUTH_EMAIL_FROM, to: [fila.email], subject: mail.asunto, text: mail.texto, html: mail.html }),
        })
        if (!res.ok) {
          if (reserva !== null) await cerrarEnvio(reserva, { estado: 'error', motivo: `resend_${res.status}` })
          await cerrarAviso(fila.id, 'error')
          errores++
          continue
        }
        const cuerpo = (await res.json().catch(() => null)) as { id?: unknown } | null
        if (reserva !== null) await cerrarEnvio(reserva, { estado: 'enviado', resendId: typeof cuerpo?.id === 'string' ? cuerpo.id : undefined })
        await cerrarAviso(fila.id, 'enviado')
        enviados++
      } catch (error) {
        captureRouteFailure(error, { endpoint: 'lib/pedido-de-materia-server', operation: 'avisarMateriaPublicada' })
        // La reserva no puede quedar «enviando»: se cierra como error de Resend (reintentable en el registro) y la fila queda en error.
        if (reserva !== null) await cerrarEnvio(reserva, { estado: 'error', motivo: 'resend_red' }).catch(() => undefined)
        await cerrarAviso(fila.id, 'error').catch(() => undefined)
        errores++
      }
    }
    return resumen(enviados === 0 && errores > 0 ? 'error' : 'enviado', enviados, omitidos, errores)
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/pedido-de-materia-server', operation: 'avisarMateriaPublicada' })
    return resumen('error')
  }
}

/** Al archivar el borrador: se borra el email de los avisos que seguían pendientes (quedan «omitido»). Devuelve cuántos. Sin la 083, 0. */
export async function borrarEmailsDelAviso(programaId: number): Promise<number> {
  if (!(await tieneLa083())) return 0
  try {
    const filas = (await sql`
      UPDATE avisos_de_pedido SET email = NULL, estado = 'omitido'
      WHERE programa_id = ${programaId} AND email IS NOT NULL AND estado = 'pendiente'
      RETURNING id
    `) as unknown[]
    return filas.length
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 0
    throw error
  }
}

/** El barrido del cron: ningún email vive más de 90 días, se haya publicado la materia o no. Devuelve cuántos borró. Sin la 083, 0. */
export async function barrerEmailsViejosDelAviso(): Promise<number> {
  if (!(await tieneLa083())) return 0
  try {
    const filas = (await sql`
      UPDATE avisos_de_pedido
      SET email = NULL, estado = CASE WHEN estado = 'enviado' THEN estado ELSE 'omitido' END
      WHERE email IS NOT NULL AND consentido_el < NOW() - make_interval(days => ${DIAS_QUE_VIVE_EL_EMAIL})
      RETURNING id
    `) as unknown[]
    return filas.length
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 0
    throw error
  }
}
