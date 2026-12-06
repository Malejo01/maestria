import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { fijarTemasAbiertos, olvidarLa056, temasAbiertosParaElAlumno, temasDeLaPracticaDelGrupo, tieneLa056 } from './practica-temas-server'

const consulta = (strings: TemplateStringsArray) => strings.join('?')
const units = [
  { id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Suma' }, { id: 't2', name: 'Resta' }] },
  { id: 'u2', name: 'Geometría', topics: [{ id: 't3', name: 'Áreas' }] },
]

function base(o: { columna: boolean; filas?: Record<string, unknown>[] }) {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
    const t = consulta(strings)
    if (t.includes('information_schema.columns')) return [{ existe: o.columna }]
    if (t.includes('UPDATE')) return [{ id: 4 }]
    return o.filas ?? []
  })
}
const escrituras = () => sqlMock.mock.calls.filter(([s]) => consulta(s as TemplateStringsArray).includes('UPDATE'))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa056()
})

describe('AK1 · la válvula de la 056', () => {
  it('sin la columna: no hay opción, nada se escribe y el alumno no tiene límite', async () => {
    base({ columna: false, filas: [{ units, practica_temas: null }] })
    expect(await tieneLa056()).toBe(false)
    expect((await temasDeLaPracticaDelGrupo(4))?.disponible).toBe(false)
    expect(await fijarTemasAbiertos(4, 'doc', ['t1'])).toEqual({ ok: false, motivo: 'sin_migracion' })
    expect(await temasAbiertosParaElAlumno('ana', 9)).toBeNull()
    expect(escrituras()).toHaveLength(0)
  })

  it('con la columna: el temario y lo abierto', async () => {
    base({ columna: true, filas: [{ units, practica_temas: ['t1'] }] })
    expect(await temasDeLaPracticaDelGrupo(4)).toEqual({ disponible: true, unidades: units, abiertos: ['t1'], ejercicios: {} })
  })
})

describe('AQ2 · ejercicios de la semana por tema', () => {
  it('se emparejan por nombre y, si la lectura falla, el resto sigue igual', async () => {
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      const t = consulta(strings)
      if (t.includes('information_schema.columns')) return [{ existe: true }]
      if (t.includes('quiz_answers')) return [{ topic_name: 'suma', total: 6 }, { topic_name: 'Tema viejo', total: 2 }]
      return [{ units, practica_temas: null }]
    })
    expect((await temasDeLaPracticaDelGrupo(4))?.ejercicios).toEqual({ t1: 6 })
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      const t = consulta(strings)
      if (t.includes('information_schema.columns')) return [{ existe: true }]
      if (t.includes('quiz_answers')) throw new Error('x')
      return [{ units, practica_temas: null }]
    })
    expect(await temasDeLaPracticaDelGrupo(4)).toEqual({ disponible: true, unidades: units, abiertos: null, ejercicios: {} })
  })
})

describe('AK1 · temas abiertos que ya no están en el programa', () => {
  it('el docente ve sólo los vivos; si no queda ninguno, todo el temario', async () => {
    base({ columna: true, filas: [{ units, practica_temas: ['t1', 'viejo'] }] })
    expect((await temasDeLaPracticaDelGrupo(4))?.abiertos).toEqual(['t1'])
    base({ columna: true, filas: [{ units, practica_temas: ['viejo'] }] })
    expect((await temasDeLaPracticaDelGrupo(4))?.abiertos).toBeNull()
  })
  it('el alumno: sin ningún vivo, sin límite', async () => {
    base({ columna: true, filas: [{ units, practica_temas: ['viejo'] }] })
    expect(await temasAbiertosParaElAlumno('ana', 9)).toBeNull()
  })
})

describe('AK1 · fijarTemasAbiertos', () => {
  it('valida contra el programa del grupo y escribe sólo con dueño', async () => {
    base({ columna: true, filas: [{ units }] })
    expect(await fijarTemasAbiertos(4, 'doc', ['t3'])).toEqual({ ok: true, abiertos: ['t3'] })
    expect(escrituras()).toHaveLength(1)
    const [strings, ...valores] = escrituras()[0]
    expect(consulta(strings as TemplateStringsArray)).toContain('teacher_id =')
    expect(valores).toContain('doc')
    expect(valores).toContain(JSON.stringify(['t3']))
  })

  it('un tema ajeno al programa no escribe', async () => {
    base({ columna: true, filas: [{ units }] })
    expect(await fijarTemasAbiertos(4, 'doc', ['zzz'])).toEqual({ ok: false, motivo: 'fuera_del_temario' })
    expect(escrituras()).toHaveLength(0)
  })

  it('un grupo que no es del docente (la consulta no trae filas) no escribe', async () => {
    base({ columna: true, filas: [] })
    expect(await fijarTemasAbiertos(4, 'otro', ['t1'])).toEqual({ ok: false, motivo: 'no_es_suyo' })
    expect(escrituras()).toHaveLength(0)
  })

  it('elegir todos o null guarda NULL (todo el temario)', async () => {
    base({ columna: true, filas: [{ units }] })
    expect(await fijarTemasAbiertos(4, 'doc', ['t1', 't2', 't3'])).toEqual({ ok: true, abiertos: null })
    expect(await fijarTemasAbiertos(4, 'doc', null)).toEqual({ ok: true, abiertos: null })
    expect(escrituras()[0].slice(1)).toContain(null)
  })
})

describe('AK1 · temasAbiertosParaElAlumno', () => {
  it('sin grupos con ese programa: sin límite', async () => {
    base({ columna: true, filas: [] })
    expect(await temasAbiertosParaElAlumno('ana', 9)).toBeNull()
  })
  it('un grupo con lista: esa lista', async () => {
    base({ columna: true, filas: [{ units, practica_temas: ['t1'] }] })
    expect(await temasAbiertosParaElAlumno('ana', 9)).toEqual(['t1'])
  })
  it('dos grupos: la unión; si uno abre todo, sin límite', async () => {
    base({ columna: true, filas: [{ units, practica_temas: ['t1'] }, { units, practica_temas: ['t3'] }] })
    expect((await temasAbiertosParaElAlumno('ana', 9))?.sort()).toEqual(['t1', 't3'])
    base({ columna: true, filas: [{ units, practica_temas: ['t1'] }, { units, practica_temas: null }] })
    expect(await temasAbiertosParaElAlumno('ana', 9)).toBeNull()
  })
})
