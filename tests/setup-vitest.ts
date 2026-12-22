import { appendFileSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, expect, vi } from 'vitest'
import { esAvisoDeReactProhibido, esExcepcion } from './lib/avisos-de-react'
import { crearDetector } from './lib/colas-once'

// Loop del 10/12: con agentes y el dev server corriendo, la suite completa tarda el triple
// y los `findBy*`/`waitFor` de Testing Library (1 s por defecto) vencían sin que nada
// estuviera mal: share-quiz-dialog, trabajo-practico. 5 s alcanza y no tapa un bug real,
// porque una espera que nunca se cumple igual falla.
//
// LS478 · Solo en los archivos con DOM (`// @vitest-environment jsdom`): los ~775 de lógica pura corren en `node`, no usan Testing
// Library y no tienen por qué cargarla antes de cada archivo.
// (En un `beforeAll` y no con `await` suelto: tsc compila tests/ con un target sin top-level await.)
beforeAll(async () => {
  if (typeof document === 'undefined') return
  const { configure } = await import('@testing-library/dom')
  configure({ asyncUtilTimeout: 5_000 })
})

// EQB7.2 · Lo que las comprobaciones de migración recuerdan por proceso (`recordarElSi`) no pasa de un test al siguiente.
// El registro vive en globalThis: no se importa lib/valvula-de-migracion acá (arrastraría observability antes de los vi.mock).
beforeEach(() => {
  const olvidar = (globalThis as unknown as Record<symbol, Set<() => void> | undefined>)[Symbol.for('maestria.olvidarLoRecordado')]
  if (olvidar) for (const f of olvidar) f()
})

// LS486 · Los avisos de React que son bugs reales de la pantalla (no del test) hacen fallar el test que los provoca.
// Se arma UNA vez por archivo y se vacía en cada test; no se restauran espías ajenos (nada de `vi.restoreAllMocks()` global).
const registro: string[] = []
beforeAll(() => {
  const original = console.error
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const texto = args.map((a) => (typeof a === 'string' ? a : '')).join(' ')
    const tipo = esAvisoDeReactProhibido(texto)
    if (tipo) registro.push(`${tipo}: ${texto.split('\n')[0].slice(0, 200)}`)
    return original.apply(console, args as [])
  })
})
afterEach(() => {
  if (registro.length === 0) return
  const archivo = expect.getState().testPath ?? ''
  const copia = [...new Set(registro)]
  registro.length = 0
  if (process.env.AVISOS_DE_REACT_LOG) {
    appendFileSync(process.env.AVISOS_DE_REACT_LOG, copia.map((c) => `${archivo.split(/[\\/]/).slice(-3).join('/')}\t${c}`).join('\n') + '\n')
    return
  }
  if (!esExcepcion(archivo)) throw new Error(`Aviso de React (LS486): arreglá la causa en el componente.\n${copia.join('\n')}`)
})

// CN5 · Detector a pedido de colas `*Once` sin usar (tests/lib/colas-once.ts). Sin la variable no envuelve ni anota nada.
if (process.env.COLAS_ONCE_LOG) {
  const detector = crearDetector(vi)
  afterEach(() => {
    const pendientes = detector.pendientes()
    if (pendientes.length === 0) return
    const archivo = (expect.getState().testPath ?? '').split(/[\\/]/).slice(-3).join('/')
    const test = expect.getState().currentTestName ?? ''
    appendFileSync(
      process.env.COLAS_ONCE_LOG as string,
      pendientes.map((p) => `${archivo}\t${test}\t${p.nombre}\t${p.cuantos}\t${p.origen}`).join('\n') + '\n',
    )
  })
}
