import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, readUsageWindow } = vi.hoisted(() => ({ sqlMock: vi.fn(), readUsageWindow: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/ai-usage', () => ({ readUsageWindow }))

import {
  fijarPracticaDeInvitados,
  gruposConPracticaApagada,
  gruposDelInvitado,
  olvidarLa055,
  practicaDeInvitadosDelGrupo,
  practicasQueQuedanAlInvitado,
  tieneLa055,
} from './practica-invitado-server'

/** sql`...` es una tagged template: se distingue la consulta por su texto. */
const consulta = (strings: TemplateStringsArray) => strings.join('?')

function baseCon(opciones: { columna: boolean; filas?: Record<string, unknown>[] }) {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
    const texto = consulta(strings)
    if (texto.includes('information_schema.columns')) return [{ existe: opciones.columna }]
    return opciones.filas ?? []
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa055()
})

describe('AG8 · la válvula de la 055', () => {
  it('sin la columna: tieneLa055 es falso, la opción no está y nada se escribe', async () => {
    baseCon({ columna: false })
    expect(await tieneLa055()).toBe(false)
    expect(await practicaDeInvitadosDelGrupo(4)).toBeNull()
    expect(await fijarPracticaDeInvitados(4, 'doc', false)).toBe(false)
    expect(await gruposConPracticaApagada('guest_ana')).toEqual([])
    // Ni una sola consulta de escritura ni de la columna nueva.
    const textos = sqlMock.mock.calls.map((c) => consulta(c[0] as TemplateStringsArray))
    expect(textos.some((t) => t.includes('UPDATE'))).toBe(false)
  })

  it('sin la columna, los grupos del invitado quedan con la práctica prendida aunque la fila diga otra cosa', async () => {
    baseCon({ columna: false, filas: [{ teacher_program_id: 7, status: 'open', units: [], practica_invitados: false }] })
    const grupos = await gruposDelInvitado('guest_ana')
    expect(grupos).toHaveLength(1)
    expect(grupos[0].practicaInvitados).toBe(true)
  })

  it('con la columna: respeta el apagado de la fila y el resto queda prendido', async () => {
    baseCon({
      columna: true,
      filas: [
        { teacher_program_id: 7, status: 'open', units: [], practica_invitados: false },
        { teacher_program_id: 8, status: 'open', units: [], practica_invitados: true },
        { teacher_program_id: 9, status: 'closed', units: [{ topics: [] }], practica_invitados: null },
      ],
    })
    const grupos = await gruposDelInvitado('guest_ana')
    expect(grupos.map((g) => g.practicaInvitados)).toEqual([false, true, true])
    expect(grupos.map((g) => g.abierto)).toEqual([true, true, false])
  })

  it('con la columna: lee y escribe la opción del grupo; sólo el dueño la cambia', async () => {
    baseCon({ columna: true, filas: [{ practica_invitados: false, id: 4 }] })
    expect(await tieneLa055()).toBe(true)
    expect(await practicaDeInvitadosDelGrupo(4)).toBe(false)
    expect(await fijarPracticaDeInvitados(4, 'doc', true)).toBe(true)
    const escritura = sqlMock.mock.calls.map((c) => consulta(c[0] as TemplateStringsArray)).find((t) => t.includes('UPDATE'))
    expect(escritura).toContain('teacher_id')
    baseCon({ columna: true, filas: [] })
    expect(await fijarPracticaDeInvitados(4, 'otro-docente', true)).toBe(false)
  })
})

describe('AG8 · cuántas le quedan al invitado', () => {
  it('descuenta lo usado en el día del tope de 3', async () => {
    readUsageWindow.mockResolvedValue({ usedInDay: 1, usedInHour: 1, oldestInDay: null, oldestInHour: null })
    expect(await practicasQueQuedanAlInvitado('guest_ana')).toBe(2)
    expect(readUsageWindow).toHaveBeenCalledWith('guest_ana', 'quiz_generation')
    readUsageWindow.mockResolvedValue({ usedInDay: 5, usedInHour: 3, oldestInDay: null, oldestInHour: null })
    expect(await practicasQueQuedanAlInvitado('guest_ana')).toBe(0)
  })

  it('si no se puede leer, no inventa un número menor: muestra el tope (el servidor corta igual)', async () => {
    readUsageWindow.mockRejectedValue(new Error('db'))
    expect(await practicasQueQuedanAlInvitado('guest_ana')).toBe(3)
  })
})
