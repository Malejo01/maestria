/**
 * BB1 · El verificador (AS0) para una pregunta EXTRAÍDA de un examen viejo.
 *
 * Las preguntas que genera la app traen siempre una explicación; las de un examen
 * de la profe casi nunca (un examen trae las respuestas, no el porqué). El
 * verificador hace dos cosas: resolver a ciegas y chequear que «la explicación
 * sostiene la clave». Con la explicación vacía, la segunda no tiene nada que
 * evaluar y el modelo contesta que no sostiene nada: todas las preguntas salían
 * `mal` aunque la clave estuviera bien (medición del 07/12: ok 0, mal 13 de 13).
 *
 * Acá se normaliza a la forma de las generadas SIN tocar `verificarPregunta`: sin
 * explicación, la comprobación de coherencia se da por no aplicable (no se llama al
 * modelo, y se ahorra esa llamada) y decide sólo la resolución a ciegas. Con
 * explicación, funciona igual que siempre.
 */
import { llamadaConModelo, verificarPregunta, type Llamar, type OpcionesDeVerificacion, type ResultadoDeVerificacion } from '@/lib/verificar-pregunta'

export const MOTIVO_SIN_EXPLICACION = 'sin explicación: no se evalúa la coherencia'

export const tieneExplicacion = (pregunta: { explanation?: unknown }): boolean => typeof pregunta.explanation === 'string' && pregunta.explanation.trim() !== ''

/** Una llamada que no consulta la coherencia (la da por buena) y deja pasar la resolución a ciegas. */
export function sinCoherencia(llamar: Llamar): Llamar {
  return async (pedido) => (pedido.tarea === 'coherencia' ? { objeto: { sostiene: true, motivo: MOTIVO_SIN_EXPLICACION } } : llamar(pedido))
}

export async function verificarExtraida(pregunta: Record<string, unknown>, opciones: OpcionesDeVerificacion = {}): Promise<ResultadoDeVerificacion> {
  if (tieneExplicacion(pregunta)) return verificarPregunta(pregunta, opciones)
  const llamar = opciones.llamar ?? (opciones.modelo ? llamadaConModelo(opciones.modelo, opciones.esfuerzo) : null)
  if (!llamar) return verificarPregunta(pregunta, opciones)
  return verificarPregunta(pregunta, { ...opciones, llamar: sinCoherencia(llamar) })
}
