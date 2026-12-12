import { sql } from '@/lib/db'
import { PREFERENCIAS_POR_DEFECTO, type Preferencia, type Preferencias } from '@/lib/email/tipos'
import type { TipoDeBaja } from '@/lib/email/baja'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * Tanda AI · AI1: preferencias de mail del docente (`mails_preferencias`,
 * migración 054) y la válvula `tieneLa054()`.
 *
 * Sin fila = todo activado. Desactivar un mail NO toca la campanita
 * (`avisos_guardados`): son dos canales distintos.
 */

type Fila = Record<string, unknown>

let confirmada = false

/** Si están las dos tablas de la 054. Recuerda sólo el sí (el no puede cambiar al correr la migración). */
export async function tieneLa054(): Promise<boolean> {
  if (confirmada) return true
  try {
    const filas = (await sql`
      SELECT to_regclass('mails_preferencias') AS preferencias, to_regclass('mails_enviados') AS enviados
    `) as Fila[]
    confirmada = Boolean(filas[0]?.preferencias) && Boolean(filas[0]?.enviados)
  } catch (error) {
    avisarFalloDeValvula('tieneLa054', error)
    confirmada = false
  }
  return confirmada
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa054(): void {
  confirmada = false
}

function aPreferencias(fila: Fila | undefined): Preferencias {
  if (!fila) return { ...PREFERENCIAS_POR_DEFECTO }
  const baja = fila.baja_total_el
  return {
    bienvenida: fila.bienvenida !== false,
    semanal: fila.semanal !== false,
    practico: fila.practico !== false,
    bajaTotalEl: baja ? new Date(baja as string | Date).toISOString() : null,
  }
}

/** Lo que el docente tiene elegido. Sin fila, todo activado. */
export async function leerPreferencias(userId: string): Promise<Preferencias> {
  const filas = (await sql`
    SELECT bienvenida, semanal, practico, baja_total_el FROM mails_preferencias WHERE user_id = ${userId} LIMIT 1
  `) as Fila[]
  return aPreferencias(filas[0])
}

export type Cambios = Partial<Record<Preferencia, boolean>>

/**
 * Guarda los interruptores que vienen. Prender cualquiera levanta la baja
 * total: si volvió a elegir un mail, quiere recibirlo.
 */
export async function guardarPreferencias(userId: string, cambios: Cambios): Promise<Preferencias> {
  const b = cambios.bienvenida ?? null
  const s = cambios.semanal ?? null
  const p = cambios.practico ?? null
  const filas = (await sql`
    INSERT INTO mails_preferencias (user_id, bienvenida, semanal, practico, baja_total_el, actualizado_el)
    VALUES (${userId}, COALESCE(${b}::boolean, true), COALESCE(${s}::boolean, true), COALESCE(${p}::boolean, true), NULL, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      bienvenida = COALESCE(${b}::boolean, mails_preferencias.bienvenida),
      semanal = COALESCE(${s}::boolean, mails_preferencias.semanal),
      practico = COALESCE(${p}::boolean, mails_preferencias.practico),
      baja_total_el = CASE WHEN (${b}::boolean IS TRUE OR ${s}::boolean IS TRUE OR ${p}::boolean IS TRUE) THEN NULL ELSE mails_preferencias.baja_total_el END,
      actualizado_el = NOW()
    RETURNING bienvenida, semanal, practico, baja_total_el
  `) as Fila[]
  return aPreferencias(filas[0])
}

/** La baja por link: apaga SOLO ese tipo, o todo si el tipo es 'todo'. */
export async function aplicarBaja(userId: string, tipo: TipoDeBaja): Promise<void> {
  if (tipo === 'todo') {
    await sql`
      INSERT INTO mails_preferencias (user_id, baja_total_el, actualizado_el) VALUES (${userId}, NOW(), NOW())
      ON CONFLICT (user_id) DO UPDATE SET baja_total_el = NOW(), actualizado_el = NOW()
    `
    return
  }
  if (tipo === 'bienvenida') {
    await sql`
      INSERT INTO mails_preferencias (user_id, bienvenida, actualizado_el) VALUES (${userId}, false, NOW())
      ON CONFLICT (user_id) DO UPDATE SET bienvenida = false, actualizado_el = NOW()
    `
  } else if (tipo === 'semanal') {
    await sql`
      INSERT INTO mails_preferencias (user_id, semanal, actualizado_el) VALUES (${userId}, false, NOW())
      ON CONFLICT (user_id) DO UPDATE SET semanal = false, actualizado_el = NOW()
    `
  } else {
    await sql`
      INSERT INTO mails_preferencias (user_id, practico, actualizado_el) VALUES (${userId}, false, NOW())
      ON CONFLICT (user_id) DO UPDATE SET practico = false, actualizado_el = NOW()
    `
  }
}

/** «Volver a recibirlos»: deshace la baja de ese tipo (o la baja total). */
export async function revertirBaja(userId: string, tipo: TipoDeBaja): Promise<void> {
  if (tipo === 'todo') {
    await sql`UPDATE mails_preferencias SET baja_total_el = NULL, actualizado_el = NOW() WHERE user_id = ${userId}`
    return
  }
  await guardarPreferencias(userId, { [tipo]: true })
}

/** Si el docente tiene un email verificado (el de Google o el que confirmó con código), para avisárselo en /cuenta/avisos. */
export async function tieneEmailVerificado(userId: string): Promise<boolean> {
  const filas = (await sql`
    SELECT (u.email IS NOT NULL AND lower(u.email) NOT LIKE '%.invalid'
            AND (u.email_verified IS NOT NULL OR EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = u.id AND a.provider = 'google'))) AS ok
    FROM users u WHERE u.id = ${userId} LIMIT 1
  `) as Fila[]
  return filas[0]?.ok === true
}
