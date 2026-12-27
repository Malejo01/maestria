// L21-d (C416) · Adelanta solo `Date` a `RELOJ_DE_PRUEBA`: los timers quedan reales y el reloj sigue andando.
// Lo carga `vitest.reloj.config.ts`, no la suite de siempre.
import { afterEach, beforeEach, vi } from 'vitest'

const reloj = process.env.RELOJ_DE_PRUEBA
if (!reloj || Number.isNaN(Date.parse(reloj))) {
  throw new Error('Falta RELOJ_DE_PRUEBA (por ejemplo, RELOJ_DE_PRUEBA=2027-01-02).')
}

/** El `Date` que instaló este archivo; si el test pone su propio reloj, `Date` ya es otro y no se toca. */
let instalado: DateConstructor | null = null

function adelantar() {
  if (vi.isFakeTimers()) return
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(reloj as string), shouldAdvanceTime: true })
  instalado = globalThis.Date
}

// También al cargar: las fechas que un test arma al importarse («dentro de 5 días») tienen que salir del mismo reloj
// que después lee la pantalla. Solo en `beforeEach` daban rojos que con la fecha real de ese día no existen.
adelantar()
beforeEach(adelantar)

afterEach(() => {
  if (instalado && globalThis.Date === instalado) vi.useRealTimers()
  instalado = null
})
