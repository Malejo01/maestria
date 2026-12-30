/** L69-7 · El JSON del banco del programa se trae una vez por instancia; qué está activa lo dice siempre la base. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { elegirDelBanco } from './programas-compartidos-banco-elegir'
import { olvidarLa080, preguntasDelTema, stockDeLosTemas } from './programas-compartidos-banco-server'
import { stockActivo, TOPE_DEL_CACHE_DEL_BANCO, vaciarCacheDelBanco } from './programas-compartidos-banco-stock'

interface Fila { id: number; tema_clave: string; tipo: string; pregunta: Record<string, unknown>; firma_numerica: null; estado: string }
const PAISES = ['Bolivia', 'Perú', 'Chile', 'Uruguay', 'Paraguay', 'Brasil', 'Ecuador', 'Colombia']
const fila = (id: number, tema: string): Fila => ({
  id, tema_clave: tema, tipo: 'multiple_choice', firma_numerica: null, estado: 'activa',
  pregunta: { type: 'multiple_choice', question: `¿Cuál es la capital de ${PAISES[id % PAISES.length]} según el tema ${tema}${'x'.repeat(id % 7)}?`, options: ['Uno', 'Dos', 'Tres', 'Cuatro'], correctAnswer: 0, explanation: 'Es la primera.' },
})
let filas: Fila[] = []

const texto = (c: unknown[]) => (c[0] as TemplateStringsArray).join('?')
const pedidosDeJson = () => sqlMock.mock.calls.filter((c) => texto(c).includes('SELECT id, pregunta'))

beforeEach(() => {
  olvidarLa080()
  vaciarCacheDelBanco()
  filas = [...[1, 3, 5, 7, 9].map((i) => fila(i, 'b')), ...[2, 4, 6, 8, 10].map((i) => fila(i, 'a'))].sort((x, y) => x.id - y.id)
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const t = partes.join('?')
    if (t.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
    const activas = filas.filter((f) => f.estado === 'activa')
    if (t.includes('SELECT id, pregunta')) return filas.filter((f) => (v[1] as number[]).includes(f.id)).map((f) => ({ id: f.id, pregunta: structuredClone(f.pregunta) }))
    if (t.includes('ANY(')) return activas.filter((f) => (v[1] as string[]).includes(f.tema_clave)).map(({ id, tema_clave, tipo, firma_numerica }) => ({ id, tema_clave, tipo, firma_numerica }))
    return activas.filter((f) => f.tema_clave === v[1]).map((f) => ({ ...f, tema_nombre: f.tema_clave, huella: String(f.id), verificacion: 'ok' }))
  })
})

const semilla = (n: number) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646
const elegir = (stock: Parameters<typeof elegirDelBanco>[0]['stock'], s: number) =>
  elegirDelBanco({ stock, servidas: [3], previas: [], temas: [{ id: 't2', name: 'b' }, { id: 't1', name: 'a' }], cantidad: 6, tipos: ['multiple_choice'], azar: semilla(s) })
const viejo = async () => (await Promise.all(['b', 'a'].map((c) => preguntasDelTema(1, c)))).flat()
const pelado = (s: { id: number; temaClave: string; tipo: string; pregunta: unknown; firmaNumerica?: string | null }[]) =>
  s.map(({ id, temaClave, tipo, pregunta, firmaNumerica }) => ({ id, temaClave, tipo, pregunta, firmaNumerica }))

describe('la elección no cambia', () => {
  it('el stock es el mismo que antes, en el mismo orden (por tema pedido y por id)', async () => {
    expect(pelado(await stockDeLosTemas(1, ['b', 'a']))).toEqual(pelado(await viejo()))
  })

  it.each([1, 7, 1234])('con la semilla %i, elige igual antes, en frío y en caliente', async (s) => {
    const antes = elegir(await viejo(), s)
    const frio = elegir(await stockDeLosTemas(1, ['b', 'a']), s)
    const caliente = elegir(await stockDeLosTemas(1, ['b', 'a']), s)
    expect(antes.ok).toBe(true)
    expect(frio).toEqual(antes)
    expect(caliente).toEqual(antes)
    expect(pedidosDeJson()).toHaveLength(1)
  })
})

describe('la caché guarda solo el JSON', () => {
  it('una retirada deja de salir en el pedido siguiente, y una nueva se trae sola', async () => {
    await stockActivo(1, ['a'])
    filas.find((f) => f.id === 2)!.estado = 'retirada'
    filas.push(fila(11, 'a'))
    expect((await stockActivo(1, ['a'])).map((p) => p.id)).toEqual([4, 6, 8, 10, 11])
    expect(pedidosDeJson()[1][2]).toEqual([11])
  })

  it('lo que un pedido le cambie a la pregunta no llega al siguiente', async () => {
    ;(await stockActivo(1, ['a']))[0].pregunta.question = 'otra cosa'
    expect((await stockActivo(1, ['a']))[0].pregunta.question).not.toBe('otra cosa')
  })

  it(`no pasa de ${TOPE_DEL_CACHE_DEL_BANCO}: sale lo más viejo`, async () => {
    filas = Array.from({ length: TOPE_DEL_CACHE_DEL_BANCO }, (_, i) => fila(i + 1, 'a'))
    filas.push(fila(9001, 'b'))
    await stockActivo(1, ['a'])
    await stockActivo(1, ['b'])
    await stockActivo(1, ['a'])
    expect(pedidosDeJson().at(-1)?.[2]).toEqual([1])
  })
})
