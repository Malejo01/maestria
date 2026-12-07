import { invitacionesSinUsarDelDocente, leerExamenesCercanos } from '@/lib/alumnos-docente-server'
import type { InvitacionCruda } from '@/lib/alumnos-docente'
import { avisosDeExamenCerca, avisosDeInvitadosSinEntrar, type AlumnoParaExamen } from '@/lib/avisos-ay'
import type { Aviso, Lectura } from '@/lib/avisos/tipos'
import { urlDelSitio } from '@/lib/sitio'

/**
 * AY2 y AY3 · Los avisos de seguimiento, de lo que ya hay en la base y al leer
 * la campanita (sin cron, sin migración). Las invitaciones se leen una sola vez
 * y sirven a las dos fuentes. Cada fuente falla por su lado: si una lectura
 * rompe, la campanita sigue con el resto. La lectura se recuerda 60 segundos
 * por docente (abrir la campanita seguido no repite las consultas).
 */

const RECORDAR_MS = 60_000
const MAX_DOCENTES_RECORDADOS = 200

interface Leido {
  hasta: number
  invitaciones: InvitacionCruda[] | null
  examenes: AlumnoParaExamen[] | null
}
const recordado = new Map<string, Leido>()

/** Para los tests. */
export function olvidarLoLeidoDeSeguimiento(): void {
  recordado.clear()
}

async function leer(docenteId: string, ahora: Date): Promise<Leido> {
  const t = ahora.getTime()
  const guardado = recordado.get(docenteId)
  if (guardado && t < guardado.hasta && t >= guardado.hasta - RECORDAR_MS) return guardado

  const avisar = (que: string) => (error: unknown) => {
    console.warn(`[avisos] no se leyeron ${que}:`, error instanceof Error ? error.message : 'error')
    return null
  }
  const invitaciones = await invitacionesSinUsarDelDocente(docenteId).catch(avisar('los invitados sin entrar'))
  const examenes = await leerExamenesCercanos(docenteId, ahora, 7, invitaciones ?? undefined).catch(avisar('los exámenes cercanos'))
  const leido: Leido = { hasta: t + RECORDAR_MS, invitaciones, examenes }
  // Lo que falló no se recuerda: se reintenta en la próxima lectura.
  if (invitaciones && examenes) {
    if (recordado.size >= MAX_DOCENTES_RECORDADOS) recordado.delete(recordado.keys().next().value as string)
    recordado.set(docenteId, leido)
  }
  return leido
}

export async function avisosDeSeguimiento(docenteId: string, lectura: Lectura, ahora: Date = new Date()): Promise<Aviso[]> {
  const { invitaciones, examenes } = await leer(docenteId, ahora)
  const deInvitados = invitaciones
    ? avisosDeInvitadosSinEntrar(
        invitaciones.map((f) => ({ id: f.id, nombre: f.nombre, grupoNombre: f.grupoNombre, codigo: f.codigo, creadaEl: f.creadaEl })),
        ahora,
        lectura,
        urlDelSitio(),
      )
    : []
  const deExamenes = examenes ? avisosDeExamenCerca(examenes, ahora, lectura) : []
  return [...deInvitados, ...deExamenes]
}
