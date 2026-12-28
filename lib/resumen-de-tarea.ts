/** EQD6.1 · Cómo terminó una tarea, con las mismas reglas que la tarjeta, «Para hoy» y el informe impreso. */
export function resumenDeTarea(
  alumnos: readonly { userId: string; intentos: number; entroDespues?: boolean; porCorregir?: number }[],
  invitados: readonly { entroDespues?: boolean }[],
) {
  const entregaron = alumnos.filter((a) => a.intentos > 0).length
  // EQC8.2 · Quien llegó al grupo cuando ya había vencido no «falta».
  const faltan = alumnos.filter((a) => a.intentos === 0 && !a.entroDespues).length + invitados.filter((i) => !i.entroDespues).length
  // `porCorregir` ya viene de `pendientesDeFila`: acá solo se suma, como en el informe.
  const conPendientes = alumnos.filter((a) => (a.porCorregir ?? 0) > 0)
  const porCorregir = conPendientes.reduce((suma, a) => suma + (a.porCorregir ?? 0), 0)
  return { entregaron, faltan, porCorregir, unico: conPendientes.length === 1 ? conPendientes[0].userId : null }
}

/** Las que erró la mitad o más de quienes las respondieron. */
export function erradasPorLaMitad(preguntas: readonly { erraron: number; de: number }[]): number {
  return preguntas.filter((p) => p.de > 0 && p.erraron * 2 >= p.de).length
}
