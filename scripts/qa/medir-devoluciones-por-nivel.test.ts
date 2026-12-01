import { describe, expect, it } from 'vitest'
import { CASOS, chequear, idsDeCasos } from './medir-devoluciones-por-nivel'

describe('medir-devoluciones-por-nivel (partes puras)', () => {
  it('idsDeCasos: id fijo por posición dentro del nivel, único y sin huecos', () => {
    const ids = idsDeCasos(CASOS)
    expect(ids).toHaveLength(CASOS.length)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids[0]).toBe('primario-01')
    expect(idsDeCasos([{ nivel: 'a' }, { nivel: 'b' }, { nivel: 'a' }])).toEqual(['a-01', 'b-01', 'a-02'])
  })

  it('felicita: no se dispara dentro de otra palabra (límites con Unicode)', () => {
    const caso = CASOS[0]
    const base = (s: string) => chequear(`## 1. x\n${s}\n## 2. y\n## 3. z\n## 4. w`, caso, () => false)
    expect(base('Fue un buen trabajo del grupo.').felicita).toBe(true)
    expect(base('Una situación genialísima.').felicita).toBe(false)
    expect(base('Lo hiciste GENIAL, pero no.').felicita).toBe(true)
  })
})
