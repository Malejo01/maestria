import { describe, expect, it } from 'vitest'
import { LARGO_MAXIMO_NOMBRE_DE_MATERIA, avisoDeProgramaPendiente, esMateriaPendiente, leerMateriaPendiente } from '@/lib/materia-pendiente'

describe('esMateriaPendiente (AE1)', () => {
  it('es pendiente sin unidades, en cualquier forma de vacío', () => {
    expect(esMateriaPendiente(null)).toBe(true)
    expect(esMateriaPendiente(undefined)).toBe(true)
    expect(esMateriaPendiente([])).toBe(true)
    expect(esMateriaPendiente('[]')).toBe(true)
    expect(esMateriaPendiente('null')).toBe(true)
  })

  it('no es pendiente con unidades, como arreglo o como JSON en texto', () => {
    expect(esMateriaPendiente([{ title: 'Unidad 1' }])).toBe(false)
    expect(esMateriaPendiente('[{"title":"Unidad 1"}]')).toBe(false)
  })

  it('un texto que no es JSON o un valor raro no se toma por pendiente, y nunca lanza', () => {
    expect(esMateriaPendiente('no es json')).toBe(false)
    expect(esMateriaPendiente('{')).toBe(false)
    expect(esMateriaPendiente({})).toBe(false)
    expect(esMateriaPendiente(0)).toBe(false)
    expect(() => esMateriaPendiente(Symbol('x'))).not.toThrow()
  })
})

describe('avisoDeProgramaPendiente (AE3)', () => {
  const mat = (id: number, nombre: string, pendiente: boolean) => ({ id, nombre, pendiente })

  it('sin materias, o ninguna pendiente: null', () => {
    expect(avisoDeProgramaPendiente([])).toBeNull()
    expect(avisoDeProgramaPendiente([mat(1, 'Matemática', false), mat(2, 'Lengua', false)])).toBeNull()
  })

  it('una pendiente: su id y un texto que nombra la materia', () => {
    const r = avisoDeProgramaPendiente([mat(1, 'Matemática', false), mat(2, 'Física', true)])
    expect(r?.materiaId).toBe(2)
    expect(r?.texto).toContain('Física')
  })

  it('varias pendientes: la primera', () => {
    const r = avisoDeProgramaPendiente([mat(3, 'Química', true), mat(2, 'Física', true)])
    expect(r?.materiaId).toBe(3)
    expect(r?.texto).toContain('Química')
  })

  it('no muta la entrada', () => {
    const lista = [mat(2, 'Física', true), mat(1, 'Lengua', false)]
    const copia = JSON.parse(JSON.stringify(lista))
    avisoDeProgramaPendiente(lista)
    expect(lista).toEqual(copia)
  })
})

describe('leerMateriaPendiente (AE1)', () => {
  const base = { nombre: 'Física', nivel: 'Secundario', grado: '3° año' }

  it('caso válido: recorta y junta espacios en el nombre', () => {
    const r = leerMateriaPendiente({ ...base, nombre: '  Física   II ' })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.datos.nombre).toBe('Física II')
      expect(r.datos.nivel).toBe('Secundario')
      expect(r.datos.grado).toBe('3er Año')
    }
  })

  it('nombre vacío, solo espacios o que no es texto: motivo «nombre»', () => {
    for (const nombre of ['', '   ', undefined, 7]) {
      expect(leerMateriaPendiente({ ...base, nombre })).toEqual({ ok: false, motivo: 'nombre' })
    }
  })

  it('nivel inválido: motivo «nivel»', () => {
    for (const nivel of ['Terciario', 'secundario', '', null, 3, undefined]) {
      expect(leerMateriaPendiente({ ...base, nivel })).toEqual({ ok: false, motivo: 'nivel' })
    }
  })

  it('grado vacío o que no es texto: motivo «grado»', () => {
    for (const grado of ['', '   ', 3, undefined]) {
      expect(leerMateriaPendiente({ ...base, grado })).toEqual({ ok: false, motivo: 'grado' })
    }
  })

  it('un grado que no está en GRADOS_POR_NIVEL[nivel] da motivo «grado»', () => {
    expect(leerMateriaPendiente({ ...base, grado: 'cualquier cosa' })).toEqual({ ok: false, motivo: 'grado' })
    // Secundario llega a 6.º; Superior a 5.º; Primario a 7.º.
    expect(leerMateriaPendiente({ ...base, grado: '7mo Año' })).toEqual({ ok: false, motivo: 'grado' })
    expect(leerMateriaPendiente({ ...base, nivel: 'Superior', grado: '6to Año' })).toEqual({ ok: false, motivo: 'grado' })
    expect(leerMateriaPendiente({ ...base, nivel: 'Primario', grado: '7mo Año' }).ok).toBe(true)
    expect(leerMateriaPendiente({ ...base, nivel: 'Superior', grado: '5to Año' }).ok).toBe(true)
  })

  it('el nombre se corta al largo máximo', () => {
    const r = leerMateriaPendiente({ ...base, nombre: 'x'.repeat(LARGO_MAXIMO_NOMBRE_DE_MATERIA + 20) })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.datos.nombre).toHaveLength(LARGO_MAXIMO_NOMBRE_DE_MATERIA)
  })

  it('nunca lanza con null, undefined o vacío', () => {
    expect(() => leerMateriaPendiente(null)).not.toThrow()
    expect(() => leerMateriaPendiente(undefined)).not.toThrow()
    expect(leerMateriaPendiente({}).ok).toBe(false)
    expect(leerMateriaPendiente(null).ok).toBe(false)
  })
})
