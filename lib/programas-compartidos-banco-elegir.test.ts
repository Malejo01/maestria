import { describe, expect, it, vi } from 'vitest'

vi.mock('ai', () => ({ generateObject: vi.fn(), generateText: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))

import { elegirDelBanco, elegirDelBancoParaLaTarea, type PreguntaDelBanco } from './programas-compartidos-banco-elegir'
import { normalizeQuestionText } from './question-dedup'

/** COM2b · Elegir del banco: función pura, con azar inyectado. */
const azarFijo = () => {
  let s = 7
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
}

const PALABRAS = ['alfa', 'bravo', 'charlie', 'delta', 'eco', 'foxtrot', 'golf', 'hotel', 'india', 'julieta', 'kilo', 'lima', 'mike', 'noviembre', 'oscar', 'papa']
let seq = 0
function mc(temaNombre: string, texto?: string, extra: Record<string, unknown> = {}): PreguntaDelBanco {
  seq++
  const palabra = PALABRAS[seq % PALABRAS.length]
  return {
    id: seq, temaClave: normalizeQuestionText(temaNombre), tipo: 'multiple_choice',
    pregunta: {
      id: 'x', type: 'multiple_choice', topic: 'viejo', topicName: temaNombre,
      question: texto ?? `Pregunta sobre ${palabra} ${temaNombre} número ${seq}k${seq} distinta`,
      options: ['uno', 'dos', 'tres', 'cuatro'], correctAnswer: 1, explanation: 'Porque sí.', ...extra,
    },
  }
}
function tf(temaNombre: string): PreguntaDelBanco {
  const p = mc(temaNombre)
  return { ...p, tipo: 'true_false', pregunta: { ...p.pregunta, type: 'true_false', options: undefined, correctAnswer: true } }
}

const T1 = { id: 'u-1-t-1', name: 'Límites indeterminados' }
const T2 = { id: 'u-1-t-2', name: 'Derivadas' }
const doce = (t: string) => Array.from({ length: 12 }, () => mc(t))
const base = (extra: Partial<Parameters<typeof elegirDelBanco>[0]> = {}) => ({
  stock: [...doce(T1.name), ...doce(T2.name)], servidas: [] as number[], previas: [], temas: [T1, T2],
  cantidad: 10, tipos: ['multiple_choice' as const], azar: azarFijo(), ...extra,
})

describe('elegirDelBanco', () => {
  it('reparte en ronda, no repite entre vueltas y agota todo o nada', () => {
    const stock = [...doce(T1.name), ...doce(T2.name)]
    const r1 = elegirDelBanco(base({ stock }))
    expect(r1.ok).toBe(true)
    if (!r1.ok) return
    expect(r1.preguntas).toHaveLength(10)
    const por = (r: typeof r1) => r.preguntas.reduce<Record<string, number>>((a, q) => { const k = String((q as { topic: string }).topic); a[k] = (a[k] ?? 0) + 1; return a }, {})
    expect(por(r1)).toEqual({ [T1.id]: 5, [T2.id]: 5 })

    const r2 = elegirDelBanco(base({ stock, servidas: r1.ids }))
    expect(r2.ok).toBe(true)
    if (!r2.ok) return
    expect(r2.ids.filter((i) => r1.ids.includes(i))).toEqual([])
    expect(r2.preguntas).toHaveLength(10)

    const r3 = elegirDelBanco(base({ stock, servidas: [...r1.ids, ...r2.ids] }))
    expect(r3).toEqual({ ok: false, agotados: [normalizeQuestionText(T1.name), normalizeQuestionText(T2.name)] })
  })

  it('si un solo tema no alcanza, devuelve ese tema y nada más', () => {
    const stock = [...doce(T1.name), ...Array.from({ length: 3 }, () => mc(T2.name))]
    expect(elegirDelBanco(base({ stock }))).toEqual({ ok: false, agotados: [normalizeQuestionText(T2.name)] })
  })

  it('no saca lo que se repite con las previas del navegador (firma léxica)', () => {
    const repetida = mc(T1.name, '¿Cuánto vale el límite de la función cuando x tiende a infinito?')
    const stock = [repetida, ...doce(T1.name)]
    const r = elegirDelBanco(base({ stock, temas: [T1], cantidad: 13 }))
    expect(r.ok).toBe(true)
    const con = elegirDelBanco(base({ stock, temas: [T1], cantidad: 13, previas: [{ question: '¿Cuánto vale el límite de la FUNCIÓN cuando x tiende a infinito?' }] }))
    expect(con).toEqual({ ok: false, agotados: [normalizeQuestionText(T1.name)] })
  })

  it('no saca lo que se repite por firma numérica dentro del tema', () => {
    const a = mc(T1.name, 'Calculá el cuadrado de 7, es decir 7², ¿qué obtenés?')
    const stock = [a, ...Array.from({ length: 4 }, () => mc(T1.name))]
    const r = elegirDelBanco(base({ stock, temas: [T1], cantidad: 5, previas: [{ question: '¿Cuál es el resultado de 7²?' }] }))
    expect(r.ok).toBe(false)
  })

  it('con tipos tildados completa con otros de la mezcla y nunca con uno fuera de ella', () => {
    const fueraDeMezcla = Array.from({ length: 5 }, () => ({ ...mc(T1.name), tipo: 'matching', pregunta: { ...mc(T1.name).pregunta, type: 'matching' } }))
    const stock = [tf(T1.name), tf(T1.name), ...Array.from({ length: 6 }, () => mc(T1.name)), ...fueraDeMezcla]
    const r = elegirDelBanco({
      stock, servidas: [], previas: [], temas: [T1], cantidad: 5,
      tipos: ['true_false'], mezcla: ['true_false', 'multiple_choice'], azar: azarFijo(),
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const tipos = r.preguntas.map((q) => (q as { type: string }).type)
    expect(tipos.filter((t) => t === 'true_false')).toHaveLength(2)
    expect(tipos.filter((t) => t === 'multiple_choice')).toHaveLength(3)
    expect(tipos).not.toContain('matching')
    // Aunque pidan más de lo que hay dentro de la mezcla, no se completa con lo de afuera.
    const mas = elegirDelBanco({ stock, servidas: [], previas: [], temas: [T1], cantidad: 9, tipos: ['true_false'], mezcla: ['true_false', 'multiple_choice'], azar: azarFijo() })
    expect(mas.ok).toBe(false)
  })

  it('ancla al id del tema de la copia de la alumna aunque el programa se haya renumerado', () => {
    const stock = Array.from({ length: 3 }, () => mc('Límites Indeterminados'))
    const copia = { id: 'u-9-t-4', name: 'Limites indeterminados' }
    const r = elegirDelBanco({ stock, servidas: [], previas: [], temas: [copia], cantidad: 3, tipos: ['multiple_choice'], azar: azarFijo() })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    for (const q of r.preguntas) expect(q).toMatchObject({ topic: 'u-9-t-4', topicName: 'Limites indeterminados' })
    expect(r.preguntas.map((q) => q.id)).toEqual(['q1', 'q2', 'q3'])
  })

  it('no repite dentro de la misma práctica dos preguntas iguales del stock', () => {
    const texto = '¿Qué pasa con el límite de la función en el punto de discontinuidad?'
    const stock = [mc(T1.name, texto), mc(T1.name, texto), mc(T1.name)]
    const r = elegirDelBanco({ stock, servidas: [], previas: [], temas: [T1], cantidad: 3, tipos: ['multiple_choice'], azar: azarFijo() })
    expect(r).toEqual({ ok: false, agotados: [normalizeQuestionText(T1.name)] })
  })

  it('una pregunta que hoy falla BW0 no sale, aunque esté activa', () => {
    const subrayada = mc(T1.name, 'Elegí la palabra subrayada en el texto que sigue.')
    const stock = [subrayada, ...Array.from({ length: 2 }, () => mc(T1.name))]
    const r = elegirDelBanco({ stock, servidas: [], previas: [], temas: [T1], cantidad: 3, tipos: ['multiple_choice'], azar: azarFijo() })
    expect(r).toEqual({ ok: false, agotados: [normalizeQuestionText(T1.name)] })
  })

  it('es determinística con el mismo azar y cambia con otro', () => {
    const stock = [...doce(T1.name), ...doce(T2.name)]
    const a = elegirDelBanco(base({ stock, azar: azarFijo() }))
    const b = elegirDelBanco(base({ stock, azar: azarFijo() }))
    expect(a).toEqual(b)
    const c = elegirDelBanco(base({ stock, azar: () => 0.999 }))
    expect(c).not.toEqual(a)
  })

  it('con cantidad 0 o sin temas no inventa nada', () => {
    expect(elegirDelBanco(base({ cantidad: 0 }))).toEqual({ ok: true, preguntas: [], ids: [] })
    expect(elegirDelBanco(base({ temas: [] }))).toEqual({ ok: false, agotados: [] })
  })
})

/** L11-1 · La elección parcial para armar una tarea. */
describe('elegirDelBancoParaLaTarea', () => {
  const pedido = (stock: PreguntaDelBanco[], extra: Partial<Parameters<typeof elegirDelBancoParaLaTarea>[0]> = {}) => ({
    stock, previas: [], temas: [T1, T2], cantidad: 10, tipos: ['multiple_choice' as const], azar: azarFijo(), ...extra,
  })
  const por = (preguntas: unknown[]) =>
    (preguntas as { topic: string }[]).reduce<Record<string, number>>((a, q) => { a[q.topic] = (a[q.topic] ?? 0) + 1; return a }, {})

  it('reparte en ronda y completa con los temas que no se agotaron', () => {
    const stock = [...doce(T1.name), mc(T2.name), mc(T2.name)]
    const r = elegirDelBancoParaLaTarea(pedido(stock))
    expect(r.faltan).toBe(0)
    expect(r.preguntas).toHaveLength(10)
    expect(new Set(r.ids).size).toBe(10)
    expect(por(r.preguntas)).toEqual({ [T1.id]: 8, [T2.id]: 2 })
    expect(r.preguntas.map((q) => q.id)).toEqual(Array.from({ length: 10 }, (_, i) => `q${i + 1}`))
  })

  it('si no alcanza devuelve las que hay y cuántas faltan', () => {
    const r = elegirDelBancoParaLaTarea(pedido([mc(T1.name), mc(T1.name), mc(T2.name)]))
    expect(r.preguntas).toHaveLength(3)
    expect(r.ids).toHaveLength(3)
    expect(r.faltan).toBe(7)
  })

  it('solo de los tipos elegidos', () => {
    const r = elegirDelBancoParaLaTarea(pedido([tf(T1.name), tf(T2.name), ...doce(T1.name)], { tipos: ['true_false'] }))
    expect(r.faltan).toBe(8)
    expect(r.preguntas.every((q) => (q as { type: string }).type === 'true_false')).toBe(true)
  })

  it('no repite las previas, ni por texto ni por firma numérica ni por plantilla', () => {
    const texto = '¿Cuánto vale el límite de la función cuando x tiende a infinito?'
    const numerica = 'Calculá el cuadrado de 7, es decir 7², ¿qué obtenés?'
    const larga = (n: number) => `Marcela piensa un número, lo multiplica por ${n} y le suma cinco, ¿cuál es la expresión que representa lo que hizo con ese número?`
    const stock = [mc(T1.name, texto), mc(T1.name, numerica), mc(T1.name, larga(3), { explanation: '' }), mc(T1.name)]
    const r = elegirDelBancoParaLaTarea(pedido(stock, {
      temas: [T1],
      previas: [{ question: texto.toUpperCase() }, { question: '¿Cuál es el resultado de 7²?' }, { question: larga(8), options: ['uno', 'dos', 'tres', 'cuatro'] }],
    }))
    expect(r.ids).not.toContain(stock[0].id)
    expect(r.ids).not.toContain(stock[1].id)
    expect(r.ids).not.toContain(stock[2].id)
    expect(r.ids).toContain(stock[3].id)
  })

  it('con cantidad 0 o sin temas no inventa nada', () => {
    expect(elegirDelBancoParaLaTarea(pedido(doce(T1.name), { cantidad: 0 }))).toEqual({ preguntas: [], ids: [], faltan: 0 })
    expect(elegirDelBancoParaLaTarea(pedido(doce(T1.name), { temas: [] }))).toEqual({ preguntas: [], ids: [], faltan: 10 })
  })
})
