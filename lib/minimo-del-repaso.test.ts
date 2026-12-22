import { describe, expect, it } from 'vitest'
import { minimoDeArmar } from './minimo-del-repaso'
import { MIN_PREGUNTAS_POR_TAREA } from './modo-y-cantidad'

describe('minimoDeArmar (CQ6 · D8)', () => {
  it('repaso con 3 pedidas y 3 llegadas: 1', () => {
    expect(minimoDeArmar({ vieneDelRepaso: true, llegaron: 3, pedidas: 3 })).toBe(1)
  })
  it('repaso con 1 pedida y 1 llegada (también el de un alumno, CO6b): 1', () => {
    expect(minimoDeArmar({ vieneDelRepaso: true, llegaron: 1, pedidas: 1 })).toBe(1)
  })
  it('repaso con 3 pedidas y 2 llegadas: 5 (no es el repaso entero)', () => {
    expect(minimoDeArmar({ vieneDelRepaso: true, llegaron: 2, pedidas: 3 })).toBe(MIN_PREGUNTAS_POR_TAREA)
    expect(MIN_PREGUNTAS_POR_TAREA).toBe(5)
  })
  it('sin repaso: 5, lleguen las que lleguen', () => {
    expect(minimoDeArmar({ vieneDelRepaso: false, llegaron: 3, pedidas: 3 })).toBe(5)
    expect(minimoDeArmar({ vieneDelRepaso: false, llegaron: 1, pedidas: 1 })).toBe(5)
    expect(minimoDeArmar({ vieneDelRepaso: false, llegaron: 0, pedidas: 0 })).toBe(5)
  })
  it('un repaso sin ninguna llegada (todavía no respondió o falló): 5', () => {
    expect(minimoDeArmar({ vieneDelRepaso: true, llegaron: 0, pedidas: 0 })).toBe(5)
    expect(minimoDeArmar({ vieneDelRepaso: true, llegaron: 0, pedidas: 2 })).toBe(5)
  })
  it('EQB3.4 · del Banco con todas las pedidas llegadas (al menos 1): 1', () => {
    expect(minimoDeArmar({ vieneDelRepaso: false, vieneDelBanco: true, llegaron: 2, pedidas: 2 })).toBe(1)
    expect(minimoDeArmar({ vieneDelRepaso: false, vieneDelBanco: true, llegaron: 1, pedidas: 1 })).toBe(1)
  })
  it('EQB3.4 · del Banco con faltantes o sin llegadas: 5', () => {
    expect(minimoDeArmar({ vieneDelRepaso: false, vieneDelBanco: true, llegaron: 2, pedidas: 3 })).toBe(5)
    expect(minimoDeArmar({ vieneDelRepaso: false, vieneDelBanco: true, llegaron: 0, pedidas: 2 })).toBe(5)
  })
  it('un repaso de 5 o más: el mínimo de siempre (con 5 llegadas no cambia nada)', () => {
    expect(minimoDeArmar({ vieneDelRepaso: true, llegaron: 5, pedidas: 5 })).toBe(1)
  })
})
