import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CC2 · POST /api/autodidacta/[id]/resultados: solo temas del temario y totales con techo. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({
  units: [] as unknown,
  guardado: [] as unknown[],
  viewer: { id: 'cuenta-1', isGuest: false } as { id: string; isGuest: boolean },
  captura: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: async (v: unknown) => ({ viewer: v, portal: null }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?')
    if (texto.includes('INSERT')) {
      m.guardado.push(JSON.parse(String(valores[2])))
      return [{ id: 1 }]
    }
    return [{ units: m.units }]
  },
}))

import { POST } from './route'
import { TOTAL_MAXIMO_POR_ENVIO, TOTAL_MAXIMO_POR_TEMA } from '@/lib/autodidacta'

const temario = (...temas: string[]) => [{ id: 'u1', name: 'Unidad 1', topics: temas.map((name, i) => ({ id: `t${i}`, name })) }]
const pedir = (porTema: unknown[], tipo = 'practica') =>
  POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ tipo, porTema }) }), { params: Promise.resolve({ id: '7' }) })

beforeEach(() => {
  m.guardado.length = 0
  m.captura.mockClear()
  m.viewer = { id: 'cuenta-1', isGuest: false }
  m.units = temario('Fracciones', 'Ecuaciones de primer grado')
})

describe('CC2 · resultados de «Me preparo solo»', () => {
  it('descarta el tema ajeno y guarda el resto', async () => {
    const res = await pedir([{ tema: 'Fracciones', correctas: 2, total: 3 }, { tema: 'Tema inventado', correctas: 5, total: 5 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Fracciones', correctas: 2, total: 3 }]])
    expect(m.captura).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(m.captura.mock.calls)).not.toContain('Tema inventado')
  })

  it('las tildes y las mayúsculas pasan', async () => {
    const res = await pedir([{ tema: 'ECUACIONES  de primér grado', correctas: 1, total: 2 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toHaveLength(1)
  })

  it('un total de 10^6 da 400 y no guarda', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 1_000_000 }])).status).toBe(400)
    expect(m.guardado).toHaveLength(0)
  })

  it('el techo por tema suma los renglones repetidos y el del envío suma todos', async () => {
    const mitad = TOTAL_MAXIMO_POR_TEMA / 2 + 1
    expect((await pedir([{ tema: 'Fracciones', correctas: 0, total: mitad }, { tema: 'fracciones', correctas: 0, total: mitad }])).status).toBe(400)
    expect(TOTAL_MAXIMO_POR_ENVIO).toBeGreaterThanOrEqual(TOTAL_MAXIMO_POR_TEMA)
  })

  it('todo ajeno NO da 400: se guarda la fila con por_tema vacío (los contadores avanzan)', async () => {
    expect((await pedir([{ tema: 'Otra cosa', correctas: 1, total: 2 }])).status).toBe(200)
    expect(m.guardado).toEqual([[]])
  })

  it('un tema de la IA con puntuación distinta se lleva al del temario', async () => {
    const res = await pedir([{ tema: 'Ecuaciones de primer grado (lineales).', correctas: 1, total: 2 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Ecuaciones de primer grado', correctas: 1, total: 2 }]])
  })

  it('un nombre que no se puede anclar en un pedido de varios temas nunca da 400', async () => {
    const res = await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }, { tema: 'Geometría del espacio', correctas: 1, total: 1 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Fracciones', correctas: 1, total: 2 }]])
  })

  it('con un solo tema en el temario, todo va a ese tema', async () => {
    m.units = temario('Fracciones')
    const res = await pedir([{ tema: 'Algo que dijo la IA', correctas: 1, total: 2 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Fracciones', correctas: 1, total: 2 }]])
  })

  it('el aviso a Sentry lleva el conteo en el contexto y la operación fija', async () => {
    await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }, { tema: 'Ajeno', correctas: 1, total: 1 }])
    expect(m.captura.mock.calls[0][1]).toMatchObject({ operation: 'descartados', detalle: { descartados: 1 } })
  })

  it('un TP con 2 por consigna pasa (4 consignas en un tema = 8)', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 8, total: 8 }])).status).toBe(200)
  })

  it('un simulacro de 40 preguntas en un solo tema pasa', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 30, total: 40 }], 'simulacro')).status).toBe(200)
  })

  it('las mismas reglas valen para un invitado', async () => {
    m.viewer = { id: 'inv-1', isGuest: true }
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 1_000_000 }])).status).toBe(400)
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }])).status).toBe(200)
  })

  it('una materia sin temario no rompe: guarda la fila con por_tema vacío', async () => {
    m.units = []
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }])).status).toBe(200)
    expect(m.guardado).toEqual([[]])
  })
})
