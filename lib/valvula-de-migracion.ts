import { captureRouteFailure } from '@/lib/observability'
import { errorParaLog } from '@/lib/log-seguro'

/**
 * LS318b · Las válvulas `tieneLaNNN` preguntan a la base si una migración corrió. Su pregunta va por `to_regclass` o
 * `information_schema`, que NO fallan cuando falta la tabla o la columna: devuelven vacío. Un error ahí no es «falta la
 * migración», es la base (red, timeout, conexión cortada). Qué hace cada válvula con ese error:
 *
 *  - devuelve lo mismo que antes para ESE pedido (la función queda apagada, nada se rompe);
 *  - no lo recuerda: el pedido siguiente vuelve a preguntar (salvo el recuerdo corto de 10 s que ya tenían 064, 066 y 067
 *    para no insistirle a una base caída);
 *  - lo avisa a Sentry, una vez por minuto y por válvula, sin datos: solo nombre y código (`errorParaLog`).
 *
 * Si el error es de tabla o columna que no existe (42P01, 42703), es la ausencia esperada: no se avisa.
 */
const AVISAR_CADA_MS = 60_000
const ultimoAviso = new Map<string, number>()

/** ¿El error de Postgres dice que falta una tabla o una columna? (lo que una válvula espera cuando la migración no corrió). */
export function esFaltaDeMigracion(error: unknown): boolean {
  const codigo = (error as { code?: unknown } | null)?.code
  return codigo === '42P01' || codigo === '42703'
}

/** Falta la tabla (42P01), no la columna. Para las lecturas que solo dependen de la tabla de una migración. */
export function faltaLaTabla(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === '42P01'
}

/** Avisa que la válvula `nombre` no pudo preguntar. No lanza nunca. */
export function avisarFalloDeValvula(nombre: string, error: unknown, ahora: number = Date.now()): void {
  try {
    if (esFaltaDeMigracion(error)) return
    const antes = ultimoAviso.get(nombre)
    if (antes !== undefined && ahora - antes < AVISAR_CADA_MS) return
    ultimoAviso.set(nombre, ahora)
    // Un error nuevo y limpio: el original puede arrastrar el pedido (consulta con valores, texto de la base).
    captureRouteFailure(new Error(`valvula ${nombre}: ${errorParaLog(error)}`), { endpoint: 'lib/valvula-de-migracion', operation: nombre })
  } catch {
    // avisar nunca rompe la válvula
  }
}

/** Para los tests. */
export function olvidarAvisosDeValvulas(): void {
  ultimoAviso.clear()
}

/**
 * EQB7.2 · Recuerda por proceso solo el «sí» de una comprobación de migración: una migración aplicada no se desaplica,
 * y una que falta se vuelve a mirar en cada pedido (así la válvula de «falta la migración» no cambia). Si `leer` lanza,
 * el error sube y no se recuerda nada. `olvidar()` es para los tests.
 */
export function recordarElSi(leer: () => Promise<boolean>): { (): Promise<boolean>; olvidar: () => void } {
  let confirmada = false
  const comprobar = async (): Promise<boolean> => {
    if (confirmada) return true
    const hay = await leer()
    if (hay) confirmada = true
    return hay
  }
  comprobar.olvidar = () => {
    confirmada = false
  }
  return comprobar
}
