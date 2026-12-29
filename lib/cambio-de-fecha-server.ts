import { cambioDeFecha } from '@/lib/cambio-de-fecha'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { avisarFalloDeValvula, recordarElSi } from '@/lib/valvula-de-migracion'

const leerSiEsta = recordarElSi(async () => {
  const [f] = (await sql`
    SELECT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'classroom_assignments' AND column_name = 'cambio_el') AS esta
  `) as { esta: boolean }[]
  return f?.esta === true
})

export async function tieneLa090(): Promise<boolean> {
  try {
    return await leerSiEsta()
  } catch (error) {
    avisarFalloDeValvula('tieneLa090', error)
    return false
  }
}

/**
 * EQE6.2 · Deja anotado el cambio para la campanita del alumno. La fecha ya se guardó: si esto falla (o falta la 090), no hay aviso y
 * nada más. No lanza.
 */
export async function anotarCambioDeFecha(
  assignmentId: number,
  antes: { opens_at: Date | string | null; due_at: Date | string | null },
  despues: { opens_at: Date | string | null; due_at: Date | string | null },
): Promise<void> {
  const cambio = cambioDeFecha({ opensAt: antes.opens_at, dueAt: antes.due_at }, { opensAt: despues.opens_at, dueAt: despues.due_at })
  if (!cambio) return
  try {
    if (!(await tieneLa090())) return
    await sql`UPDATE classroom_assignments SET cambio = ${cambio}, cambio_el = NOW() WHERE id = ${assignmentId}`
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/cambio-de-fecha-server', operation: 'anotar' })
  }
}
