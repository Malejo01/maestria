import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, llamadas, estado } = vi.hoisted(() => {
  const llamadas: { texto: string; valores: unknown[] }[] = []
  const estado = { con051: false, existente: false }
  const sqlMock = vi.fn(async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?')
    llamadas.push({ texto, valores })
    if (texto.includes('information_schema.columns')) return estado.con051 ? [{ x: 1 }] : []
    if (texto.includes('INSERT INTO teacher_programs')) return [{ id: 42 }]
    if (texto.includes('teacher_programs') && /SELECT/i.test(texto)) return estado.existente ? [{ id: 7 }] : []
    return []
  })
  return { sqlMock, llamadas, estado }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { METODOLOGIA_PENDIENTE } from '@/lib/materia-pendiente'
import { crearMateriaPendiente } from './materia-pendiente-server'
import { olvidarLa051 } from './preparacion-server'

const inserts = () => llamadas.filter((l) => l.texto.includes('INSERT INTO teacher_programs'))
const valida = { nombre: ' Física ', nivel: 'Secundario', grado: '3° año' }

beforeEach(() => {
  llamadas.length = 0
  estado.con051 = false
  estado.existente = false
  olvidarLa051()
})

describe('crearMateriaPendiente (AE1)', () => {
  it('sin la 051: sin051 y no inserta nada', async () => {
    expect(await crearMateriaPendiente('docente', valida)).toEqual({ ok: false, motivo: 'sin051' })
    expect(inserts()).toHaveLength(0)
  })

  it('con la 051 inserta la materia con units vacío y devuelve su id', async () => {
    estado.con051 = true
    expect(await crearMateriaPendiente('docente', valida)).toEqual({ ok: true, id: 42 })
    expect(inserts()).toHaveLength(1)
    expect(inserts()[0].texto).toContain("'[]'::jsonb")
    expect(inserts()[0].valores).toEqual(expect.arrayContaining(['docente', 'Física', 'Secundario']))
  })

  it('si ya existe una pendiente igual del mismo docente, devuelve su id sin insertar', async () => {
    estado.con051 = true
    estado.existente = true
    expect(await crearMateriaPendiente('docente', { ...valida, nombre: 'FÍSICA' })).toEqual({ ok: true, id: 7 })
    expect(inserts()).toHaveLength(0)
    const busqueda = llamadas.find((l) => l.texto.includes('teacher_programs') && /SELECT/i.test(l.texto))
    expect(busqueda?.valores).toContain('docente')
    expect(busqueda?.texto).toMatch(/lower/i)
    expect(busqueda?.texto).toContain("'[]'")
  })

  it('el perfil pedagógico lleva METODOLOGIA_PENDIENTE como metodología', async () => {
    estado.con051 = true
    await crearMateriaPendiente('docente', valida)
    const perfil = inserts()[0].valores.find((v) => typeof v === 'string' && v.includes('"methodology"')) as string
    expect(JSON.parse(perfil).methodology).toBe(METODOLOGIA_PENDIENTE)
  })

  it('sin una igual, inserta', async () => {
    estado.con051 = true
    estado.existente = false
    expect(await crearMateriaPendiente('docente', valida)).toEqual({ ok: true, id: 42 })
    expect(inserts()).toHaveLength(1)
  })

  it('con la 051 y datos inválidos devuelve el motivo y no inserta', async () => {
    estado.con051 = true
    expect(await crearMateriaPendiente('docente', { ...valida, nombre: '' })).toEqual({ ok: false, motivo: 'nombre' })
    expect(await crearMateriaPendiente('docente', { ...valida, nivel: 'X' })).toEqual({ ok: false, motivo: 'nivel' })
    expect(await crearMateriaPendiente('docente', { ...valida, grado: '' })).toEqual({ ok: false, motivo: 'grado' })
    expect(inserts()).toHaveLength(0)
  })
})
