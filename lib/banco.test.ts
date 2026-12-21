import { describe, expect, it, vi } from 'vitest'
import { avisosDeClave } from './avisos-de-clave'
import { armarBanco, cuantasGenerar, facetasDelBanco, filtrosDentroDeLasFacetas, huellaDelBanco, marcarReportadas, marcasPorHuella, sumarDelBanco, unidadesDelPrograma, type FilaDelBanco } from './banco'

vi.mock('./avisos-de-clave', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./avisos-de-clave')>()
  return { ...orig, avisosDeClave: vi.fn(orig.avisosDeClave) }
})

const units = [
  { name: 'Unidad 1: Mercados', topics: [{ id: 'u1t1', name: 'Oferta y demanda' }, { id: 'u1t2', name: 'Elasticidad' }] },
  { name: 'Unidad 2: Macro', topics: [{ id: 'u2t1', name: 'Inflación' }] },
]
const fila = (quizId: number, indice: number, pregunta: Record<string, unknown>, extra: Partial<FilaDelBanco> = {}): FilaDelBanco => ({
  quizId,
  indice,
  titulo: `Cuestionario ${quizId}`,
  materiaId: 7,
  materia: 'Economía',
  creadoEl: `2026-11-${10 + quizId}T10:00:00Z`,
  pregunta,
  valor: null,
  ...extra,
})
const mc = (texto: string, topic = 'u1t1', topicName = 'Oferta y demanda') => ({ type: 'multiple_choice', question: texto, options: ['a', 'b'], correctAnswer: 0, topic, topicName })

const FILAS: FilaDelBanco[] = [
  fila(1, 0, mc('¿Qué pasa con la demanda si sube el precio?')),
  fila(1, 1, mc('¿Qué mide la inflación?', 'u2t1', 'Inflación'), { valor: -1 }),
  fila(2, 0, mc('¿Qué pasa con la demanda si sube el precio?'), { valor: 1 }),
  fila(2, 1, { type: 'true_false', question: 'La elasticidad mide la sensibilidad.', correctAnswer: true, topic: 'u1t2', topicName: 'Elasticidad' }),
  fila(3, 0, { type: 'matching', question: 'Uní cada concepto.', pairs: [{ left: 'A', right: '1' }], topicName: 'Elasticidad' }, { materiaId: null, materia: 'Sin materia' }),
  fila(3, 1, { nada: true }),
]
const unidades = new Map([[7, unidadesDelPrograma(units)]])

describe('la guardada gana sin ocultar (AP3)', () => {
  it('guardada sin materia + derivada con materia, filtro por materia: aparece una sola vez, con la materia y el pulgar de la derivada', () => {
    const p = mc('¿Qué es la oferta?')
    const filas = [fila(1, 0, p, { valor: 1 }), fila(0, 0, p, { materiaId: null, materia: '', guardadaId: 5 })]
    const r = armarBanco(filas, unidades, { materiaId: 7, valoracion: 'arriba' })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ clave: 'g:5', guardadaId: 5, materiaId: 7, valoracion: 'arriba' })
  })
  it('si la guardada no pasa un filtro, la derivada tampoco aparece repetida (no hay doble)', () => {
    const p = mc('¿Qué es la oferta?')
    const filas = [fila(1, 0, p), fila(0, 0, p, { guardadaId: 5 })]
    expect(armarBanco(filas, unidades, { soloGuardadas: true })).toHaveLength(1)
    expect(armarBanco(filas, unidades)).toHaveLength(1)
  })
})

describe('el banco de preguntas (W1)', () => {
  it('una sola vez cada pregunta (la más nueva), con su unidad, tema, tipo y pulgar', () => {
    const banco = armarBanco(FILAS, unidades)
    expect(banco.map((b) => b.clave)).toEqual(['3:0', '2:0', '2:1', '1:1'])
    expect(banco.find((b) => b.clave === '2:0')).toMatchObject({ unidad: 'Unidad 1: Mercados', tema: 'Oferta y demanda', valoracion: 'arriba' })
    expect(banco.find((b) => b.clave === '1:1')).toMatchObject({ unidad: 'Unidad 2: Macro', valoracion: 'abajo' })
    expect(banco.find((b) => b.clave === '3:0')?.unidad).toBeNull()
  })

  it('filtra por texto (sin tildes), materia, unidad, tema, tipo y valoración', () => {
    expect(armarBanco(FILAS, unidades, { texto: 'inflacion' }).map((b) => b.clave)).toEqual(['1:1'])
    expect(armarBanco(FILAS, unidades, { materiaId: 7 }).length).toBe(3)
    expect(armarBanco(FILAS, unidades, { unidad: 'Unidad 2: Macro' }).map((b) => b.clave)).toEqual(['1:1'])
    expect(armarBanco(FILAS, unidades, { tema: 'Elasticidad' }).map((b) => b.clave)).toEqual(['3:0', '2:1'])
    expect(armarBanco(FILAS, unidades, { tipo: 'true_false' }).map((b) => b.clave)).toEqual(['2:1'])
    expect(armarBanco(FILAS, unidades, { valoracion: 'abajo' }).map((b) => b.clave)).toEqual(['1:1'])
    // El texto busca también en los pares del emparejamiento.
    expect(armarBanco(FILAS, unidades, { texto: 'unI cada' }).map((b) => b.clave)).toEqual(['3:0'])
  })

  it('las facetas salen del banco', () => {
    const f = facetasDelBanco(armarBanco(FILAS, unidades))
    expect(f.materias).toEqual([{ id: 7, nombre: 'Economía' }])
    expect(f.unidades).toEqual(['Unidad 1: Mercados', 'Unidad 2: Macro'])
    expect(f.tipos.sort()).toEqual(['matching', 'multiple_choice', 'true_false'])
  })

  it('las facetas se acotan por materia y unidad, y los temas no se repiten', () => {
    const filas = [
      ...FILAS,
      fila(4, 0, mc('Otra de oferta.', 'u1t1', 'Oferta y Demanda ')),
      fila(5, 0, mc('Algo de otra materia.', 'x', 'Tema ajeno'), { materiaId: 9, materia: 'Historia' }),
    ]
    const banco = armarBanco(filas, unidades)
    expect(facetasDelBanco(banco).temas).toContain('Tema ajeno')
    const deEconomia = facetasDelBanco(banco, { materiaId: 7 })
    expect(deEconomia.temas).not.toContain('Tema ajeno')
    expect(deEconomia.temas.filter((t) => t.toLowerCase().trim() === 'oferta y demanda')).toHaveLength(1)
    expect(facetasDelBanco(banco, { materiaId: 7, unidad: 'Unidad 2: Macro' }).temas).toEqual(['Inflación'])
    // Elegir el tema deduplicado trae las dos grafías.
    expect(armarBanco(filas, unidades, { tema: 'Oferta y demanda' }).length).toBeGreaterThanOrEqual(2)
  })

  it('sumar del banco: las elegidas primero, ids nuevos, y la IA completa el resto', () => {
    expect(cuantasGenerar(10, 3)).toBe(7)
    expect(cuantasGenerar(2, 5)).toBe(0)
    const final = sumarDelBanco([{ id: 'q9', question: 'del banco' }], [{ id: 'q1', question: 'nueva' }])
    expect(final.map((q) => q.id)).toEqual(['q1', 'q2'])
    expect(final[0]).toMatchObject({ question: 'del banco' })
  })
})

describe('guardadas en el banco (AP3)', () => {
  it('se suman, se marcan con su id y ganan sobre la misma pregunta de una tarea', () => {
    const guardada = fila(0, 0, mc('¿Qué pasa con la demanda si sube el precio?'), { guardadaId: 5, creadoEl: '2026-01-01T00:00:00Z' })
    const banco = armarBanco([...FILAS, guardada], unidades)
    const esa = banco.filter((b) => String(b.pregunta.question).startsWith('¿Qué pasa con la demanda'))
    expect(esa).toHaveLength(1)
    expect(esa[0]).toMatchObject({ clave: 'g:5', guardadaId: 5 })
  })
  it('filtra sólo las guardadas', () => {
    const guardada = fila(0, 0, mc('Una guardada propia'), { guardadaId: 9 })
    const solo = armarBanco([...FILAS, guardada], unidades, { soloGuardadas: true })
    expect(solo.map((b) => b.guardadaId)).toEqual([9])
  })
})

describe('filtrosDentroDeLasFacetas (BM2c)', () => {
  const facetas = { unidades: ['Álgebra'], temas: ['Ecuaciones', 'Sumas'] }
  const base = { texto: '', unidad: '', tema: '' }
  it('una unidad que no está entre las opciones se limpia, y con ella el tema', () => {
    expect(filtrosDentroDeLasFacetas({ ...base, unidad: 'Geometría', tema: 'Ecuaciones' }, facetas)).toEqual(base)
  })
  it('un tema que no está se limpia y la unidad válida se conserva', () => {
    expect(filtrosDentroDeLasFacetas({ ...base, unidad: 'Álgebra', tema: 'Otro' }, facetas)).toEqual({ ...base, unidad: 'Álgebra' })
  })
  it('un tema válido (aunque cambie mayúscula o tilde) no se toca y devuelve el mismo objeto', () => {
    const f = { ...base, unidad: 'Álgebra', tema: 'ecuaciones' }
    expect(filtrosDentroDeLasFacetas(f, facetas)).toBe(f)
  })
  it('sin filtros no hace nada', () => {
    expect(filtrosDentroDeLasFacetas(base, facetas)).toBe(base)
  })
})

describe('BO5 · filtro por claves', () => {
  it('con `claves` sólo vuelven esas preguntas', () => {
    const todas = armarBanco(FILAS, unidades)
    const dos = armarBanco(FILAS, unidades, { claves: [todas[0].clave, todas[2].clave] })
    expect(dos.map((x) => x.clave)).toEqual([todas[0].clave, todas[2].clave])
  })
  it('una lista vacía de claves no deja pasar nada; sin `claves`, todo', () => {
    expect(armarBanco(FILAS, unidades, { claves: [] })).toEqual([])
    expect(armarBanco(FILAS, unidades).length).toBeGreaterThan(0)
  })
})

describe('filtro «con aviso de clave» (CO4)', () => {
  const conClave = (texto: string, correcta: string, topicName = 'Oferta y demanda') => ({
    type: 'multiple_choice', question: texto, options: ['a'.repeat(12), 'b'.repeat(12), correcta, 'c'.repeat(12)], correctAnswer: 2, topic: 'u1t1', topicName,
  })
  const larga = conClave('¿Cuánto es la suma larga?', 'x'.repeat(48))
  const pareja = conClave('¿Cuánto es la suma pareja?', 'y'.repeat(12))
  const tf = { type: 'true_false', question: 'La elasticidad mide la sensibilidad.', correctAnswer: true, topic: 'u1t2', topicName: 'Elasticidad' }
  const filas = [fila(1, 0, larga), fila(1, 1, pareja), fila(1, 2, tf)]

  it('deja pasar solo la de la correcta de 48 contra distractores de 12', () => {
    const r = armarBanco(filas, unidades, { conAviso: true })
    expect(r.map((p) => p.clave)).toEqual(['1:0'])
  })
  it('la faceta cuenta las del banco sin filtrar', () => {
    expect(facetasDelBanco(armarBanco(filas, unidades)).conAviso).toBe(1)
    expect(facetasDelBanco(armarBanco(filas, unidades, { conAviso: true })).conAviso).toBe(1)
    expect(facetasDelBanco(armarBanco([fila(1, 1, pareja)], unidades)).conAviso).toBe(0)
  })
  it('combinado con materia y tipo se cumplen los dos', () => {
    const otraMateria = fila(2, 0, conClave('¿Cuánto es la otra larga?', 'z'.repeat(48)), { materiaId: 9, materia: 'Otra' })
    const todas = [...filas, otraMateria]
    expect(armarBanco(todas, unidades, { conAviso: true })).toHaveLength(2)
    expect(armarBanco(todas, unidades, { conAviso: true, materiaId: 9 }).map((p) => p.clave)).toEqual(['2:0'])
    expect(armarBanco(todas, unidades, { conAviso: true, tipo: 'true_false' })).toEqual([])
    expect(armarBanco(todas, unidades, { conAviso: true, materiaId: 7, tipo: 'multiple_choice' }).map((p) => p.clave)).toEqual(['1:0'])
  })
  it('sin el filtro el resultado es el de siempre; con conAviso false, también', () => {
    expect(armarBanco(filas, unidades, { conAviso: false })).toEqual(armarBanco(filas, unidades))
    expect(armarBanco(filas, unidades)).toHaveLength(3)
  })
  it('con 3000 preguntas de varios tipos, el aviso se calcula una vez por pregunta', () => {
    const muchas = Array.from({ length: 3000 }, (_, i) => {
      const t = `¿Cuánto es la suma número ${i} del grupo?`
      const q = i % 3 === 0
        ? { type: 'true_false', question: t, correctAnswer: true, topic: 'u1t1', topicName: 'Oferta y demanda' }
        : conClave(t, i % 20 === 0 ? 'x'.repeat(48) : 'y'.repeat(12))
      return fila(i + 1, 0, q)
    })
    const espia = vi.mocked(avisosDeClave)
    espia.mockClear()
    const sin = armarBanco(muchas, unidades)
    expect(sin).toHaveLength(3000)
    expect(espia).toHaveBeenCalledTimes(3000)
    espia.mockClear()
    const f = facetasDelBanco(sin)
    facetasDelBanco(sin, { materiaId: 7 })
    expect(espia).not.toHaveBeenCalled()
    expect(f.conAviso).toBe(sin.filter((b) => b.conAviso).length)
    expect(f.conAviso).toBeGreaterThan(0)
    espia.mockClear()
    const con = armarBanco(muchas, unidades, { conAviso: true })
    expect(con).toHaveLength(f.conAviso)
    expect(espia).toHaveBeenCalledTimes(3000)
  })
})

describe('marcarReportadas (CR4)', () => {
  const conId = (id: string, texto: string) => ({ ...mc(texto), id })
  const banco = () => armarBanco([fila(1, 0, conId('q1', '¿Primera?')), fila(1, 1, conId('q2', '¿Segunda?')), fila(1, 2, conId('q3', '¿Tercera?'))], unidades)
  const rep = (extra: object) => ({ quizId: 1, indice: null, preguntaId: null, veces: 1, ultimoEl: '2026-12-05T10:00:00.000Z', ...extra })

  it('cruza por id de la pregunta aunque el índice no coincida', () => {
    const r = marcarReportadas(banco(), [rep({ preguntaId: 'q2', indice: 7 })])
    expect(r.filter((p) => p.reportada).map((p) => p.pregunta.id)).toEqual(['q2'])
  })
  it('sin id, cruza por cuestionario e índice', () => {
    const r = marcarReportadas(banco(), [rep({ indice: 1 })])
    expect(r.filter((p) => p.reportada).map((p) => p.clave)).toEqual(['1:1'])
    expect(marcarReportadas(banco(), [rep({ indice: 1, quizId: 2 })]).some((p) => p.reportada)).toBe(false)
  })
  it('M3 · pregunta con id y reporte sin id: cruza por índice, aunque el cuestionario se haya reordenado (límite conocido)', () => {
    // El reporte se hizo cuando «¿Segunda?» estaba en el índice 1 y la docente la movió: ahora en el 1 está «¿Tercera?».
    const reordenado = armarBanco([fila(1, 0, conId('q1', '¿Primera?')), fila(1, 1, conId('q3', '¿Tercera?')), fila(1, 2, conId('q2', '¿Segunda?'))], unidades)
    const r = marcarReportadas(reordenado, [rep({ indice: 1 })])
    expect(r.filter((p) => p.reportada).map((p) => p.pregunta.id)).toEqual(['q3'])
    // Con id del reporte, en cambio, sigue a la pregunta correcta.
    const conIdDelReporte = marcarReportadas(reordenado, [rep({ preguntaId: 'q2', indice: 1 })])
    expect(conIdDelReporte.filter((p) => p.reportada).map((p) => p.pregunta.id)).toEqual(['q2'])
  })
  it('con id en ambos lados y distintos, no se marca aunque el índice coincida', () => {
    expect(marcarReportadas(banco(), [rep({ preguntaId: 'zz', indice: 1 })]).some((p) => p.reportada)).toBe(false)
  })
  it('una guardada no se marca', () => {
    const b = armarBanco([fila(0, 0, conId('q1', '¿Guardada?'), { guardadaId: 5 })], unidades)
    expect(marcarReportadas(b, [rep({ preguntaId: 'q1', quizId: 0, indice: 0 })])[0].reportada).toBeUndefined()
  })
  it('dos reportes de la misma pregunta dan veces 2 y la fecha más nueva', () => {
    const r = marcarReportadas(banco(), [rep({ indice: 0, ultimoEl: '2026-12-05T10:00:00.000Z' }), rep({ preguntaId: 'q1', indice: 0, ultimoEl: '2026-12-09T10:00:00.000Z' })])
    expect(r.find((p) => p.clave === '1:0')?.reportada).toEqual({ veces: 2, ultimoEl: '2026-12-09T10:00:00.000Z' })
  })
  it('no muta la entrada', () => {
    const b = banco()
    const copia = JSON.stringify(b)
    marcarReportadas(b, [rep({ indice: 0 })])
    expect(JSON.stringify(b)).toBe(copia)
  })
})

describe('CU2 · la marca de reportada sobrevive a la deduplicación', () => {
  const conId = (id: string, texto: string) => ({ ...mc(texto), id })
  const rep = (extra: object) => ({ quizId: 1, indice: null, preguntaId: null, veces: 1, ultimoEl: '2026-12-05T10:00:00.000Z', ...extra })
  const marcado = (filas: FilaDelBanco[], reportes: ReturnType<typeof rep>[], filtros = {}) =>
    armarBanco(filas, unidades, filtros, marcasPorHuella(filas.filter((f) => f.guardadaId === undefined), reportes))

  it('una guardada idéntica a una pregunta reportada sale marcada y es la única tarjeta', () => {
    const p = conId('q2', '¿Segunda?')
    const filas = [fila(1, 1, p), fila(0, 0, mc('¿Segunda?'), { guardadaId: 5 })]
    const r = marcado(filas, [rep({ preguntaId: 'q2', indice: 1, veces: 3 })])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ clave: 'g:5', reportada: { veces: 3, ultimoEl: '2026-12-05T10:00:00.000Z' } })
  })
  it('con «solo guardadas» la marca sigue', () => {
    const filas = [fila(1, 1, conId('q2', '¿Segunda?')), fila(0, 0, mc('¿Segunda?'), { guardadaId: 5 })]
    const r = marcado(filas, [rep({ indice: 1 })], { soloGuardadas: true })
    expect(r.map((p) => p.clave)).toEqual(['g:5'])
    expect(r[0].reportada?.veces).toBe(1)
  })
  it('una guardada editada no hereda la marca', () => {
    const filas = [fila(1, 1, conId('q2', '¿Segunda?')), fila(0, 0, mc('¿Segunda, pero editada?'), { guardadaId: 5 })]
    const r = marcado(filas, [rep({ indice: 1 })])
    expect(r.find((p) => p.clave === 'g:5')?.reportada).toBeUndefined()
    expect(r.find((p) => p.clave === '1:1')?.reportada).toBeDefined()
  })
  it('una guardada con el mismo enunciado y otras opciones no hereda la marca', () => {
    const filas = [fila(1, 1, conId('q2', '¿Segunda?')), fila(0, 0, { ...mc('¿Segunda?'), options: ['a', 'z'] }, { guardadaId: 5 })]
    const r = marcado(filas, [rep({ indice: 1 })])
    expect(r.find((p) => p.clave === 'g:5')?.reportada).toBeUndefined()
  })
  it('una guardada con el mismo enunciado y otra respuesta correcta (clave corregida) no hereda la marca', () => {
    const filas = [fila(1, 1, conId('q2', '¿Segunda?')), fila(0, 0, { ...mc('¿Segunda?'), correctAnswer: 1 }, { guardadaId: 5 })]
    const r = marcado(filas, [rep({ indice: 1 })])
    expect(r.find((p) => p.clave === 'g:5')?.reportada).toBeUndefined()
  })
  it('una guardada con las mismas opciones y clave hereda la marca aunque cambie el tema', () => {
    const filas = [fila(1, 1, conId('q2', '¿Segunda?')), fila(0, 0, mc('¿Segunda?', 'otro', 'Otro'), { guardadaId: 5 })]
    const r = marcado(filas, [rep({ indice: 1 })])
    expect(r.find((p) => p.clave === 'g:5')?.reportada?.veces).toBe(1)
  })
  it('dos tareas con la misma pregunta y reportes en la vieja: la que queda lleva la marca con las veces sumadas', () => {
    const filas = [fila(1, 0, conId('q1', '¿Repetida?')), fila(2, 0, conId('q1', '¿Repetida?'))]
    const r = marcado(filas, [
      rep({ quizId: 1, preguntaId: 'q1', veces: 2, ultimoEl: '2026-12-09T10:00:00.000Z' }),
      rep({ quizId: 2, indice: 0, veces: 1, ultimoEl: '2026-12-05T10:00:00.000Z' }),
    ])
    expect(r).toHaveLength(1)
    expect(r[0].clave).toBe('2:0')
    expect(r[0].reportada).toEqual({ veces: 3, ultimoEl: '2026-12-09T10:00:00.000Z' })
  })
  it('un reporte sin id cruza por índice en su tarea y no en la guardada', () => {
    const filas = [fila(1, 0, mc('¿Primera?')), fila(1, 1, mc('¿Segunda?')), fila(0, 1, mc('¿Otra guardada?'), { guardadaId: 9 })]
    const r = marcado(filas, [rep({ indice: 1 })])
    expect(r.filter((p) => p.reportada).map((p) => p.clave)).toEqual(['1:1'])
  })
  it('un reporte de otro cuestionario con el mismo q2 no marca', () => {
    const filas = [fila(1, 1, conId('q2', '¿Segunda?')), fila(0, 0, mc('¿Segunda?'), { guardadaId: 5 })]
    const r = marcado(filas, [rep({ quizId: 2, preguntaId: 'q2', indice: 1 })])
    expect(r.some((p) => p.reportada)).toBe(false)
  })
  it('sin reportes, armarBanco devuelve lo mismo que hoy', () => {
    expect(marcado(FILAS, [])).toEqual(armarBanco(FILAS, unidades))
    expect(armarBanco(FILAS, unidades, {}, new Map())).toEqual(armarBanco(FILAS, unidades))
  })
  it('la huella es la del Banco', () => {
    expect(huellaDelBanco(mc('¿Qué?'))).toBe(huellaDelBanco(mc('¿Qué?', 'otro', 'Otro')))
  })
})
