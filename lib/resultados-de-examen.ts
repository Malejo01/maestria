import { ultimoTurnoTerminado, type TurnoDelCalendario } from '@/lib/instituciones-calendario'

/**
 * COM6a · «¿Cómo te fue en la mesa?»: lo que se guarda es cuál de los tres botones tocó la persona. Sin texto libre y sin nota.
 * La parte pura (sin base): los valores, la validación del pedido y el turno de una cuenta.
 */
export const RESULTADOS_DE_EXAMEN = ['aprobe', 'no_aprobe', 'no_rendi'] as const
export type ResultadoDeExamen = (typeof RESULTADOS_DE_EXAMEN)[number]

export function esResultadoDeExamen(valor: unknown): valor is ResultadoDeExamen {
  return typeof valor === 'string' && (RESULTADOS_DE_EXAMEN as readonly string[]).includes(valor)
}

/** El único campo que se lee del pedido es `resultado`: cualquier otro (texto, nota) se ignora. Inválido: null. */
export function resultadoDeExamenValido(cuerpo: unknown): ResultadoDeExamen | null {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return null
  const r = (cuerpo as { resultado?: unknown }).resultado
  return esResultadoDeExamen(r) ? r : null
}

/** Para una cuenta, el turno es la fecha del examen de la materia (AAAA-MM-DD); sin fecha, el día de hoy (AAAA-MM-DD, Argentina). */
export function turnoDeUnaCuenta(fechaExamen: string | null, hoy: string): string {
  return fechaExamen ? fechaExamen.slice(0, 10) : hoy
}

/**
 * COM6b · ¿Hay que preguntarle «¿Cómo te fue?» a quien usa una materia del portal? El disparador es el calendario del instituto: desde
 * el día después del `hasta` de la última mesa terminada, si la materia se usó hasta ese `hasta` (hay un primer resultado de ese día o
 * anterior) y todavía no contestó esa mesa. El turno de la fila es el nombre de la mesa. Puro: `hoy` y `primerUso` son «AAAA-MM-DD».
 */
export function turnoPendienteDelPortal(entrada: {
  calendario: readonly TurnoDelCalendario[]
  hoy: string
  primerUso: string | null
  contestados: readonly string[]
}): { turno: string } | null {
  const mesa = ultimoTurnoTerminado(entrada.calendario, 'mesa', entrada.hoy)
  if (!mesa || !entrada.primerUso || entrada.primerUso > mesa.hasta) return null
  return entrada.contestados.includes(mesa.nombre) ? null : { turno: mesa.nombre }
}
