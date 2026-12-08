export type NivelDeAcierto = 'bien' | 'regular' | 'flojo'

/**
 * AU1: los mismos cortes que la barra de la ficha del alumno en el grupo
 * (`accuracyColorClass`: por debajo de 60 % flojo, hasta 80 % en el medio,
 * desde 80 % bien). Sin acierto o sin respuestas cuenta como flojo.
 */
export function nivelDeAcierto(bien: number, total: number): NivelDeAcierto {
  if (total <= 0) return 'flojo'
  const proporcion = bien / total
  if (proporcion < 0.6) return 'flojo'
  if (proporcion < 0.8) return 'regular'
  return 'bien'
}
