import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { corregirRespuestas, generarConsignas, instruccionDelTipo } from './trabajo-practico-ia'
import type { Consigna } from './trabajo-practico'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: { modelId: 'simulado' }, id: 'simulado', proveedor: 'anthropic' }) }))

const generar = vi.mocked(generateObject)
type Llamada = { system: string; prompt: string }
const ultima = () => generar.mock.calls.at(-1)![0] as unknown as Llamada

const cruda = (tipo: string) => ({ tema: 'Fracciones', tipo, enunciado: 'Una consigna de ejemplo bastante larga para el tema.', guia: 'g', criterios: ['Primer criterio', 'Segundo criterio'] })

beforeEach(() => vi.clearAllMocks())

describe('BK2 · generarConsignas por tipo de trabajo', () => {
  it('cada tipo le pide a la IA lo suyo', () => {
    expect(instruccionDelTipo('caso')).toMatch(/caso breve/)
    expect(instruccionDelTipo('planificacion')).toMatch(/propósito/)
    expect(instruccionDelTipo('procedimiento')).toMatch(/no sólo el resultado/)
    expect(instruccionDelTipo('variado')).toMatch(/Variá los tipos/)
  })

  it('el comentario pide un fragmento ESCRITO por la IA, no una cita real', () => {
    expect(instruccionDelTipo('comentario')).toMatch(/ESCRITO POR VOS/)
    expect(instruccionDelTipo('comentario')).toMatch(/no es una cita real/)
  })

  it('un tipo de trabajo fuerza el tipo de todas las consignas; sin tipo, quedan las que dijo la IA', async () => {
    generar.mockResolvedValue({ object: { consignas: [cruda('explicar'), cruda('caso')] }, usage: {} } as never)
    const forzadas = await generarConsignas({ materia: 'Física', area: 'fisica', temas: ['Fracciones'], tipoDeTrabajo: 'procedimiento' })
    expect(forzadas?.map((c) => c.tipo)).toEqual(['procedimiento', 'procedimiento'])
    expect(ultima().prompt).toContain('TODAS las consignas son "procedimiento"')
    const libres = await generarConsignas({ materia: 'Física', area: 'fisica', temas: ['Fracciones'] })
    expect(libres?.map((c) => c.tipo)).toEqual(['explicar', 'caso'])
  })
})

describe('BW0 · generarConsignas descarta lo que depende de algo que no se ve', () => {
  const con = (enunciado: string) => ({ ...cruda('explicar'), enunciado })

  it('saca la consigna que pide mirar algo subrayado o un gráfico ausente y deja las demás', async () => {
    generar.mockResolvedValue({
      object: { consignas: [con('Indicá en cada caso si la palabra subrayada presenta polisemia u homonimia.'), con('Explicá con tus palabras qué es la polisemia y da un ejemplo.'), con('Describí la diferencia entre polisemia y homonimia con un caso de la vida cotidiana.'), con('Según el gráfico, explicá qué ocurre con la tendencia.')] },
      usage: {},
    } as never)
    const r = await generarConsignas({ materia: 'Lengua', area: null, temas: ['Fracciones', 'Fracciones', 'Fracciones', 'Fracciones'] })
    expect(r?.map((c) => c.enunciado)).toEqual(['Explicá con tus palabras qué es la polisemia y da un ejemplo.', 'Describí la diferencia entre polisemia y homonimia con un caso de la vida cotidiana.'])
  })

  it('si quedan menos del mínimo, devuelve null como una generación vacía', async () => {
    generar.mockResolvedValue({ object: { consignas: [con('Analizá la palabra subrayada del enunciado y clasificala.'), con('Observá la imagen y describí la escena con detalle.')] }, usage: {} } as never)
    expect(await generarConsignas({ materia: 'Lengua', area: null, temas: ['Fracciones', 'Fracciones'] })).toBeNull()
  })

  it('el prompt le prohíbe al modelo pedir formato que no se ve', async () => {
    generar.mockResolvedValue({ object: { consignas: [cruda('explicar'), cruda('caso')] }, usage: {} } as never)
    await generarConsignas({ materia: 'Lengua', area: null, temas: ['Fracciones'] })
    expect(ultima().system).toMatch(/subrayad/)
    expect(ultima().system).toMatch(/entre comillas/)
  })
})

describe('BK2 · corregirRespuestas mira el criterio del tipo', () => {
  it('el prompt de la corrección lleva el criterio del procedimiento', async () => {
    generar.mockResolvedValue({ object: { correcciones: [{ nivel: 'parcial', bien: 'b', falto: 'f', sugerencia: 's' }] }, usage: {} } as never)
    const c: Consigna = { id: 'c1', tema: 'Cinemática', tipo: 'procedimiento', enunciado: 'Resolvé mostrando los pasos un problema de MRU.', guia: 'g', criterios: ['Pasos', 'Resultado'] }
    const r = await corregirRespuestas({ materia: 'Física', area: 'fisica', consignas: [c], respuestas: [{ consignaId: 'c1', texto: 'La respuesta es 20 m/s y listo.' }] })
    expect(r?.[0].nivel).toBe('en_proceso')
    expect(ultima().prompt).toContain('PROCEDIMIENTO, no sólo el resultado')
  })
})
