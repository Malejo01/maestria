import { sql } from '@/lib/db'
import type { TipoDeMail } from '@/lib/email/tipos'

/**
 * Tanda AI · AI1: el registro de envíos (`mails_enviados`, migración 054).
 *
 * UNIQUE(user_id, tipo, clave) hace idempotente cada envío: se RESERVA la fila
 * antes de llamar a Resend. Una fila 'enviado' nunca se vuelve a reservar; una
 * que Resend rechazó de verdad (motivo 'resend_<estado>') sí puede reintentarse;
 * una 'enviando' sólo si quedó colgada más de 10 minutos (Resend recibe la
 * misma Idempotency-Key, así que si ya la había aceptado no duplica). Un
 * 'error_interno' NO se reintenta solo: no se sabe si Resend llegó a mandarlo.
 */

export const MOTIVO_ENVIANDO = 'enviando'

/** Devuelve el id de la reserva, o null si ese envío ya estaba hecho o en curso. */
export async function reservarEnvio(userId: string, tipo: TipoDeMail | 'alerta_gasto' | 'materia_publicada', clave: string): Promise<number | null> {
  const filas = (await sql`
    INSERT INTO mails_enviados (user_id, tipo, clave, estado, motivo)
    VALUES (${userId}, ${tipo}, ${clave}, 'error', ${MOTIVO_ENVIANDO})
    ON CONFLICT (user_id, tipo, clave) DO UPDATE
      SET estado = 'error', motivo = ${MOTIVO_ENVIANDO}, creado_el = NOW()
      WHERE mails_enviados.estado = 'error'
        AND (mails_enviados.motivo LIKE 'resend\\_%' OR (mails_enviados.motivo = ${MOTIVO_ENVIANDO} AND mails_enviados.creado_el < NOW() - INTERVAL '10 minutes'))
    RETURNING id
  `) as { id: number }[]
  return filas[0]?.id ?? null
}

export async function cerrarEnvio(
  id: number,
  resultado: { estado: 'enviado' | 'error'; resendId?: string | null; motivo?: string | null },
): Promise<void> {
  await sql`
    UPDATE mails_enviados
    SET estado = ${resultado.estado}, resend_id = ${resultado.resendId ?? null}, motivo = ${resultado.motivo ?? null}
    WHERE id = ${id}
  `
}
