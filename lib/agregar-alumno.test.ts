import { describe, expect, it } from 'vitest'
import {
  materiaInicial,
  ordenarMaterias,
  validarAlta,
  type FormularioDeAlta,
  type MateriaDelDocente,
  revisarCurso,
} from '@/lib/agregar-alumno'
import { PREPARACION_VACIA } from '@/lib/preparacion'

const m = (id: number, nombre: string, nivel: MateriaDelDocente['nivel'], grado: string | null): MateriaDelDocente => ({
  id,
  nombre,
  nivel,
  grado,
})

const MATERIAS: MateriaDelDocente[] = [
  m(1, 'Química', 'Secundario', '4to Año'),
  m(2, 'matemática', 'Secundario', '3er Año'),
  m(3, 'Análisis I', 'Superior', '1er Año'),
  m(4, 'Biología', 'Secundario', '3er Año'),
  m(5, 'Lengua', 'Primario', '3er Año'),
  m(6, 'Física', 'Secundario', '5to Año'),
  m(7, 'Sin nivel', null, null),
]

const ids = (lista: MateriaDelDocente[]) => lista.map((x) => x.id)

describe('ordenarMaterias (AE2)', () => {
  it('primero nivel y año, después el mismo nivel, después el resto; alfabético sin distinguir mayúsculas', () => {
    const r = ordenarMaterias(MATERIAS, 'Secundario', '3er Año')
    // Mismo nivel y año: Biología, matemática. Mismo nivel: Física, Química. Resto: Análisis I, Lengua, Sin nivel.
    expect(ids(r)).toEqual([4, 2, 6, 1, 3, 5, 7])
  })

  it('con otro nivel, ese nivel va primero', () => {
    const r = ordenarMaterias(MATERIAS, 'Superior', '1er Año')
    expect(r[0].id).toBe(3)
  })

  it('no muta la entrada ni pierde materias', () => {
    const copia = [...MATERIAS]
    const r = ordenarMaterias(MATERIAS, 'Secundario', '3er Año')
    expect(MATERIAS).toEqual(copia)
    expect(r).toHaveLength(MATERIAS.length)
  })

  it('vacío y una sola materia', () => {
    expect(ordenarMaterias([], 'Secundario', '3er Año')).toEqual([])
    expect(ids(ordenarMaterias([MATERIAS[0]], 'Primario', '1er Año'))).toEqual([1])
  })
})

describe('materiaInicial (AE2)', () => {
  it('exactamente una: la preselecciona', () => {
    expect(materiaInicial([MATERIAS[2]])).toBe(3)
  })

  it('ninguna o varias: nada preseleccionado', () => {
    expect(materiaInicial([])).toBeNull()
    expect(materiaInicial(MATERIAS)).toBeNull()
    expect(materiaInicial(MATERIAS.slice(0, 2))).toBeNull()
  })
})

describe('validarAlta (AE2)', () => {
  const con051 = { materias: MATERIAS, hayLa051: true }
  const sin051 = { materias: MATERIAS, hayLa051: false }
  const base: FormularioDeAlta = {
    nombre: 'Juan Prueba',
    nivel: 'Secundario',
    grado: '3er Año',
    materia: { tipo: 'existente', id: 2 },
    preparacion: { tipo: 'mesa', otro: '', fecha: '2026-12-12' },
  }
  const nueva = (extra: Partial<FormularioDeAlta> = {}): FormularioDeAlta => ({
    ...base,
    materia: { tipo: 'nueva', nombre: 'Física' },
    ...extra,
  })
  const errores = (form: FormularioDeAlta, ctx = con051) => {
    const r = validarAlta(form, ctx)
    return r.ok ? null : r.errores
  }

  it('alta completa con materia existente', () => {
    expect(validarAlta(base, con051).ok).toBe(true)
  })

  it('nombre vacío o de espacios: error en nombre', () => {
    expect(errores({ ...base, nombre: '' })).toHaveProperty('nombre')
    expect(errores({ ...base, nombre: '   ' })).toHaveProperty('nombre')
  })

  it('sin materia: error en materia', () => {
    expect(errores({ ...base, materia: null })).toHaveProperty('materia')
  })

  it('materia existente que no es del docente: error en materia', () => {
    expect(errores({ ...base, materia: { tipo: 'existente', id: 999 } })).toHaveProperty('materia')
  })

  it('con materia existente, nivel y año salen de ella aunque el form traiga otros', () => {
    const r = validarAlta({ ...base, nivel: 'Primario', grado: '1er Año', materia: { tipo: 'existente', id: 3 } }, con051)
    expect(r.ok).toBe(true)
    if (r.ok) {
      const datos = r.datos as unknown as Record<string, unknown>
      expect(datos.nivel).toBe('Superior')
      expect(datos.grado).toBe('1er Año')
    }
  })

  it('con materia existente, no exige nivel ni año en el form', () => {
    expect(validarAlta({ ...base, nivel: null, grado: null }, con051).ok).toBe(true)
  })

  it('«Otra materia» con nombre, nivel y año válidos', () => {
    expect(validarAlta(nueva(), con051).ok).toBe(true)
  })

  it('«Otra materia» pide nombre', () => {
    expect(errores(nueva({ materia: { tipo: 'nueva', nombre: '' } }))).toHaveProperty('materia')
    expect(errores(nueva({ materia: { tipo: 'nueva', nombre: '   ' } }))).toHaveProperty('materia')
  })

  it('«Otra materia» sin nivel: error en nivel; sin año: error en grado', () => {
    expect(errores(nueva({ nivel: null }))).toHaveProperty('nivel')
    expect(errores(nueva({ grado: null }))).toHaveProperty('grado')
    expect(errores(nueva({ nivel: null, grado: null }))).toMatchObject({ nivel: expect.any(String), grado: expect.any(String) })
  })

  it('«Otra materia» sin nombre, sin nivel y sin año: los tres errores juntos', () => {
    const e = errores(nueva({ materia: { tipo: 'nueva', nombre: '' }, nivel: null, grado: null }))
    expect(e).toMatchObject({ materia: expect.any(String), nivel: expect.any(String), grado: expect.any(String) })
  })

  it('«Otra materia» con un año que no existe en ese nivel: error en grado', () => {
    expect(errores(nueva({ nivel: 'Superior', grado: '6to Año' }))).toHaveProperty('grado')
    expect(errores(nueva({ nivel: 'Secundario', grado: '7mo Año' }))).toHaveProperty('grado')
    expect(errores(nueva({ grado: 'cualquier cosa' }))).toHaveProperty('grado')
  })

  describe('sin la 051 (válvula)', () => {
    it('una materia existente vale, y la preparación se ignora', () => {
      const r = validarAlta({ ...base, preparacion: { tipo: 'otro', otro: '', fecha: 'no es fecha' } }, sin051)
      expect(r.ok).toBe(true)
    })

    it('«Otra materia» se rechaza', () => {
      expect(errores(nueva(), sin051)).toHaveProperty('materia')
    })
  })

  describe('qué prepara y fecha', () => {
    it('es opcional: sin tipo ni fecha vale', () => {
      expect(validarAlta({ ...base, preparacion: PREPARACION_VACIA }, con051).ok).toBe(true)
    })

    it('«Otro» acepta texto corto', () => {
      expect(validarAlta({ ...base, preparacion: { tipo: 'otro', otro: 'Recuperatorio', fecha: null } }, con051).ok).toBe(true)
    })

    it('«Otro» sin texto o demasiado largo: error en preparacion', () => {
      expect(errores({ ...base, preparacion: { tipo: 'otro', otro: '', fecha: null } })).toHaveProperty('preparacion')
      expect(errores({ ...base, preparacion: { tipo: 'otro', otro: 'x'.repeat(200), fecha: null } })).toHaveProperty('preparacion')
    })

    it('fecha opcional pero válida: la inválida da error en fecha', () => {
      expect(validarAlta({ ...base, preparacion: { tipo: 'mesa', otro: '', fecha: null } }, con051).ok).toBe(true)
      expect(errores({ ...base, preparacion: { tipo: 'mesa', otro: '', fecha: '2026-02-30' } })).toHaveProperty('fecha')
      expect(errores({ ...base, preparacion: { tipo: 'mesa', otro: '', fecha: '12/12/2026' } })).toHaveProperty('fecha')
    })
  })

  it('fecha fuera de rango (2099 o 2020): error en fecha; sin la 051 se ignora', () => {
    for (const fecha of ['2099-01-01', '2020-01-01']) {
      expect(errores({ ...base, preparacion: { tipo: 'mesa', otro: '', fecha } })).toHaveProperty('fecha')
    }
    expect(validarAlta({ ...base, preparacion: { tipo: 'mesa', otro: '', fecha: '2099-01-01' } }, sin051).ok).toBe(true)
  })

  it('devuelve todos los errores juntos, no solo el primero', () => {
    const e = errores({ ...base, nombre: '', materia: null })
    expect(e).toMatchObject({ nombre: expect.any(String), materia: expect.any(String) })
  })
})

describe('revisarCurso (EQB28.1)', () => {
  const dos = [{ id: 1 }, { id: 2 }]
  it('con dos o más hay que elegir; con uno o ninguno, no', () => {
    expect(revisarCurso(dos, null).ok).toBe(false)
    expect(revisarCurso([{ id: 1 }], null)).toEqual({ ok: true, id: null })
    expect(revisarCurso([], null)).toEqual({ ok: true, id: null })
  })
  it('sólo vale un curso de la lista', () => {
    expect(revisarCurso(dos, 2)).toEqual({ ok: true, id: 2 })
    expect(revisarCurso(dos, 9).ok).toBe(false)
    expect(revisarCurso([], 9).ok).toBe(false)
  })
})
