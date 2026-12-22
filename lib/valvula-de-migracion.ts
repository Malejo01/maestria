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
 * Registro de lo que recuerda cada `recordarElSi`, en `globalThis` para que `tests/setup-vitest.ts` lo vacíe antes de cada test
 * sin importar este módulo (importarlo antes de los `vi.mock` de cada archivo rompería sus simulacros). Sobrevive a `vi.resetModules()`.
 */
const CLAVE_REGISTRO = Symbol.for('maestria.olvidarLoRecordado')
function registro(): Set<() => void> {
  const g = globalThis as unknown as Record<symbol, Set<() => void> | undefined>
  return (g[CLAVE_REGISTRO] ??= new Set())
}

/** Para los tests: vacía todo lo que recordó cada `recordarElSi` en este proceso. */
export function olvidarTodoLoRecordado(): void {
  for (const olvidar of registro()) olvidar()
}

/**
 * EQB7.2 · Recuerda por proceso solo el «sí» de una comprobación de migración: una migración aplicada no se desaplica,
 * y una que falta se vuelve a mirar en cada pedido (así la válvula de «falta la migración» no cambia). `leer` conserva su
 * manejo de errores: si lanza, el error sube como antes y no se recuerda nada. Dos llamadas simultáneas comparten una sola
 * consulta; la pendiente se suelta al terminar, así que nunca queda guardado un rechazo ni un «no».
 * `olvidar()` es para los tests.
 */
export function recordarElSi(leer: () => Promise<boolean>): { (): Promise<boolean>; olvidar: () => void } {
  let confirmada = false
  let enVuelo: Promise<boolean> | null = null
  const comprobar = (): Promise<boolean> => {
    if (confirmada) return Promise.resolve(true)
    if (enVuelo) return enVuelo
    const pendiente = (async () => {
      try {
        const hay = await leer()
        if (hay) confirmada = true
        return hay
      } finally {
        enVuelo = null
      }
    })()
    enVuelo = pendiente
    return pendiente
  }
  comprobar.olvidar = () => {
    confirmada = false
    enVuelo = null
  }
  registro().add(comprobar.olvidar)
  return comprobar
}
