import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { corregirRespuestas, generarConsignas } from './trabajo-practico-ia'
import type { Consigna } from './trabajo-practico'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: { modelId: 'simulado' }, id: 'simulado', proveedor: 'anthropic' }) }))

const generar = vi.mocked(generateObject)
type Llamada = { system: string; prompt: string }
const texto = () => { const l = generar.mock.calls.at(-1)![0] as unknown as Llamada; return `${l.system}\n${l.prompt}` }

const cruda = { tema: 'Fracciones', tipo: 'explicar', enunciado: 'Una consigna de ejemplo bastante larga para el tema.', guia: 'g', criterios: ['Primer criterio', 'Segundo criterio'] }
const consigna: Consigna = { id: 'c1', tema: 'Cinemática', tipo: 'explicar', enunciado: 'Explicá qué es la velocidad media.', guia: 'g', criterios: ['A', 'B'] }

beforeEach(() => vi.clearAllMocks())

describe('DA3 · los prompts del TP no dan por hecho un profesorado', () => {
  async function armado(materia: string, area: string | null, temas = ['Fracciones']) {
    generar.mockResolvedValue({ object: { consignas: [cruda, cruda] }, usage: {} } as never)
    await generarConsignas({ materia, area, temas })
    return texto()
  }
  async function correccion(materia: string, area: string | null) {
    generar.mockResolvedValue({ object: { correcciones: [{ nivel: 'parcial', bien: 'b', falto: 'f', sugerencia: 's' }] }, usage: {} } as never)
    await corregirRespuestas({ materia, area, consignas: [consigna], respuestas: [{ consignaId: 'c1', texto: 'Es la distancia sobre el tiempo.' }] })
    return texto()
  }

  it('materia técnica: ni «profesorado» ni «formación docente»', async () => {
    for (const t of [await armado('Electrónica Digital', null), await correccion('Electrónica Digital', 'fisica')]) {
      expect(t).toMatch(/nivel superior/)
      expect(t).not.toMatch(/profesorado/i)
      expect(t).not.toMatch(/formaci[oó]n docente/i)
    }
  })

  it('materia de didáctica: aparece «formación docente»', async () => {
    for (const t of [await armado('Didáctica de la Matemática', null), await correccion('Didáctica General', null)]) {
      expect(t).toMatch(/formación docente/)
      expect(t).not.toMatch(/profesorado/i)
    }
  })

  it('el área educación también cuenta, aunque la materia no lo diga', async () => {
    expect(await armado('Práctica Profesional', 'educacion')).toMatch(/formación docente/)
    expect(await correccion('Práctica Profesional', 'educacion')).toMatch(/formación docente/)
  })
})
