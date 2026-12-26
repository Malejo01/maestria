import { MIN_PREGUNTAS_POR_TAREA } from '@/lib/modo-y-cantidad'

/**
 * CQ6 · (D8) El mínimo de preguntas de la tarea que se está armando. Con el repaso de «Las que más erraron» que llegó entero
 * (todas las pedidas, y al menos una) alcanza con 1 y la IA no completa nada; cualquier otra tarea sigue pidiendo
 * `MIN_PREGUNTAS_POR_TAREA`. Si llegaron menos de las pedidas no es el repaso entero y vale el mínimo de siempre.
 * EQB3.4 · Lo mismo vale para «Armar tarea con estas» del Banco (`vieneDelBanco`): si llegaron todas las pedidas, alcanza con 1.
 * Pura. El mínimo vive solo en el cliente: el servidor no tiene ninguno.
 */
export function minimoDeArmar({ vieneDelRepaso, vieneDelBanco = false, llegaron, pedidas }: { vieneDelRepaso: boolean; vieneDelBanco?: boolean; llegaron: number; pedidas: number }): number {
  return (vieneDelRepaso || vieneDelBanco) && llegaron >= 1 && llegaron === pedidas ? 1 : MIN_PREGUNTAS_POR_TAREA
}
