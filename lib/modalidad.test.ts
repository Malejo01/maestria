import { describe, expect, it } from 'vitest'
import { decidirIngresoPorCodigo } from './planes'
import { entraOtroParticular, normalizarModalidad, tipoDeLugar, usaCursos } from './modalidad'

describe('tipoDeLugar (AC1)', () => {
  it('particular: todos cuentan como particulares, también los del link', () => {
    expect(tipoDeLugar('particular', 'invitacion')).toBe('particular')
    expect(tipoDeLugar('particular', 'codigo')).toBe('particular')
    expect(usaCursos('particular')).toBe(false)
  })
  it('curso: la regla B1 (el que sumó el docente es particular; el del link, de curso)', () => {
    expect(tipoDeLugar('curso', 'invitacion')).toBe('particular')
    expect(tipoDeLugar('curso', 'codigo')).toBe('curso')
    expect(usaCursos('curso')).toBe(true)
  })
  it('sin dato (null): igual que curso, la regla de siempre', () => {
    expect(tipoDeLugar(null, 'invitacion')).toBe('particular')
    expect(tipoDeLugar(null, 'codigo')).toBe('curso')
    expect(usaCursos(null)).toBe(true)
  })
  it('normalizarModalidad acepta sólo las dos', () => {
    expect(normalizarModalidad(' Particular ')).toBe('particular')
    expect(normalizarModalidad('curso')).toBe('curso')
    expect(normalizarModalidad('aula')).toBeNull()
    expect(normalizarModalidad(null)).toBeNull()
  })
  it('el particular que ya tiene más de 2 los conserva: sólo se frena el siguiente', () => {
    expect(entraOtroParticular(1, 2)).toBe(true)
    expect(entraOtroParticular(2, 2)).toBe(false)
    expect(entraOtroParticular(5, 2)).toBe(false)
  })
})

describe('decidirIngresoPorCodigo (AC1): el 3.er alumno que entra por el link', () => {
  const gratis = { estado: 'gratis' as const, tipo: 'particular' as const, nivel: 0, otrosCursosConAlumnos: 0, env: {} }
  it('un particular con 2 alumnos no suma un 3.º por el link', () => {
    expect(decidirIngresoPorCodigo({ ...gratis, modalidad: 'particular', alumnos: 2, enEsteCurso: 2 })).toBe('sin_lugar')
    expect(decidirIngresoPorCodigo({ ...gratis, modalidad: 'particular', alumnos: 1, enEsteCurso: 1 })).toBe(true)
  })
  it('uno de curso sí (curso de hasta 35)', () => {
    expect(decidirIngresoPorCodigo({ ...gratis, modalidad: 'curso', alumnos: 2, enEsteCurso: 2 })).toBe(true)
    expect(decidirIngresoPorCodigo({ ...gratis, modalidad: 'curso', alumnos: 35, enEsteCurso: 35 })).toBe('curso_completo')
  })
  it('sin dato, como hoy: entra (B1)', () => {
    expect(decidirIngresoPorCodigo({ ...gratis, modalidad: null, alumnos: 2, enEsteCurso: 2 })).toBe(true)
  })
  it('con un plan pago, el cupo del nivel (la modalidad no cambia nada)', () => {
    const pago = { estado: 'activo' as const, tipo: 'particular' as const, nivel: 1, otrosCursosConAlumnos: 0, env: {}, enEsteCurso: 0 }
    expect(decidirIngresoPorCodigo({ ...pago, modalidad: 'particular', alumnos: 4 })).toBe(true)
    expect(decidirIngresoPorCodigo({ ...pago, modalidad: 'particular', alumnos: 5 })).toBe('sin_lugar')
    expect(decidirIngresoPorCodigo({ ...pago, modalidad: null, alumnos: 5 })).toBe('sin_lugar')
  })
  it('exento: siempre entra; vencido: nunca', () => {
    expect(decidirIngresoPorCodigo({ ...gratis, estado: 'exento', modalidad: 'particular', alumnos: 99, enEsteCurso: 0 })).toBe(true)
    expect(decidirIngresoPorCodigo({ ...gratis, estado: 'vencido', modalidad: 'particular', alumnos: 3, enEsteCurso: 0 })).toBe('sin_lugar')
  })
})

describe('LS4 · una sola regla de quién es particular', () => {
  it('con modalidad particular todos lo son; con curso o sin dato, el que sumó el docente', async () => {
    const { esPertenenciaParticular, conParticularSegunModalidad } = await import('./modalidad')
    expect(esPertenenciaParticular({ particular: false }, 'particular')).toBe(true)
    expect(esPertenenciaParticular({ particular: false }, 'curso')).toBe(false)
    expect(esPertenenciaParticular({ particular: false }, null)).toBe(false)
    expect(esPertenenciaParticular({ particular: true }, 'curso')).toBe(true)
    const filas = [{ grupoId: 1, particular: false }, { grupoId: 2, particular: true }]
    expect(conParticularSegunModalidad(filas, 'particular').map((f) => f.particular)).toEqual([true, true])
    // EQD5.1: para quien trabaja SÓLO con cursos, a quien sumó o importó está en su curso (como en «Esta semana», EQB27.3).
    expect(conParticularSegunModalidad(filas, 'curso').map((f) => f.particular)).toEqual([false, false])
    expect(conParticularSegunModalidad(filas, null)).toEqual(filas)
    expect(filas.map((f) => f.particular)).toEqual([false, true])
  })
  it('esParticular de la lista coincide con «Esta semana» una vez alineadas las pertenencias', async () => {
    const { esParticular } = await import('./buscar-alumno')
    const { esSoloParticular } = await import('./esta-semana')
    const { conParticularSegunModalidad } = await import('./modalidad')
    const alumno = { clave: 'a', userId: 'u', pendiente: null, nombre: 'Ana', pertenencias: [{ grupoId: 1, grupo: 'A', materia: 'M', particular: false }] }
    for (const m of ['particular', 'curso', null] as const) {
      const alineado = { ...alumno, pertenencias: conParticularSegunModalidad(alumno.pertenencias, m) }
      expect(esParticular(alineado)).toBe(esSoloParticular(alumno, m))
    }
  })
  it.each([
    ['sólo particulares', 'particular', null, [true, true]],
    ['particulares, mirando «las dos»', 'particular', 'ambos', [true, true]],
    ['sólo cursos, sin preferencia', 'curso', null, [false, false]],
    ['sólo cursos', 'curso', 'cursos', [false, false]],
    ['las dos: conserva «Particulares»', 'curso', 'ambos', [false, true]],
    ['modalidad curso con el inicio en alumnos: también', 'curso', 'alumnos', [false, true]],
    ['sin dato de modalidad', null, null, [false, true]],
    ['sin dato de modalidad, mirando cursos', null, 'cursos', [false, true]],
  ] as const)('EQD5.1: %s', async (_caso, modalidad, inicio, esperado) => {
    const { conParticularSegunModalidad } = await import('./modalidad')
    const { esSoloParticular } = await import('./esta-semana')
    const filas = [{ grupoId: 1, particular: false }, { grupoId: 2, particular: true }]
    expect(conParticularSegunModalidad(filas, modalidad, inicio).map((f) => f.particular)).toEqual(esperado)
    // «Esta semana» dice lo mismo que la lista y el buscador, alumno por alumno.
    expect(filas.map((f) => esSoloParticular({ pertenencias: [f] }, modalidad, inicio))).toEqual(esperado)
    expect(esSoloParticular({ pendiente: { invitacionId: 1 }, pertenencias: [filas[1]] }, modalidad, inicio)).toBe(esperado[1])
  })
  it('EQD5.1: en curso, el importado que todavía no entró va en la sección de su curso', async () => {
    const { agruparEnSecciones, etiquetasDe } = await import('./buscar-alumno')
    const { conParticularSegunModalidad } = await import('./modalidad')
    const importado = { clave: 'i', userId: null, pendiente: { invitacionId: 1, codigo: 'X' }, nombre: 'Ana', pertenencias: conParticularSegunModalidad([{ grupoId: 1, grupo: '3.º B', materia: 'Matemática', particular: true }], 'curso') }
    expect(agruparEnSecciones([importado], { tipo: 'todos' }).map((s) => s.titulo)).toEqual(['Matemática · 3.º B'])
    expect(etiquetasDe(importado)).toEqual(['Matemática · 3.º B'])
  })
})
