import { FICHA_ALUMNO } from './textos'
import { describe, expect, it } from 'vitest'
import {
  armarFilas,
  armarTemas,
  chipsDeFila,
  diasDesde,
  elegirSugerencia,
  estadoDeTema,
  haceCuanto,
  normalizarNombre,
  contarLugares,
  invitacionesSinUsar,
  rutaDelListado,
  lugaresPorGrupo,
  armarQuitados,
  nuncaRespondieron,
  ultimaActividad,
  RESPUESTAS_PARA_DOMINADO,
  RESPUESTAS_PARA_FLOJO,
  resumir,
  resumirTemas,
  temaCorto,
  type ActividadCruda,
  type InvitacionCruda,
  type MiembroCrudo,
  type TemaDeAlumno,
} from './alumnos-docente'

const AHORA = new Date(2026, 10, 15, 18, 0)
const hace = (dias: number) => new Date(2026, 10, 15 - dias, 9, 0).toISOString()

const miembro = (parcial: Partial<MiembroCrudo> = {}): MiembroCrudo => ({
  userId: 'u1',
  nombre: 'Sofía Ramírez',
  contexto: null,
  grupoId: 1,
  grupoNombre: 'Análisis I',
  materia: 'Análisis I',
  materiaId: 10,
  esInvitadoSinCuenta: false,
  seSumoEl: hace(30),
  ...parcial,
})

const invitacion = (parcial: Partial<InvitacionCruda> = {}): InvitacionCruda => ({
  id: 1,
  nombre: 'Sofía Ramírez',
  contexto: 'Análisis I · rinde el 12/12',
  grupoId: 1,
  grupoNombre: 'Análisis I',
  materia: 'Análisis I',
  materiaId: 10,
  codigo: '7K4P2M',
  creadaEl: hace(31),
  ...parcial,
})

const actividad = (parcial: Partial<ActividadCruda> = {}): ActividadCruda => ({
  userId: 'u1',
  ultimaVez: hace(2),
  intentos: 3,
  tareasEntregadas: 1,
  correctas: 20,
  calificadas: 30,
  ...parcial,
})

const tema = (nombre: string, correctas: number, calificadas: number): TemaDeAlumno =>
  armarTemas([{ tema: nombre, correctas, calificadas }])[0]

describe('estadoDeTema', () => {
  it('con pocas respuestas es "sin datos", no flojo: silencio no es problema', () => {
    expect(estadoDeTema(0, 4)).toBe('sin_datos')
    expect(estadoDeTema(0, 0)).toBe('sin_datos')
  })

  it('desde 70 % es dominado; por debajo, flojo', () => {
    expect(estadoDeTema(7, 10)).toBe('dominado')
    expect(estadoDeTema(6, 10)).toBe('flojo')
  })

  it('las dos reglas tienen su número, con nombre, y son distintos', () => {
    expect(RESPUESTAS_PARA_FLOJO).toBe(5)
    expect(RESPUESTAS_PARA_DOMINADO).toBe(8)
  })

  it('cinco respuestas alcanzan para sospechar que está flojo', () => {
    expect(estadoDeTema(1, RESPUESTAS_PARA_FLOJO)).toBe('flojo')
    expect(estadoDeTema(1, RESPUESTAS_PARA_FLOJO - 1)).toBe('sin_datos')
  })

  it('cinco respuestas NO alcanzan para afirmar que está dominado', () => {
    // 5 de 5 es un 100 % que todavía puede ser una buena tarde.
    expect(estadoDeTema(5, 5)).toBe('sin_datos')
    expect(estadoDeTema(7, RESPUESTAS_PARA_DOMINADO - 1)).toBe('sin_datos')
    expect(estadoDeTema(6, RESPUESTAS_PARA_DOMINADO)).toBe('dominado')
    expect(estadoDeTema(8, RESPUESTAS_PARA_DOMINADO)).toBe('dominado')
  })

  it('entre 5 y 7 respuestas, mal sigue siendo flojo: la sospecha no espera', () => {
    expect(estadoDeTema(3, 7)).toBe('flojo')
  })
})

describe('chipsDeFila — hasta dos: el mejor y el peor', () => {
  it('con dominados y flojos muestra el mejor y el peor, en ese orden', () => {
    const chips = chipsDeFila([tema('Límites', 9, 10), tema('Continuidad', 8, 10), tema('Derivadas', 2, 10), tema('Integrales', 5, 10)])
    expect(chips.map((c) => c.tema)).toEqual(['Límites', 'Derivadas'])
  })

  it('nunca más de dos', () => {
    expect(chipsDeFila([tema('A', 1, 10), tema('B', 2, 10), tema('C', 3, 10)])).toHaveLength(2)
  })

  it('los temas sin datos no aparecen en la fila', () => {
    expect(chipsDeFila([tema('Límites', 1, 2)])).toEqual([])
  })
})

describe('normalizarNombre', () => {
  it('ignora tildes, mayúsculas y espacios de más', () => {
    expect(normalizarNombre('  SOFÍA   Ramírez ')).toBe(normalizarNombre('sofia ramirez'))
  })

  it('J2: no importa el orden (el alumno escribe el apellido primero)', () => {
    expect(normalizarNombre('ayarde sofia')).toBe(normalizarNombre('Sofía Ayarde'))
    expect(normalizarNombre('Sofía Ayarde')).not.toBe(normalizarNombre('Sofía Ayala'))
  })
})

describe('haceCuanto', () => {
  it('usa el día calendario, no las 24 horas', () => {
    // BD4: el día calendario es el de Argentina (lib/fecha-ar.ts), sea cual sea la zona de la máquina.
    expect(haceCuanto(new Date('2026-11-14T23:50:00-03:00'), AHORA)).toBe('ayer')
    expect(haceCuanto(new Date('2026-11-15T00:05:00-03:00'), AHORA)).toBe('hoy')
  })

  it('días, semanas y meses, siempre corto', () => {
    expect(haceCuanto(new Date(hace(6)), AHORA)).toBe('hace 6 d')
    expect(haceCuanto(new Date(hace(21)), AHORA)).toBe('hace 3 sem')
    expect(haceCuanto(new Date(hace(90)), AHORA)).toBe('hace 3 m')
  })

  it('quien nunca practicó no tiene "hace"', () => {
    expect(haceCuanto(null, AHORA)).toBe(FICHA_ALUMNO.nuncaPractico)
  })

  it('una fecha futura (relojes desfasados) no da días negativos', () => {
    expect(diasDesde(new Date(2026, 10, 16), AHORA)).toBe(0)
  })
})

describe('armarFilas — pertenencias (AN0)', () => {
  it('particular donde lo sumó una invitación, de grupo donde entró con el código, y el pendiente es particular', () => {
    const filas = armarFilas(
      [miembro(), miembro({ grupoId: 2, grupoNombre: '5.º A', materia: 'Física', materiaId: 20 })],
      [invitacion(), invitacion({ id: 8, nombre: 'Lía Roca', grupoId: 3, grupoNombre: 'Química', materia: 'Química', materiaId: 30 })],
      [actividad()],
      new Map(),
    )
    const sofia = filas.find((f) => f.userId)!
    expect(sofia.pertenencias?.map((p) => [p.grupoId, p.particular])).toEqual([[1, true], [2, false]])
    expect(sofia.pertenencias?.[1]).toMatchObject({ grupo: '5.º A', materia: 'Física' })
    const lia = filas.find((f) => f.pendiente)!
    expect(lia.pertenencias).toEqual([{ grupoId: 3, grupo: 'Química', materia: 'Química', particular: true }])
  })
})

describe('armarFilas — una fila por persona', () => {
  it('un alumno en dos grupos del mismo docente es UNA fila, con sus dos materias', () => {
    const filas = armarFilas(
      [miembro(), miembro({ grupoId: 2, grupoNombre: 'Física', materia: 'Física', materiaId: 20 })],
      [],
      [actividad()],
      new Map(),
    )
    expect(filas).toHaveLength(1)
    expect(filas[0].materias.map((m) => m.nombre)).toEqual(['Análisis I', 'Física'])
  })

  it('la invitación con el mismo nombre no se duplica: el miembro hereda su contexto', () => {
    const filas = armarFilas([miembro({ nombre: 'sofia ramirez' })], [invitacion()], [], new Map())
    expect(filas).toHaveLength(1)
    expect(filas[0].pendiente).toBeNull()
    expect(filas[0].contexto).toBe('Análisis I · rinde el 12/12')
  })

  it('el contexto escrito sobre el miembro le gana al de la invitación', () => {
    const filas = armarFilas([miembro({ contexto: 'Rinde en marzo' })], [invitacion()], [], new Map())
    expect(filas[0].contexto).toBe('Rinde en marzo')
  })

  it('una invitación de OTRO grupo con el mismo nombre no se funde', () => {
    const filas = armarFilas([miembro()], [invitacion({ grupoId: 99 })], [], new Map())
    expect(filas).toHaveLength(2)
  })

  it('quien todavía no entró aparece como pendiente, sin ficha y al final', () => {
    const filas = armarFilas([miembro()], [invitacion({ id: 7, nombre: 'Tomás Villa', contexto: null })], [actividad()], new Map())
    const pendiente = filas[filas.length - 1]
    expect(pendiente.nombre).toBe('Tomás Villa')
    expect(pendiente.userId).toBeNull()
    expect(pendiente.pendiente).toEqual({ invitacionId: 7, codigo: '7K4P2M' })
    expect(pendiente.contexto).toBe('Análisis I')
  })

  it('sin contexto escrito, muestra la materia: nunca queda una línea vacía', () => {
    expect(armarFilas([miembro()], [], [], new Map())[0].contexto).toBe('Análisis I')
  })

  it('ordena por última práctica, y los que nunca practicaron van después', () => {
    const filas = armarFilas(
      [miembro({ userId: 'a', nombre: 'Ana' }), miembro({ userId: 'b', nombre: 'Beto' }), miembro({ userId: 'c', nombre: 'Caro' })],
      [],
      [actividad({ userId: 'a', ultimaVez: hace(6) }), actividad({ userId: 'c', ultimaVez: hace(1) })],
      new Map(),
    )
    expect(filas.map((f) => f.nombre)).toEqual(['Caro', 'Ana', 'Beto'])
  })

  it('los chips y el tema más flojo salen de sus temas', () => {
    const filas = armarFilas([miembro()], [], [actividad()], new Map([['u1', [tema('Límites', 9, 10), tema('Derivadas', 2, 10)]]]))
    expect(filas[0].chips.map((c) => c.tema)).toEqual(['Límites', 'Derivadas'])
    expect(filas[0].temaMasFlojo).toBe('Derivadas')
  })
})

describe('elegirSugerencia — una sola, o ninguna', () => {
  const filas = (extra: Parameters<typeof armarFilas>) => armarFilas(...extra)

  it('gana quien lleva más días sin practicar teniendo un tema flojo', () => {
    const lista = filas([
      [miembro({ userId: 'a', nombre: 'Julieta Ocampo' }), miembro({ userId: 'b', nombre: 'Tomás Villa' })],
      [],
      [actividad({ userId: 'a', ultimaVez: hace(6) }), actividad({ userId: 'b', ultimaVez: hace(9) })],
      new Map([['a', [tema('Cinemática', 2, 10)]]]),
    ])
    expect(elegirSugerencia(lista, AHORA)).toMatchObject({ nombre: 'Julieta Ocampo', dias: 6, tema: 'Cinemática' })
  })

  it('sin nadie inactivo, sugiere por el tema flojo y no inventa días', () => {
    const lista = filas([[miembro()], [], [actividad({ ultimaVez: hace(1) })], new Map([['u1', [tema('Derivadas', 2, 10)]]])])
    expect(elegirSugerencia(lista, AHORA)).toMatchObject({ dias: null, tema: 'Derivadas' })
  })

  it('si a todos les va bien y practicaron hace poco, no hay sugerencia', () => {
    const lista = filas([[miembro()], [], [actividad({ ultimaVez: hace(1) })], new Map([['u1', [tema('Límites', 9, 10)]]])])
    expect(elegirSugerencia(lista, AHORA)).toBeNull()
  })

  it('quien nunca practicó o todavía no entró no dispara la sugerencia', () => {
    const lista = filas([[miembro()], [invitacion({ id: 2, nombre: 'Otra Persona' })], [], new Map()])
    expect(elegirSugerencia(lista, AHORA)).toBeNull()
  })
})

describe('resumir', () => {
  it('el tema más flojo es el que les cuesta a más alumnos, sobre los que ya tienen datos', () => {
    const resumen = resumir(
      new Map([
        ['a', [tema('Derivadas', 2, 10), tema('Límites', 9, 10)]],
        ['b', [tema('Derivadas', 3, 10)]],
        ['c', [tema('Límites', 8, 10)]],
        ['d', [tema('Derivadas', 1, 2)]],
      ]),
      14,
    )
    expect(resumen).toEqual({ tareasEstaSemana: 14, temaMasFlojo: { tema: 'Derivadas', alumnos: 2, deCuantos: 3 } })
  })

  it('sin ningún tema flojo no hay "tema más flojo"', () => {
    expect(resumir(new Map([['a', [tema('Límites', 9, 10)]]]), 0).temaMasFlojo).toBeNull()
  })
})

describe('resumirTemas · LS16, valores que no son un tema', () => {
  it('descarta undefined, null, vacíos y lo que no es texto', () => {
    expect(resumirTemas([undefined, '', null, 7, '   ', 'Fracciones'])).toEqual({ visibles: ['Fracciones'], resto: 0, completo: 'Fracciones', total: 1 })
    expect(resumirTemas([undefined, ''])).toEqual({ visibles: [], resto: 0, completo: '', total: 0 })
  })
})

describe('resumirTemas (la celda Temas de la planilla del alumno)', () => {
  // Los siete temas del temario de Lengua de staging: el caso que, escrito
  // entero, ocupaba cinco renglones y le comía el ancho a "Resultado".
  const TEMARIO = [
    'Lenguas y variedades lingüísticas: Respeto y valoración de las variedades dialectales de la comunidad.',
    'Clases de palabras: Sustantivos propios y comunes. El adjetivo calificativo. Concordancia de género y número.',
    'El verbo. Tiempo pasado, presente y futuro.',
    'Conectores temporales y causales propios de los textos narrativos.',
    'Familia de palabras. Sufijos y prefijos: Diminutivos y aumentativos, prefijación y sufijación.',
    'Separación de palabras en sílabas. Sílaba tónica. Clasificación en agudas, graves y esdrújulas. Reglas generales de acentuación.',
    'Signos de puntuación: Punto y seguido, punto y aparte, coma en enumeraciones, dos puntos, paréntesis y raya de diálogo.',
  ]

  it('nombra los tres primeros, cortos, y cuenta el resto', () => {
    const { visibles, resto } = resumirTemas(TEMARIO)
    expect(visibles).toEqual(['Lenguas y variedades…', 'Clases de palabras', 'El verbo'])
    expect(resto).toBe(4)
  })

  it('lo que queda a la vista entra en un renglón de la tabla', () => {
    const { visibles } = resumirTemas(TEMARIO)
    expect(visibles.join(' · ').length).toBeLessThan(110)
  })

  it('el detalle completo no se pierde: va entero, separado por punto y coma', () => {
    const { completo } = resumirTemas(TEMARIO)
    for (const tema of TEMARIO) expect(completo).toContain(tema.replace(/\.$/, ''))
    // El separador viejo dejaba "comunidad., Clases de palabras".
    expect(completo).not.toContain('.,')
    expect(completo).not.toContain('.;')
  })

  it('con tres temas o menos no hay resto', () => {
    expect(resumirTemas(['Derivadas', 'Integrales'])).toMatchObject({ visibles: ['Derivadas', 'Integrales'], resto: 0 })
  })

  it('sin temas, nada', () => {
    expect(resumirTemas([' ', ''])).toEqual({ visibles: [], resto: 0, completo: '', total: 0 })
  })
})

describe('temaCorto', () => {
  it('un tema corto queda igual', () => {
    expect(temaCorto('Derivadas')).toBe('Derivadas')
  })

  it('de un tema con descripción se queda con lo que va antes de los dos puntos', () => {
    expect(temaCorto('Clases de palabras: Sustantivos propios y comunes. El adjetivo calificativo.')).toBe('Clases de palabras')
    expect(temaCorto('El verbo. Tiempo pasado, presente y futuro.')).toBe('El verbo')
  })

  it('si aun así es largo, corta en una palabra entera y lo marca', () => {
    const corto = temaCorto('Lenguas y variedades lingüísticas de la comunidad hablante')
    expect(corto.length).toBeLessThanOrEqual(33)
    expect(corto.endsWith('…')).toBe(true)
    expect(corto).not.toMatch(/\s…$/)
  })

  it('nunca devuelve vacío', () => {
    expect(temaCorto(': raro')).toBe(': raro')
  })
})

describe('contarLugares', () => {
  const m = (userId: string, nombre: string, grupoId: number) => ({ userId, nombre, grupoId })
  const i = (id: number, nombre: string, grupoId: number) => ({ id, nombre, grupoId })

  it('un alumno en dos grupos del mismo docente ocupa un lugar', () => {
    expect(contarLugares([m('a', 'Ana', 1), m('a', 'Ana', 2), m('b', 'Beto', 1)], [])).toBe(2)
  })

  it('los invitados sin cuenta cuentan como cualquier miembro', () => {
    expect(contarLugares([m('guest-1', 'Invitado', 1)], [])).toBe(1)
  })

  it('una invitación pendiente ocupa lugar; la que ya entró no suma dos veces', () => {
    expect(contarLugares([m('a', 'Sofía Ramírez', 1)], [i(1, 'sofia ramirez', 1), i(2, 'Tomás', 1)])).toBe(2)
  })

  it('una invitación de otro grupo con el mismo nombre no se funde', () => {
    expect(contarLugares([m('a', 'Ana', 1)], [i(1, 'Ana', 2)])).toBe(2)
  })
})

describe('J1 — un alumno quitado no ocupa lugar', () => {
  const m = (userId: string, nombre: string, grupoId: number) => ({ userId, nombre, grupoId })
  const i = (id: number, nombre: string, grupoId: number) => ({ id, nombre, grupoId })

  it('el quitado no cuenta (las consultas sólo traen activos como miembros)', () => {
    expect(contarLugares([m('a', 'Ana', 1)], [], [{ nombre: 'Beto', grupoId: 1 }])).toBe(1)
  })

  it('la invitación con la que había entrado tampoco vuelve a ocupar lugar', () => {
    // Beto entró por la invitación 7 y después lo quitaron: sin el cruce, la
    // invitación volvía a aparecer como pendiente y el lugar seguía ocupado.
    expect(contarLugares([m('a', 'Ana', 1)], [i(7, 'Beto Gómez', 1)], [{ nombre: 'beto gomez', grupoId: 1 }])).toBe(1)
  })

  it('una invitación de otro grupo con el mismo nombre sigue ocupando lugar', () => {
    expect(contarLugares([], [i(7, 'Beto', 2)], [{ nombre: 'Beto', grupoId: 1 }])).toBe(1)
  })

  it('armarFilas tampoco muestra la invitación de un quitado como "Todavía no entró"', () => {
    const filas = armarFilas([], [invitacion({ id: 7, nombre: 'Beto' })], [], new Map(), [{ nombre: 'Beto', grupoId: 1 }])
    expect(filas).toEqual([])
  })
})

describe('nuncaRespondieron (J1, quitar en lote)', () => {
  it('P5: no ofrece quitar a quien entró hace menos de 7 días (recién llegó)', () => {
    const filas = armarFilas(
      [
        miembro({ userId: 'u1', nombre: 'Recién', seSumoEl: hace(2) }),
        miembro({ userId: 'u2', nombre: 'Hace una semana', seSumoEl: hace(7) }),
        miembro({ userId: 'u3', nombre: 'Hace un mes', seSumoEl: hace(30) }),
      ],
      [],
      [],
      new Map(),
    )
    expect(nuncaRespondieron(filas, AHORA).map((f) => f.nombre)).toEqual(['Hace un mes', 'Hace una semana'])
  })

  it('P5: en dos grupos, cuenta desde el primero en que entró', () => {
    const filas = armarFilas(
      [miembro({ userId: 'u1', nombre: 'Ana', grupoId: 1, seSumoEl: hace(20) }), miembro({ userId: 'u1', nombre: 'Ana', grupoId: 2, seSumoEl: hace(1) })],
      [],
      [],
      new Map(),
    )
    expect(nuncaRespondieron(filas, AHORA).map((f) => f.nombre)).toEqual(['Ana'])
  })

  it('los que entraron y no tienen ningún intento; no los pendientes ni los que respondieron', () => {
    const filas = armarFilas(
      [miembro({ userId: 'u1', nombre: 'Sofía' }), miembro({ userId: 'u2', nombre: 'Tomás' }), miembro({ userId: 'u3', nombre: 'Uma' })],
      [invitacion({ id: 9, nombre: 'Pendiente' })],
      [actividad({ userId: 'u1' })],
      new Map(),
    )
    expect(nuncaRespondieron(filas)).toEqual([
      { userId: 'u2', nombre: 'Tomás', ultimaVez: null },
      { userId: 'u3', nombre: 'Uma', ultimaVez: null },
    ])
  })

  it('K8: el mismo criterio que el listado: quien respondió algo en MaestrIA (aunque sea fuera del grupo) no entra', () => {
    const filas = armarFilas([miembro({ userId: 'u2', nombre: 'Tomás' }), miembro({ userId: 'u3', nombre: 'Uma' })], [], [], new Map())
    const conPractica = filas.map((f) => ({ ...f, respondioAlgunaVez: f.userId === 'u2' }))
    expect(nuncaRespondieron(conPractica).map((q) => q.nombre)).toEqual(['Uma'])
  })
})

describe('ultimaActividad (K8)', () => {
  const ahora = new Date('2026-11-19T15:00:00')
  it('"nunca", o cuándo practicó', () => {
    expect(ultimaActividad(null, ahora)).toBe('nunca')
    expect(ultimaActividad('2026-11-19T10:00:00', ahora)).toBe('practicó hoy')
    expect(ultimaActividad('2026-11-18T10:00:00', ahora)).toBe('practicó ayer')
    expect(ultimaActividad('2026-11-07T10:00:00', ahora)).toBe('practicó hace 12 días')
  })
})

describe('armarQuitados (J1)', () => {
  const q = (userId: string, materiaId: number, quitadoEl: string) => ({
    userId,
    nombre: `Alumno ${userId}`,
    materia: `Materia ${materiaId}`,
    materiaId,
    quitadoEl,
  })

  it('una fila por persona, con sus materias y la fecha más reciente', () => {
    const filas = armarQuitados([q('a', 1, hace(5)), q('a', 2, hace(1)), q('b', 1, hace(3))], new Set())
    expect(filas.map((f) => f.userId)).toEqual(['a', 'b'])
    expect(filas[0].materias).toHaveLength(2)
    expect(filas[0].quitadoEl).toBe(hace(1))
  })

  it('quien sigue activo en otro grupo del docente no está quitado', () => {
    expect(armarQuitados([q('a', 1, hace(1))], new Set(['a']))).toEqual([])
  })
})

describe('AT3 — un solo conteo para la barra, el menú y la tarjeta del grupo', () => {
  const m = (userId: string, nombre: string, grupoId: number) => ({ userId, nombre, grupoId })
  const i = (id: number, nombre: string, grupoId: number) => ({ id, nombre, grupoId })

  it('invitacionesSinUsar: la que ya entró o fue quitada no espera más', () => {
    const invitaciones = [i(1, 'Sofía Ramírez', 1), i(2, 'Tomás', 1), i(3, 'Beto', 1)]
    const pendientes = invitacionesSinUsar([m('a', 'sofia ramirez', 1)], invitaciones, [{ nombre: 'Beto', grupoId: 1 }])
    expect(pendientes.map((x) => x.id)).toEqual([2])
  })

  it('lugaresPorGrupo: los invitados cuentan en el grupo, como en el cupo', () => {
    const miembros = [m('a', 'Ana', 1), m('b', 'Beto', 1), m('c', 'Cami', 2)]
    const invitaciones = [i(1, 'Beto', 1), i(2, 'Dani', 1), i(3, 'Eva', 2)]
    const porGrupo = lugaresPorGrupo(miembros, invitaciones)
    expect(porGrupo.get(1)).toEqual({ entraron: 2, invitados: 1, total: 3 })
    expect(porGrupo.get(2)).toEqual({ entraron: 1, invitados: 1, total: 2 })
  })

  it('un grupo con sólo invitaciones también tiene su cuenta', () => {
    expect(lugaresPorGrupo([], [i(1, 'Eva', 5)]).get(5)).toEqual({ entraron: 0, invitados: 1, total: 1 })
  })

  it('con cada persona en un solo grupo, la suma de los grupos es el total del cupo', () => {
    const miembros = [m('a', 'Ana', 1), m('b', 'Beto', 2)]
    const invitaciones = [i(1, 'Ana', 1), i(2, 'Dani', 1), i(3, 'Eva', 2)]
    const quitados = [{ nombre: 'Zoe', grupoId: 2 }]
    const suma = [...lugaresPorGrupo(miembros, invitaciones, quitados).values()].reduce((n, g) => n + g.total, 0)
    expect(suma).toBe(contarLugares(miembros, invitaciones, quitados))
  })

  it('una persona en dos grupos: el total la cuenta una vez y cada grupo la suya', () => {
    const miembros = [m('a', 'Ana', 1), m('a', 'Ana', 2)]
    const porGrupo = lugaresPorGrupo(miembros, [])
    expect(porGrupo.get(1)?.total).toBe(1)
    expect(porGrupo.get(2)?.total).toBe(1)
    expect(contarLugares(miembros, [])).toBe(1)
  })
})

describe('AT3 — «Volver al listado»', () => {
  it('vuelve a la vista de donde salió', () => {
    expect(rutaDelListado('alumnos')).toBe('/teacher?seccion=alumnos&vista=alumnos')
    expect(rutaDelListado('grupos')).toBe('/teacher?seccion=alumnos&vista=grupos')
  })
})

describe('BD15 · agruparErrores', async () => {
  const { agruparErrores } = await import('./alumnos-docente')
  const e = (id: number, tema: string, d: string) => ({ id, tema, detectadoEl: d })
  it('junta tema y texto iguales, con todos los ids y el más reciente', () => {
    const g = agruparErrores([e(1, 'Textos', '2026-11-20T10:00:00Z'), e(2, 'Textos', '2026-11-25T10:00:00Z'), e(3, 'Verbos', '2026-11-26T10:00:00Z')], () => 'x')
    expect(g).toHaveLength(2)
    expect(g[0].veces).toBe(2)
    expect(g[0].ids).toEqual([1, 2])
    expect(g[0].item.id).toBe(2)
    expect(g[1].veces).toBe(1)
  })
  it('el mismo tema con texto distinto no se junta', () => {
    const g = agruparErrores([e(1, 'Textos', '2026-11-20T10:00:00Z'), e(2, 'Textos', '2026-11-21T10:00:00Z')], (i) => String(i.id))
    expect(g).toHaveLength(2)
  })
})

describe('resumirTemas · LS170, el mismo tema escrito dos veces', () => {
  it('«Fracciones» y «fracciones» son uno solo', () => {
    const r = resumirTemas(['Fracciones', 'fracciones ', 'Decimales'])
    expect(r.visibles).toEqual(['Fracciones', 'Decimales'])
    expect(r.total).toBe(2)
  })
})

describe('EQC9.1 · la sugerencia de un alumno en dos materias', () => {
  it('no elige materia por él: el tema puede ser de cualquiera', () => {
    const lista = armarFilas(
      [miembro(), miembro({ grupoId: 99, materiaId: 99, materia: 'Física' })],
      [],
      [actividad({ ultimaVez: hace(6) })],
      new Map([['u1', [tema('Cinemática', 2, 10)]]]),
    )
    expect(elegirSugerencia(lista, AHORA)).toMatchObject({ tema: 'Cinemática', materiaId: null })
  })
})
