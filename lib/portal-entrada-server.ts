/**
 * BV4 · Entrar al portal de un instituto sin cuenta: el alta de un invitado SIN grupo.
 *
 * Mismo molde que `/api/classrooms/join` (`crearInvitadoEnGrupo`): una fila de `users` con `is_guest = true` y la cookie firmada
 * (`lib/guest-session.ts`); acá no hay membresía de grupo. El tope de altas es por IP (`reglaDeTope`, grupo `portal-entrar`, 150
 * por hora, COM1a) y, como techo de costo, el presupuesto diario de invitados que ya rige la IA.
 */
import { sql } from '@/lib/db'

/** Largo máximo del nombre, el mismo de la entrada a un grupo. */
export const LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA = 80

/** Crea el invitado del portal. El id lo genera quien llama (`newGuestId`) para poder firmar la cookie con él. */
export async function crearInvitadoDelPortal(guestId: string, nombre: string): Promise<void> {
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
    VALUES (${guestId}, NULL, ${nombre}, 'ALUMNO', true, true, NOW(), NOW())
  `
}
