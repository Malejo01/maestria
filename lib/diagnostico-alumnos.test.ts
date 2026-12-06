import { describe, expect, it } from 'vitest'
import {
  aciertoDeAlumno,
  estadoDeCuestionario,
  estadoDeDiagnostico,
  resultadosPorAlumno,
  tipoDeDiagnostico,
  type AlumnoDelGrupo,
  type TemaDelDiagnostico,
} from './diagnostico-alumnos'
import type { ResultadoDeTema } from './diagnostico-resultados'

const temas: TemaDelDiagnostico[] = [
  { temaId: 't1', nombre: 'Naturales', unidadId: 'u1' },
  { temaId: 't2', nombre: 'Enteros', unidadId: 'u1' },
  { temaId: 't3', nombre: 'Fracciones', unidadId: 'u2' },
]
const res = (temaId: string, bien: number, total: number, estado: ResultadoDeTema['estado']): ResultadoDeTema => ({
  temaId,
  nombre: temaId,
  unidadId: null,
  bien,
  total,
  estado,
})
const alumno = (userId: string, nombre: string, invitado = false): AlumnoDelGrupo => ({ userId, nombre, invitado })

describe('resultadosPorAlumno', () => {
  it('grupo vacío o sin temas: nada que informar, sin romper', () => {
    expect(resultadosPorAlumno([], temas, new Map())).toEqual({ alumnos: [], rindieron: 0, noRindieron: 0 })
    const sinTemas = resultadosPorAlumno([alumno('a', 'Ana')], [], new Map())
    expect(sinTemas.alumnos[0].estado).toBe('no_rindio')
    expect(sinTemas.alumnos[0].total).toBe(0)
  })

  it('completo, a medias y no rindió', () => {
    const r = new Map<string, ResultadoDeTema[]>([
      ['a', [res('t1', 2, 2, 'acerto'), res('t2', 0, 2, 'fallo'), res('t3', 1, 1, 'acerto')]],
      ['b', [res('t1', 1, 2, 'fallo')]],
    ])
    const rep = resultadosPorAlumno([alumno('a', 'Ana'), alumno('b', 'Beto'), alumno('c', 'Carla')], temas, r)
    const por = Object.fromEntries(rep.alumnos.map((x) => [x.userId, x]))
    expect(por.a.estado).toBe('completo')
    expect(por.b.estado).toBe('a_medias')
    expect(por.c.estado).toBe('no_rindio')
    expect(por.a.bien).toBe(3)
    expect(por.a.total).toBe(5)
    expect(por.a.fallados).toEqual(['t2'])
    expect(por.b.fallados).toEqual(['t1'])
    expect(por.b.temas.map((t) => t.resultado === null)).toEqual([false, true, true])
    expect(por.c.fallados).toEqual([])
    expect(rep.rindieron).toBe(2)
    expect(rep.noRindieron).toBe(1)
  })

  it('los invitados cuentan igual que los de cuenta y conservan la marca', () => {
    const r = new Map([['g1', [res('t1', 2, 2, 'acerto'), res('t2', 2, 2, 'acerto'), res('t3', 1, 1, 'acerto')]]])
    const rep = resultadosPorAlumno([alumno('g1', 'Invitado Uno', true), alumno('u1', 'Con Cuenta')], temas, r)
    expect(rep.rindieron).toBe(1)
    expect(rep.alumnos[0]).toMatchObject({ userId: 'g1', invitado: true, estado: 'completo' })
  })

  it('orden: los que rindieron primero, cada tramo por nombre sin importar tildes ni mayúsculas', () => {
    const r = new Map([
      ['z', [res('t1', 1, 1, 'acerto')]],
      ['m', [res('t1', 1, 1, 'acerto')]],
    ])
    const rep = resultadosPorAlumno(
      [alumno('x', 'zeta sin rendir'), alumno('z', 'Zoe'), alumno('y', 'Álvaro sin rendir'), alumno('m', 'maría')],
      temas,
      r,
    )
    expect(rep.alumnos.map((a) => a.userId)).toEqual(['m', 'z', 'y', 'x'])
  })

  it('un tema repetido en los cuestionarios cuenta una vez; resultados de temas ajenos al diagnóstico no suman', () => {
    const r = new Map([['a', [res('t1', 1, 1, 'acerto'), res('otro', 0, 5, 'fallo')]]])
    const rep = resultadosPorAlumno([alumno('a', 'Ana')], [...temas, temas[0]], r)
    expect(rep.alumnos[0].temas).toHaveLength(3)
    expect(rep.alumnos[0].total).toBe(1)
    expect(rep.alumnos[0].fallados).toEqual([])
  })

  it('un resultado «sin responder» no es fallo', () => {
    const r = new Map([['a', [res('t1', 0, 0, 'sin_responder' as ResultadoDeTema['estado'])]]])
    const rep = resultadosPorAlumno([alumno('a', 'Ana')], temas, r)
    expect(rep.alumnos[0].fallados).toEqual([])
    expect(rep.alumnos[0].estado).toBe('a_medias')
  })

  it('no muta lo que recibe', () => {
    const grupo = [alumno('b', 'Beto'), alumno('a', 'Ana')]
    resultadosPorAlumno(grupo, temas, new Map())
    expect(grupo.map((g) => g.userId)).toEqual(['b', 'a'])
  })
})

describe('aciertoDeAlumno', () => {
  it('«7 de 9»', () => expect(aciertoDeAlumno({ bien: 7, total: 9 })).toBe('7 de 9'))
  it('0 de N sigue siendo un dato', () => expect(aciertoDeAlumno({ bien: 0, total: 4 })).toBe('0 de 4'))
  it('sin preguntas: null', () => expect(aciertoDeAlumno({ bien: 0, total: 0 })).toBeNull())
})

describe('estadoDeCuestionario', () => {
  const ahora = new Date('2026-11-29T12:00:00Z')
  it('sin asignación: por aprobar, aunque tenga fecha', () => {
    expect(estadoDeCuestionario({ asignado: false, venceEl: null }, ahora)).toBe('por_aprobar')
    expect(estadoDeCuestionario({ asignado: false, venceEl: '2020-01-01' }, ahora)).toBe('por_aprobar')
  })
  it('asignado sin fecha o con fecha futura: abierto', () => {
    expect(estadoDeCuestionario({ asignado: true, venceEl: null }, ahora)).toBe('abierto')
    expect(estadoDeCuestionario({ asignado: true, venceEl: '2026-12-01T00:00:00Z' }, ahora)).toBe('abierto')
  })
  it('asignado con fecha vencida (texto o Date): cerrado', () => {
    expect(estadoDeCuestionario({ asignado: true, venceEl: '2026-11-29T11:59:59Z' }, ahora)).toBe('cerrado')
    expect(estadoDeCuestionario({ asignado: true, venceEl: new Date('2026-01-01') }, ahora)).toBe('cerrado')
  })
  it('el borde: vence exactamente ahora todavía está abierto', () => {
    expect(estadoDeCuestionario({ asignado: true, venceEl: ahora }, ahora)).toBe('abierto')
  })
})

describe('estadoDeDiagnostico', () => {
  it('sin cuestionarios o todo por aprobar: por aprobar', () => {
    expect(estadoDeDiagnostico([])).toBe('por_aprobar')
    expect(estadoDeDiagnostico(['por_aprobar', 'por_aprobar'])).toBe('por_aprobar')
  })
  it('algo abierto manda, aunque haya cerrados o por aprobar', () => {
    expect(estadoDeDiagnostico(['cerrado', 'abierto', 'por_aprobar'])).toBe('abierto')
  })
  it('sin abiertos pero con cerrados: cerrado, aunque falte aprobar alguno', () => {
    expect(estadoDeDiagnostico(['cerrado', 'por_aprobar'])).toBe('cerrado')
    expect(estadoDeDiagnostico(['cerrado'])).toBe('cerrado')
  })
})

describe('tipoDeDiagnostico', () => {
  it('títulos que arma el sistema: diagnóstico', () => {
    expect(tipoDeDiagnostico(['Diagnóstico · Física · Unidad I'])).toBe('diagnostico')
    expect(tipoDeDiagnostico(['Diagnóstico integral · Matemática'])).toBe('diagnostico')
  })
  it('un título propio: práctica', () => {
    expect(tipoDeDiagnostico(['Práctica parcial · Unidad III'])).toBe('practica')
  })
  it('mayúsculas, espacios y sin tilde no cambian el resultado', () => {
    expect(tipoDeDiagnostico(['DIAGNÓSTICO · X'])).toBe('diagnostico')
    expect(tipoDeDiagnostico(['  diagnostico · X'])).toBe('diagnostico')
    expect(tipoDeDiagnostico(['   Práctica  '])).toBe('practica')
  })
  it('sin títulos o vacío: diagnóstico (el valor por defecto)', () => {
    expect(tipoDeDiagnostico([])).toBe('diagnostico')
    expect(tipoDeDiagnostico(['   '])).toBe('diagnostico')
  })
  it('sólo mira el primero', () => {
    expect(tipoDeDiagnostico(['Práctica A', 'Diagnóstico B'])).toBe('practica')
  })
  it('borde conocido: una práctica titulada «Diagnóstico de…» se lee como diagnóstico', () => {
    expect(tipoDeDiagnostico(['Diagnóstico de fracciones (práctica)'])).toBe('diagnostico')
  })
  it('«Diagnósticos previos» también empieza por Diagnóstico', () => {
    expect(tipoDeDiagnostico(['Diagnósticos previos'])).toBe('diagnostico')
  })
})

describe('tipoDeDiagnostico con la columna variante (AQ5, migración 062)', () => {
  it('la columna manda sobre el título', () => {
    expect(tipoDeDiagnostico(['Diagnóstico · X'], ['practica'])).toBe('practica')
    expect(tipoDeDiagnostico(['Práctica parcial'], ['diagnostico'])).toBe('diagnostico')
  })
  it('sin la columna (null, undefined, vacío o un valor raro) cae a la regla del título', () => {
    expect(tipoDeDiagnostico(['Práctica parcial'], [null])).toBe('practica')
    expect(tipoDeDiagnostico(['Diagnóstico · X'], [undefined])).toBe('diagnostico')
    expect(tipoDeDiagnostico(['Práctica parcial'], ['otra cosa'])).toBe('practica')
    expect(tipoDeDiagnostico(['Práctica parcial'])).toBe('practica')
  })
})
