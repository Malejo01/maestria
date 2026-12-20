// CN5 · Detector a pedido de las colas `*Once` que sobreviven a `vi.clearAllMocks()`.
// `mockClear` vacía llamadas y resultados pero NO `onceMockImplementations`; solo `mockReset` lo hace.
// Envuelve `vi.fn` y `vi.spyOn`: cada mock nuevo cuenta sus `*Once` pendientes (todas pasan por
// `mockImplementationOnce`), el contador baja al consumirse y vuelve a 0 con `mockReset`.
// Solo se instala desde tests/setup-vitest.ts con `COLAS_ONCE_LOG`; sin eso no existe.

type Mock = {
  mockImplementationOnce: (fn: (...a: unknown[]) => unknown) => unknown
  mockReset: () => unknown
  getMockName?: () => string
}
type ViLike = { fn: (...a: never[]) => unknown; spyOn: (...a: never[]) => unknown }

export type Pendiente = { nombre: string; origen: string; cuantos: number }

export function crearDetector(vi: ViLike) {
  const conteo = new Map<Mock, { cuantos: number; origen: string }>()
  const marcados = new WeakSet<object>()
  const fnOriginal = vi.fn
  const spyOriginal = vi.spyOn

  function origenDeLaLlamada(): string {
    const lineas = (new Error().stack ?? '').split('\n').slice(1)
    const propia = lineas.find((l) => !/colas-once|setup-vitest|node_modules/.test(l))
    return (propia ?? '').trim().replace(/^at /, '').slice(0, 160)
  }

  function marcar<T>(mock: T): T {
    const m = mock as unknown as Mock
    if (!m || typeof m.mockImplementationOnce !== 'function' || marcados.has(m)) return mock
    marcados.add(m)
    const entrada = { cuantos: 0, origen: origenDeLaLlamada() }
    conteo.set(m, entrada)
    const once = m.mockImplementationOnce.bind(m)
    const reset = m.mockReset.bind(m)
    m.mockImplementationOnce = (fn) => {
      entrada.cuantos++
      let consumida = false
      return once(function (this: unknown, ...args: unknown[]) {
        if (!consumida) {
          consumida = true
          entrada.cuantos = Math.max(0, entrada.cuantos - 1)
        }
        return new.target ? Reflect.construct(fn, args, new.target) : fn.apply(this, args)
      })
    }
    m.mockReset = () => {
      entrada.cuantos = 0
      return reset()
    }
    return mock
  }

  vi.fn = ((...a: never[]) => marcar((fnOriginal as (...x: never[]) => unknown)(...a))) as typeof vi.fn
  vi.spyOn = ((...a: never[]) => marcar((spyOriginal as (...x: never[]) => unknown)(...a))) as typeof vi.spyOn

  return {
    pendientes(): Pendiente[] {
      const salida: Pendiente[] = []
      for (const [m, { cuantos, origen }] of conteo) {
        if (cuantos > 0) salida.push({ nombre: m.getMockName?.() ?? 'vi.fn()', origen, cuantos })
      }
      return salida
    },
    restaurar() {
      vi.fn = fnOriginal
      vi.spyOn = spyOriginal
    },
  }
}
