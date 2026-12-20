import { beforeEach, describe, expect, it, vi } from 'vitest'

const llamadas: { texto: string; valores: unknown[] }[] = []
const transacciones: { texto: string; valores: unknown[] }[][] = []
const la076 = vi.hoisted(() => ({ hay: false, error: false }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => {
    if (la076.error) throw new Error('la válvula no pudo preguntar')
    return la076.hay
  },
}))
vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta = { texto: partes.join('?'), valores }
      llamadas.push(consulta)
      return Object.assign(Promise.resolve([{ id: 1 }]), consulta)
    },
    { transaction: async (consultas: { texto: string; valores: unknown[] }[]) => { transacciones.push(consultas.map((c) => ({ texto: c.texto, valores: c.valores }))); return consultas.map(() => [{ id: 1 }]) } },
  ),
}))

import { archivarMateria } from './autodidacta-server'

describe('archivarMateria (BK3)', () => {
  beforeEach(() => {
    llamadas.length = 0
    transacciones.length = 0
    la076.hay = false
    la076.error = false
  })
  it('es idempotente: el UPDATE no exige el estado de origen y sigue atado al dueño', async () => {
    expect(await archivarMateria('u1', 5, true)).toEqual({ archivada: true })
    const { texto, valores } = llamadas[0]
    expect(texto).toContain("status IN ('active', 'archived')")
    expect(texto).toContain('user_id =')
    expect(texto).toContain('personal = TRUE')
    expect(valores).toContain('archived')
  })
})

describe('archivarMateria · BZ1: archivar es salir del curso (076)', () => {
  beforeEach(() => {
    llamadas.length = 0
    transacciones.length = 0
    la076.hay = false
    la076.error = false
  })
  it('con la 076, una sola transacción suelta el curso (y apaga el consentimiento) y archiva', async () => {
    la076.hay = true
    expect(await archivarMateria('u1', 5, true)).toEqual({ archivada: true })
    expect(transacciones).toHaveLength(1)
    const [suelta, archiva] = transacciones[0]
    expect(suelta.texto).toMatch(/curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW\(\) ELSE retirado_en END/)
    expect(suelta.texto).toContain('curso_id IS NOT NULL')
    expect(suelta.texto).toContain('user_id =')
    expect(archiva.valores).toContain('archived')
  })
  it('desarchivar no toca el curso', async () => {
    la076.hay = true
    await archivarMateria('u1', 5, false)
    expect(transacciones).toHaveLength(0)
    expect(llamadas.some((c) => c.texto.includes('curso_id'))).toBe(false)
  })
  it('sin la 076, archivar es lo de siempre', async () => {
    await archivarMateria('u1', 5, true)
    expect(transacciones).toHaveLength(0)
    expect(llamadas.some((c) => c.texto.includes('curso_id'))).toBe(false)
  })
})

describe('archivarMateria · BZ1 A1: la válvula que no puede preguntar no archiva sin soltar el curso', () => {
  it('propaga el error y no escribe', async () => {
    llamadas.length = 0
    transacciones.length = 0
    la076.error = true
    await expect(archivarMateria('u1', 5, true)).rejects.toThrow()
    expect(llamadas).toHaveLength(0)
    expect(transacciones).toHaveLength(0)
    la076.error = false
  })
})
