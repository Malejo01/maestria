import { consintioMeta } from '@/lib/hitos-valvulas'
import { sql } from '@/lib/db'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { enviarEventoMeta, type EventoMeta } from '@/lib/meta-capi'

/**
 * AW3b · Conecta los hitos del docente con la API de conversiones de Meta.
 *
 * Reglas: solo docentes (nunca alumnos, invitados ni admins); sin
 * `META_PIXEL_ID` y `META_CAPI_TOKEN` no hace ni una consulta; nunca tira.
 * Se llama desde `after()` o desde código que ya corre después de responder.
 */

export function capiPrendida(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.META_PIXEL_ID?.trim() && env.META_CAPI_TOKEN?.trim())
}

export interface PedidoDeHito {
  userId: string
  evento: EventoMeta
  /** El hito de `hitos_docente`: arma el `event_id` (`<hito>-<userId>`). */
  hito: string
  valor?: number
  moneda?: string
  /** Mandarlo solo si la fila de ese hito existe (el registro: no se manda antes de que quede anotado). */
  exigirFila?: boolean
}

export async function enviarEventoDeHito(p: PedidoDeHito): Promise<void> {
  try {
    if (!capiPrendida() || !p.userId) return
    // Respeta el rechazo de cookies: solo si al registrarse (o después) aceptó.
    if (!(await consintioMeta(p.userId))) return
    const [u] = (await sql`
      SELECT email, role, COALESCE(is_guest, false) AS is_guest FROM users WHERE id = ${p.userId}
    `) as { email: string | null; role: string | null; is_guest: boolean }[]
    if (!u?.email || u.role !== 'DOCENTE' || u.is_guest || isAdminEmail(u.email)) return
    if (p.exigirFila) {
      const filas = (await sql`SELECT 1 AS ya FROM hitos_docente WHERE user_id = ${p.userId} AND hito = ${p.hito}`) as unknown[]
      if (filas.length === 0) return
    }
    await enviarEventoMeta({ evento: p.evento, email: u.email, userId: p.userId, hito: p.hito, valor: p.valor, moneda: p.moneda })
  } catch (error) {
    console.warn('[meta-capi] no se envió', p.evento, error instanceof Error ? error.name : 'error')
  }
}
