import { after } from 'next/server'
import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { estaActivado } from '@/lib/criterio-de-verificacion'
import { docentesParaElCriterio } from '@/lib/criterio-de-verificacion-server'
import { enviarEventoDeHito } from '@/lib/meta-capi-hitos'
import { COOKIE_DE_ORIGEN, leerCookieDeOrigen, type Origen } from '@/lib/origen'
import { datosDeRegistroDeLaCookie, generaHitos, SIN_DATOS_DE_REGISTRO, type DatosDeRegistro, type Hito } from '@/lib/hitos'
import { captureRouteFailure } from '@/lib/observability'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * AW1 · Los hitos de activación del docente, parte que toca la base (064).
 *
 * LA VÁLVULA: sin la 064 (`tieneLa064()` en falso) no se marca nada y nada
 * lanza: la app anda como antes. `marcarHito` NUNCA tira: marcar un hito no
 * puede tumbar un registro, una tarea ni un pago.
 */

let confirmada = false
let sinTablaDesde = 0
let falloDesde = 0
let avisoDeAdmins = false
const RECORDAR_EL_NO_MS = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS = 10 * 1000

/** Si la 064 corrió. Recuerda el sí para siempre y el no unos 5 minutos; si la consulta falla, es «no». */
export async function tieneLa064(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  if (falloDesde && ahora - falloDesde < RECORDAR_EL_FALLO_MS) return false
  try {
    // La tabla y la columna del consentimiento: con la 064 vieja (sin columna) tampoco se marca nada.
    const filas = (await sql`
      SELECT to_regclass('hitos_docente') AS tabla,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'hitos_docente' AND column_name = 'consentimiento_meta') AS columna
    `) as { tabla: string | null; columna: boolean }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined && filas[0]?.columna === true
    sinTablaDesde = confirmada ? 0 : ahora
    falloDesde = 0
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa064', error)
    falloDesde = ahora // si la base falla, no se la insiste en cada pedido
    return false
  }
}

/**
 * BF3 · La válvula de la 067: si `hitos_docente` ya tiene `utm_content`. Sin ella
 * el hito se guarda igual, sin el anuncio. Recuerda el sí para siempre y el no
 * unos 5 minutos; si la consulta falla, es «no».
 */
let confirmada067 = false
let sinColumnaDesde = 0
export async function tieneLa067(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada067) return true
  if (sinColumnaDesde && ahora - sinColumnaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`
      SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'hitos_docente' AND column_name = 'utm_content') AS columna
    `) as { columna: boolean }[]
    confirmada067 = filas[0]?.columna === true
    sinColumnaDesde = confirmada067 ? 0 : ahora
    return confirmada067
  } catch (error) {
    // LS318b: un error de la base no es «falta la columna»: no se recuerda (antes se tomaba por un «no» de 5 minutos).
    avisarFalloDeValvula('tieneLa067', error)
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa064(): void {
  confirmada067 = false
  sinColumnaDesde = 0
  confirmada = false
  sinTablaDesde = 0
  falloDesde = 0
  avisoDeAdmins = false
}

export interface DatosDelHito {
  /** Lo que lo disparó es un dato de ejemplo (materia, grupo o alumno de ejemplo): no cuenta. */
  datoDeEjemplo?: boolean
  /** El grupo donde ocurrió: si es de ejemplo, no cuenta. */
  deGrupo?: number
  /** Cuándo ocurrió, si no es ahora (el script de reconstrucción). */
  ocurrioEl?: Date | string
  /** Sólo para `registro`: el canal y las UTM. */
  registro?: DatosDeRegistro
  /** Sólo para `registro`: aceptó las cookies de Meta. */
  consentimientoMeta?: boolean
}

/** Si el hito ya está (una consulta barata): sirve para cortar antes de los SELECT más pesados. */
export async function yaTieneElHito(userId: string, hito: Hito): Promise<boolean> {
  const filas = (await sql`SELECT 1 AS ya FROM hitos_docente WHERE user_id = ${userId} AND hito = ${hito}`) as unknown[]
  return filas.length > 0
}

/**
 * Marca un hito del docente: `INSERT … ON CONFLICT DO NOTHING`. Devuelve `true`
 * sólo si ESTA llamada lo insertó (para que AW3 mande el evento a Meta una sola
 * vez); `false` si ya estaba, si la persona no genera hitos, si falta la 064 o
 * si algo falló.
 */
export async function marcarHito(userId: string, hito: Hito, datos: DatosDelHito = {}): Promise<boolean> {
  try {
    if (!userId || !(await tieneLa064())) return false
    if (await yaTieneElHito(userId, hito)) return false
    if (!avisoDeAdmins && !process.env.ADMIN_EMAILS?.trim()) {
      avisoDeAdmins = true
      console.warn('[hitos] ADMIN_EMAILS está vacío: los admins no se excluyen de los hitos')
    }

    const [u] = (await sql`
      SELECT email, role, COALESCE(is_guest, false) AS is_guest,
        COALESCE((to_jsonb(users) ->> 'ejemplo')::boolean, false) AS ejemplo
      FROM users WHERE id = ${userId}
    `) as { email: string | null; role: string | null; is_guest: boolean; ejemplo: boolean }[]
    if (!u) return false
    let datoDeEjemplo = datos.datoDeEjemplo === true
    if (!datoDeEjemplo && datos.deGrupo !== undefined) {
      const [g] = (await sql`
        SELECT COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) AS ejemplo FROM classrooms c WHERE c.id = ${datos.deGrupo}
      `) as { ejemplo: boolean }[]
      datoDeEjemplo = g?.ejemplo === true
    }
    const puede = generaHitos(
      { esAdmin: isAdminEmail(u.email), esInvitado: u.is_guest === true, esEjemplo: u.ejemplo === true, rol: u.role, datoDeEjemplo },
      hito,
    )
    if (!puede) return false

    const r = hito === 'registro' ? (datos.registro ?? SIN_DATOS_DE_REGISTRO) : SIN_DATOS_DE_REGISTRO
    const cuando = datos.ocurrioEl ? new Date(datos.ocurrioEl).toISOString() : null
    const consintio = hito === 'registro' && datos.consentimientoMeta === true
    // BF3: con la 067, el anuncio (utm_content) va en la fila; sin ella, igual que antes.
    const conLa067 = await tieneLa067()
    const insertarConLa067 = async () =>
      (await sql`
        INSERT INTO hitos_docente (user_id, hito, ocurrio_el, canal, ref, utm_source, utm_medium, utm_campaign, utm_content, consentimiento_meta)
        VALUES (${userId}, ${hito}, COALESCE(${cuando}::timestamptz, NOW()), ${r.canal}, ${r.ref}, ${r.utmSource}, ${r.utmMedium}, ${r.utmCampaign}, ${r.utmContent}, ${consintio})
        ON CONFLICT (user_id, hito) DO NOTHING
        RETURNING hito
      `) as unknown[]
    const insertarSinLa067 = async () =>
      (await sql`
        INSERT INTO hitos_docente (user_id, hito, ocurrio_el, canal, ref, utm_source, utm_medium, utm_campaign, consentimiento_meta)
        VALUES (${userId}, ${hito}, COALESCE(${cuando}::timestamptz, NOW()), ${r.canal}, ${r.ref}, ${r.utmSource}, ${r.utmMedium}, ${r.utmCampaign}, ${consintio})
        ON CONFLICT (user_id, hito) DO NOTHING
        RETURNING hito
      `) as unknown[]
    let filas: unknown[]
    if (!conLa067) {
      filas = await insertarSinLa067()
    } else {
      try {
        filas = await insertarConLa067()
      } catch (error) {
        // Columna inexistente (42703): la 067 no está de verdad. Se olvida el sí y se reintenta sin ella.
        if ((error as { code?: string })?.code !== '42703') throw error
        confirmada067 = false
        sinColumnaDesde = Date.now()
        filas = await insertarSinLa067()
      }
    }
    return filas.length > 0
  } catch (error) {
    console.warn('[hitos] no se marcó', hito, (error as { code?: string })?.code ?? (error instanceof Error ? error.message : error))
    return false
  }
}

/**
 * Marca el hito sin bloquear la respuesta: `after()` y, fuera de un pedido, en
 * segundo plano. `alInsertar` corre solo si ESTA llamada lo insertó (AW3b: el
 * evento a Meta); nunca tira.
 */
export function marcarHitoDespues(userId: string, hito: Hito, datos?: DatosDelHito, alInsertar?: () => Promise<unknown>): void {
  const tarea = async () => {
    if (!(await marcarHito(userId, hito, datos)) || !alInsertar) return
    try {
      await alInsertar()
    } catch (error) {
      // El aviso a Meta nunca rompe nada (LS318: pero si falla, el evento de conversión se pierde sin que nadie se entere).
      captureRouteFailure(error, { endpoint: 'lib/hitos-server', operation: 'evento_del_hito' })
    }
  }
  try {
    after(tarea)
  } catch {
    void tarea()
  }
}

/** `registro`, con el canal y las UTM de la cookie de la primera visita. */
export async function marcarRegistro(userId: string, origen?: Origen | null, consentimientoMeta = false): Promise<boolean> {
  let registro = SIN_DATOS_DE_REGISTRO
  try {
    const o = origen === undefined ? leerCookieDeOrigen((await cookies()).get(COOKIE_DE_ORIGEN)?.value) : origen
    registro = datosDeRegistroDeLaCookie(o)
  } catch {
    // sin cookie legible: el hito igual se marca, sin canal
  }
  return marcarHito(userId, 'registro', { registro, consentimientoMeta })
}

/** `registro` sin bloquear el ingreso; el origen ya se leyó una vez (no se lee la cookie dentro del `after`). */
export function marcarRegistroDespues(userId: string, origen: Origen | null, consentimientoMeta = false): void {
  try {
    after(() => marcarRegistro(userId, origen, consentimientoMeta))
  } catch {
    void marcarRegistro(userId, origen, consentimientoMeta)
  }
}

/** Si la persona aceptó las cookies de Meta al registrarse. `false` sin la 064, sin fila `registro` o si algo falla. */
export async function consintioMeta(userId: string): Promise<boolean> {
  try {
    if (!userId || !(await tieneLa064())) return false
    const filas = (await sql`SELECT consentimiento_meta FROM hitos_docente WHERE user_id = ${userId} AND hito = 'registro'`) as { consentimiento_meta: boolean }[]
    return filas[0]?.consentimiento_meta === true
  } catch {
    return false
  }
}

/** Cambia el consentimiento en la fila `registro` (si el visitante después acepta o rechaza). Nunca tira. */
export async function guardarConsentimientoMeta(userId: string, valor: boolean): Promise<void> {
  try {
    if (!userId || !(await tieneLa064())) return
    await sql`UPDATE hitos_docente SET consentimiento_meta = ${valor} WHERE user_id = ${userId} AND hito = 'registro'`
  } catch (error) {
    console.warn('[hitos] no se guardó el consentimiento:', error instanceof Error ? error.message : error)
  }
}

/**
 * `activado`: el criterio de siempre (`estaActivado`) con los mismos datos que
 * /admin/embudo. Si se cumple lo marca; devuelve si lo insertó ahora.
 */
export async function evaluarActivado(docenteId: string): Promise<boolean> {
  try {
    if (!(await tieneLa064())) return false
    if (await yaTieneElHito(docenteId, 'activado')) return false // ya está: no se recalcula el criterio
    // Un admin nunca se activa: `docentesParaElCriterio` los excluye (ADMIN_EMAILS), así que `d` viene vacío.
    const [d] = await docentesParaElCriterio(docenteId)
    if (!d || !estaActivado(d)) return false
    const inserto = await marcarHito(docenteId, 'activado')
    // AW3b: la prueba activada, a Meta (solo docentes; sin variables no hace nada).
    if (inserto) await enviarEventoDeHito({ userId: docenteId, evento: 'StartTrial', hito: 'activado' })
    return inserto
  } catch (error) {
    console.warn('[hitos] no se evaluó «activado»:', error instanceof Error ? error.message : error)
    return false
  }
}

/**
 * Llegó una entrega (un intento de un alumno en una tarea): `primera_entrega`
 * del docente dueño del grupo y, si con eso se cumple el criterio, `activado`.
 * No cuenta si el grupo es de ejemplo ni si quien entrega es el propio docente.
 */
export async function marcarPorEntrega(quizAttemptId: number | string): Promise<void> {
  try {
    if (!(await tieneLa064())) return
    const [f] = (await sql`
      SELECT c.teacher_id, att.user_id,
        COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) AS grupo_de_ejemplo,
        COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) AS alumno_de_ejemplo
      FROM quiz_attempts att
      JOIN classroom_assignments a ON a.id = att.assignment_id
      JOIN classrooms c ON c.id = a.classroom_id
      LEFT JOIN users u ON u.id = att.user_id
      WHERE att.id = ${quizAttemptId}
    `) as { teacher_id: string; user_id: string; grupo_de_ejemplo: boolean; alumno_de_ejemplo: boolean }[]
    if (!f || f.teacher_id === f.user_id) return
    if (f.grupo_de_ejemplo || f.alumno_de_ejemplo) return
    await marcarHito(f.teacher_id, 'primera_entrega')
    await evaluarActivado(f.teacher_id)
  } catch (error) {
    console.warn('[hitos] no se marcó la entrega:', error instanceof Error ? error.message : error)
  }
}

/** Lo mismo, sin bloquear la respuesta. */
export function marcarPorEntregaDespues(quizAttemptId: number | string): void {
  try {
    after(() => marcarPorEntrega(quizAttemptId))
  } catch {
    void marcarPorEntrega(quizAttemptId)
  }
}
