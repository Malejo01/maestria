/**
 * EQF7 · Al terminar una tarea aprobada con un tema entero mal, la pantalla decía «Gran avance en la materia» y no lo nombraba.
 * Los temas con al menos dos preguntas y menos de la mitad bien, del que peor salió al mejor; a lo sumo dos.
 */
export function temasQueCostaron(bien: readonly { topicName?: string }[], mal: readonly { topicName?: string }[]): string[] {
  const temas = new Map<string, { bien: number; total: number }>()
  const sumar = (nombre: string | undefined, acierto: number) => {
    const tema = nombre?.trim()
    if (!tema) return
    const van = temas.get(tema) ?? { bien: 0, total: 0 }
    temas.set(tema, { bien: van.bien + acierto, total: van.total + 1 })
  }
  for (const r of bien) sumar(r.topicName, 1)
  for (const r of mal) sumar(r.topicName, 0)
  return [...temas]
    .filter(([, t]) => t.total >= 2 && t.bien / t.total < 0.5)
    .sort(([, a], [, b]) => a.bien / a.total - b.bien / b.total || b.total - a.total)
    .slice(0, 2)
    .map(([tema]) => tema)
}
