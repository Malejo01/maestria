import { viewerIdConocido } from './viewer-cliente'

/**
 * AO1 · El latido del alumno: un aviso liviano al abrir cada pregunta y al
 * responderla, para que su docente lo vea en vivo (POST /api/student/en-vivo).
 *
 * No cambia nada de lo que ve o hace el alumno: se manda y se olvida. Si falla
 * (sin red, sin la migración 060, límite de frecuencia), no pasa nada.
 */
export function enviarLatido(assignmentId: number | undefined, questionId: string, evento: 'abre' | 'responde', seleccion?: unknown, duenio?: string): void {
  if (!assignmentId || typeof fetch !== 'function') return
  try {
    void fetch('/api/student/en-vivo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // EQC6.1 · `duenio`: de quién es la pantalla; el de la tarea y, sin él, el que recuerda la pestaña.
      body: JSON.stringify({ assignmentId, questionId, evento, duenio: duenio ?? viewerIdConocido() ?? undefined, ...(evento === 'responde' ? { seleccion } : {}) }),
      keepalive: true,
    }).catch(() => undefined)
  } catch {
    // Nada que hacer: el latido es un extra.
  }
}
