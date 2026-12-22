/**
 * EQB4.2 · En MaestrIA las respuestas cortas las corrige la IA; en Moodle, por coincidencia exacta con las aceptadas.
 * Cuenta cuántas tiene la tarea para avisarlo al exportar. Sin las preguntas cargadas, 0 (no se avisa).
 */
export function cortasQueCorrigeLaIa(tarea: { questions?: readonly { type?: string }[] | null } | null | undefined): number {
  return (tarea?.questions ?? []).filter((q) => q?.type === 'short_answer').length
}
