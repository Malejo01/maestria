import { describe, expect, it } from 'vitest'
import { armarAvisosDelAlumno, detalleDeTarea, lecturaDesde, type FilaDeAvisoAlumno } from './avisos-alumno'

/** P3 · Los avisos del alumno (puro): título, detalle y destino por tipo, y sus reglas. */
// 22/11/2026 15:00 en Buenos Aires.
const AHORA = new Date('2026-11-22T18:00:00.000Z')
const LEER = { vistoEl: null, puedeMarcar: true }
const horas = (n: number) => new Date(AHORA.getTime() + n * 3_600_000).toISOString()

describe('armarAvisosDelAlumno', () => {
  it('título, detalle y destino de cada tipo', () => {
    const filas: FilaDeAvisoAlumno[] = [
      { tipo: 'tareaNueva', asignacionId: 7, grupo: 'Análisis 1', tarea: 'Práctica de límites', disponibleDesde: horas(-2) },
      { tipo: 'diagnosticoNuevo', diagnosticoId: 3, primeraAsignacionId: 21, grupo: 'Análisis 1', cuestionarios: 2, creadoEl: horas(-30) },
      { tipo: 'reporteResuelto', reporteId: 9, respondidoPor: 'Mauro', conMensaje: true, resueltoEl: horas(-1) },
      { tipo: 'temaSuperado', misconceptionId: 4, tema: 'Derivadas', porDocente: true, superadoEl: horas(-50) },
    ]
    expect(armarAvisosDelAlumno(filas, LEER, AHORA).map((a) => [a.tipo, a.rol, a.titulo, a.detalle, a.href])).toEqual([
      ['reporteResuelto', 'exito', 'Tu reporte se resolvió', 'Mauro te dejó un mensaje', '/reportes/9'],
      ['tareaNueva', 'informacion', 'Tarea nueva', 'Análisis 1 · Práctica de límites', '/aulas?tarea=7'],
      ['diagnosticoNuevo', 'informacion', 'Diagnóstico nuevo', 'Análisis 1 · 2 cuestionarios', '/aulas?tarea=21'],
      ['temaSuperado', 'exito', 'Tema superado', 'Derivadas · lo marcó tu docente', '/history'],
    ])
  })

  it('vence pronto: sólo con menos de 24 h, y entra a la lista cuando le quedan 24 h', () => {
    const fila = (vence: number, creada = -100): FilaDeAvisoAlumno => ({ tipo: 'vencePronto', asignacionId: 1, grupo: 'G', tarea: 'T', venceEl: horas(vence), creadaEl: horas(creada) })
    const [a] = armarAvisosDelAlumno([fila(5)], LEER, AHORA)
    expect([a.titulo, a.rol, a.fecha]).toEqual(['Vence en 5 h', 'atencion', horas(5 - 24)])
    expect(armarAvisosDelAlumno([fila(0.5)], LEER, AHORA)[0].titulo).toBe('Vence en menos de 1 h')
    expect(armarAvisosDelAlumno([fila(30)], LEER, AHORA)).toEqual([])
    expect(armarAvisosDelAlumno([fila(-1)], LEER, AHORA)).toEqual([])
    // Creada hace 2 h con 5 h para hacerla: entró al crearse, no "hace 19 h".
    expect(armarAvisosDelAlumno([fila(5, -2)], LEER, AHORA)[0].fecha).toBe(horas(-2))
  })

  it('una tarea que vence pronto no se repite como "Tarea nueva"', () => {
    const avisos = armarAvisosDelAlumno(
      [
        { tipo: 'tareaNueva', asignacionId: 1, grupo: 'G', tarea: 'T', disponibleDesde: horas(-1) },
        { tipo: 'vencePronto', asignacionId: 1, grupo: 'G', tarea: 'T', venceEl: horas(3), creadaEl: horas(-1) },
      ],
      LEER,
      AHORA,
    )
    expect(avisos.map((a) => a.tipo)).toEqual(['vencePronto'])
  })

  it('reporte sin mensaje, tema superado solo, singular', () => {
    const avisos = armarAvisosDelAlumno(
      [
        { tipo: 'reporteResuelto', reporteId: 1, respondidoPor: null, conMensaje: false, resueltoEl: horas(-1) },
        { tipo: 'temaSuperado', misconceptionId: 2, tema: 'Fracciones', porDocente: false, superadoEl: horas(-2) },
        { tipo: 'diagnosticoNuevo', diagnosticoId: 3, primeraAsignacionId: 4, grupo: 'G', cuestionarios: 1, creadoEl: horas(-3) },
      ],
      LEER,
      AHORA,
    )
    expect(avisos.map((a) => a.detalle)).toEqual(['Ya está corregido. Gracias por avisar.', 'Fracciones · pasó a "Ya lo dominás"', 'G · 1 cuestionario'])
  })

  it('no leídos según la lectura; con la válvula, ninguno', () => {
    const filas: FilaDeAvisoAlumno[] = [
      { tipo: 'tareaNueva', asignacionId: 1, grupo: 'G', tarea: 'vieja', disponibleDesde: horas(-48) },
      { tipo: 'tareaNueva', asignacionId: 2, grupo: 'G', tarea: 'nueva', disponibleDesde: horas(-1) },
    ]
    expect(armarAvisosDelAlumno(filas, { vistoEl: horas(-24), puedeMarcar: true }, AHORA).map((a) => a.noLeido)).toEqual([true, false])
    expect(armarAvisosDelAlumno(filas, { vistoEl: null, puedeMarcar: false }, AHORA).some((a) => a.noLeido)).toBe(false)
  })
})

describe('AO4 · sin racha', () => {
  const ayer = '2026-11-21T20:00:00-03:00'

  it('ya no existe el aviso de racha: ni la fila ni la función', async () => {
    const modulo = await import('./avisos-alumno')
    expect('rachaEnRiesgoDesde' in modulo).toBe(false)
    const fila = { tipo: 'racha', racha: 3, ultimaPractica: ayer } as unknown as FilaDeAvisoAlumno
    const avisos = armarAvisosDelAlumno([fila], LEER, new Date('2026-11-22T20:00:00-03:00'))
    expect(avisos).toEqual([])
  })
})

describe('X2 · el repaso del día', () => {
  it('desde las 9 h, una vez por día, sólo si practicó en la semana y hay algo', async () => {
    const { armarAvisosDelAlumno, repasoDesde } = await import('./avisos-alumno')
    const lectura = { vistoEl: null, leidas: new Set<string>(), puedeMarcar: true } as never
    const temprano = new Date('2026-11-23T11:00:00Z') // 8 h en Argentina
    const tarde = new Date('2026-11-23T15:00:00Z')
    expect(repasoDesde(3, true, temprano)).toBeNull()
    expect(repasoDesde(3, true, tarde)).toBe('2026-11-23T12:00:00.000Z')
    expect(repasoDesde(0, true, tarde)).toBeNull()
    expect(repasoDesde(3, false, tarde)).toBeNull()
    const [aviso] = armarAvisosDelAlumno([{ tipo: 'repaso', cuantas: 3, practicoEnLaSemana: true }], lectura, tarde)
    expect(aviso).toMatchObject({ tipo: 'repasoDelDia', titulo: 'Tenés 3 preguntas para repasar hoy', href: '/aulas' })
    expect(aviso.clave).toBe('repasoDelDia|2026-11-23')
    expect(armarAvisosDelAlumno([{ tipo: 'repaso', cuantas: 3, practicoEnLaSemana: true }], lectura, tarde, { esInvitado: true })).toHaveLength(0)
  })
})

describe('Y3 · la novedad', () => {
  it('una por novedad, con su link', async () => {
    const { armarAvisosDelAlumno } = await import('./avisos-alumno')
    const lectura = { vistoEl: null, leidas: new Set<string>(), puedeMarcar: true } as never
    const [aviso] = armarAvisosDelAlumno(
      [{ tipo: 'novedad', slug: 'lo-nuevo-de-noviembre', titulo: 'Lo nuevo de noviembre', resumen: 'Más tipos.', fecha: '2026-11-23T12:00:00.000Z' }],
      lectura,
      new Date('2026-11-23T15:00:00Z'),
    )
    expect(aviso).toMatchObject({ tipo: 'novedad', clave: 'novedad|lo-nuevo-de-noviembre', titulo: 'Novedades de MaestrIA: Lo nuevo de noviembre', href: '/novedades/lo-nuevo-de-noviembre' })
  })
})

describe('LS45 · lo anterior al ingreso no cuenta como «sin leer»', () => {
  const ingreso = horas(-1)
  const filas: FilaDeAvisoAlumno[] = [
    { tipo: 'tareaNueva', asignacionId: 1, grupo: 'Lengua', tarea: 'Vieja', disponibleDesde: horas(-8), ingresoEl: ingreso },
    { tipo: 'tareaNueva', asignacionId: 2, grupo: 'Lengua', tarea: 'Nueva', disponibleDesde: horas(-0.5), ingresoEl: ingreso },
    { tipo: 'diagnosticoNuevo', diagnosticoId: 3, primeraAsignacionId: 9, grupo: 'Lengua', cuestionarios: 1, creadoEl: horas(-300), ingresoEl: ingreso },
    { tipo: 'novedad', slug: 'vieja', titulo: 'Vieja', resumen: 'x', fecha: horas(-500) },
    { tipo: 'novedad', slug: 'nueva', titulo: 'Nueva', resumen: 'x', fecha: horas(-0.2) },
  ]

  it('tareas, diagnósticos y novedades anteriores al ingreso o a la cuenta salen leídos (pero se ven)', () => {
    const avisos = armarAvisosDelAlumno(filas, LEER, AHORA, { cuentaDesde: horas(-2) })
    const estado = Object.fromEntries(avisos.map((a) => [a.clave, a.noLeido]))
    expect(estado).toEqual({ 'tareaNueva|1': false, 'tareaNueva|2': true, 'diagnosticoNuevo|3': false, 'novedad|vieja': false, 'novedad|nueva': true })
  })

  it('sin ingreso ni cuenta (cuenta vieja o dato que falta) todo queda como siempre', () => {
    const sinDato = filas.map((f) => ({ ...f, ingresoEl: undefined }) as FilaDeAvisoAlumno)
    expect(armarAvisosDelAlumno(sinDato, LEER, AHORA).every((a) => a.noLeido)).toBe(true)
  })

  it('vence pronto: si la tarea se creó antes del ingreso, entra leída; si el aviso entra después, queda sin leer', () => {
    const vence = (creada: number, ingresoEl: string): FilaDeAvisoAlumno => ({ tipo: 'vencePronto', asignacionId: 5, grupo: 'Lengua', tarea: 'T', venceEl: horas(5), creadaEl: horas(creada), ingresoEl })
    // El aviso entra a las 19 h antes del vencimiento (-19): el alumno ingresó hace 1 h, o sea después.
    expect(armarAvisosDelAlumno([vence(-100, horas(-1))], LEER, AHORA)[0].noLeido).toBe(false)
    // Ingresó hace 30 h: el aviso (hace 19 h) es posterior a su ingreso.
    expect(armarAvisosDelAlumno([vence(-100, horas(-30))], LEER, AHORA)[0].noLeido).toBe(true)
  })

  it('lecturaDesde no toca a quien ya leyó después ni a quien no puede marcar', () => {
    expect(lecturaDesde({ vistoEl: horas(-1), puedeMarcar: true }, horas(-5)).vistoEl).toBe(horas(-1))
    expect(lecturaDesde({ vistoEl: null, puedeMarcar: false }, horas(-5)).vistoEl).toBeNull()
    expect(lecturaDesde(LEER, horas(-5)).vistoEl).toBe(horas(-5))
  })
})

describe('LS45 · el detalle no repite el nombre del grupo', () => {
  it('igual al grupo: una sola vez; con el grupo de prefijo: la tarea sola; si no, «grupo · tarea»', () => {
    expect(detalleDeTarea('Lengua', 'Lengua')).toBe('Lengua')
    expect(detalleDeTarea('Lengua', ' lengua ')).toBe('Lengua')
    expect(detalleDeTarea('Lengua', 'Lengua · tarea del 10/12 · 5 preguntas')).toBe('Lengua · tarea del 10/12 · 5 preguntas')
    // «Lengua 2» no es «Lengua · …»: no se recorta.
    expect(detalleDeTarea('Lengua', 'Lengua 2')).toBe('Lengua · Lengua 2')
    expect(detalleDeTarea('Análisis 1', 'Práctica de límites')).toBe('Análisis 1 · Práctica de límites')
  })
})

describe('BY4 · la cuenta regresiva del examen', () => {
  // AHORA = 22/11/2026 15:00 en Buenos Aires.
  const fila = (fechaExamen: string, extra: Partial<Extract<FilaDeAvisoAlumno, { tipo: 'examenCerca' }>> = {}): FilaDeAvisoAlumno => ({ tipo: 'examenCerca', materiaId: 5, materia: 'Análisis', fechaExamen, ...extra })
  const dia = (n: number) => new Date(Date.UTC(2026, 10, 22 + n)).toISOString().slice(0, 10)
  const avisar = (n: number, extra = {}, opts = {}) => armarAvisosDelAlumno([fila(dia(n), extra)], LEER, AHORA, opts)

  it('avisa a 7, 3 y 1 días, el día y el día después; a 8, 2 y dos días después no', () => {
    expect([8, 7, 6, 3, 2, 1, 0, -1, -2].map((n) => avisar(n).length)).toEqual([0, 1, 0, 1, 0, 1, 1, 1, 0])
  })

  it('títulos, detalle, destino y rol', () => {
    expect(avisar(7)[0]).toMatchObject({ tipo: 'examenCerca', titulo: 'Análisis: faltan 7 días', href: '/autodidacta/5', rol: 'atencion' })
    expect(avisar(3)[0].titulo).toBe('Análisis: faltan 3 días')
    expect(avisar(1)[0].titulo).toBe('Análisis: el examen es mañana')
    expect(avisar(0)[0].titulo).toBe('Análisis: hoy es el examen')
    expect(avisar(-1)[0].titulo).toBe('¿Cómo te fue en Análisis?')
    expect(avisar(0)[0].detalle).toBe('Un último repaso y listo')
    expect(avisar(-1)[0].href).toBe('/autodidacta/5')
  })

  it('una materia archivada no avisa', () => {
    expect(avisar(3, { archivada: true })).toEqual([])
  })

  it('un invitado no recibe', () => {
    expect(avisar(3, {}, { esInvitado: true })).toEqual([])
  })

  it('la clave lleva la fecha y el hito: cambiar la fecha rearma el aviso', () => {
    const a = avisar(7)[0].clave
    expect(a).toBe(`examenCerca|5|${dia(7)}|7`)
    // La fecha se corrió: ahora faltan 3 días.
    expect(avisar(3)[0].clave).toBe(`examenCerca|5|${dia(3)}|3`)
    expect(avisar(3)[0].clave).not.toBe(a)
  })

  it('cada hito vale solo ese día y desde las 9 h de Argentina', () => {
    // 8:59 en Buenos Aires (11:59 UTC): todavía no.
    expect(armarAvisosDelAlumno([fila('2026-11-29')], LEER, new Date('2026-11-22T11:59:00.000Z'))).toEqual([])
    const [a] = armarAvisosDelAlumno([fila('2026-11-29')], LEER, new Date('2026-11-22T12:00:00.000Z'))
    expect(a.fecha).toBe('2026-11-22T12:00:00.000Z')
    // Entra el día 5 antes (24/11): no ve el de 7.
    expect(armarAvisosDelAlumno([fila('2026-11-29')], LEER, new Date('2026-11-24T15:00:00.000Z'))).toEqual([])
    // 23:30 en Buenos Aires del 22 (02:30 UTC del 23) sigue siendo el día 22.
    expect(armarAvisosDelAlumno([fila('2026-11-29')], LEER, new Date('2026-11-23T02:30:00.000Z'))).toHaveLength(1)
  })

  it('una fecha inválida no tumba nada', () => {
    expect(armarAvisosDelAlumno([fila('mañana')], LEER, AHORA)).toEqual([])
  })
})

describe('DB2 · sugerenciaDelCurso', () => {
  const unidades = [{ topics: [{ name: 'Límites' }, { name: 'Derivadas' }] }]
  const sug = (sugeridaEl: string | null, temas = ['Límites', 'Series'], extra: Partial<Extract<FilaDeAvisoAlumno, { tipo: 'sugerenciaDelCurso' }>> = {}): FilaDeAvisoAlumno => ({
    tipo: 'sugerenciaDelCurso',
    cursoId: 3,
    materiaId: 8,
    materia: 'Análisis I',
    docente: 'Docente Prueba',
    sugerencia: { temas: temas.map((nombre, i) => ({ id: `t${i}`, nombre })) },
    sugeridaEl,
    unidades,
    ...extra,
  })

  it('la vigente arma el aviso con su clave, título, destino y fecha', () => {
    const el = horas(-24)
    const [a] = armarAvisosDelAlumno([sug(el)], LEER, AHORA)
    expect([a.tipo, a.rol, a.icono, a.clave, a.titulo, a.detalle, a.href, a.fecha]).toEqual([
      'sugerenciaDelCurso',
      'informacion',
      'sugerencia',
      `sugerenciaDelCurso|3|${el}`,
      'Docente Prueba sugiere practicar: Límites.',
      'Análisis I',
      '/autodidacta/8',
      el,
    ])
  })

  it('la vencida no arma nada', () => {
    expect(armarAvisosDelAlumno([sug(horas(-24 * 7 - 1))], LEER, AHORA)).toEqual([])
  })

  it('con temas que ya no están en la materia no arma nada', () => {
    expect(armarAvisosDelAlumno([sug(horas(-2), ['Series', 'Integrales'])], LEER, AHORA)).toEqual([])
  })

  it('el invitado no recibe nada', () => {
    expect(armarAvisosDelAlumno([sug(horas(-2))], LEER, AHORA, { esInvitado: true })).toEqual([])
  })

  it('dos cursos dan dos avisos', () => {
    const avisos = armarAvisosDelAlumno([sug(horas(-2)), sug(horas(-3), ['Derivadas'], { cursoId: 4, materiaId: 9 })], LEER, AHORA)
    expect(avisos.map((a) => a.href).sort()).toEqual(['/autodidacta/8', '/autodidacta/9'])
  })

  it('sin fecha de sugerencia no arma nada', () => {
    expect(armarAvisosDelAlumno([sug(null)], LEER, AHORA)).toEqual([])
  })
})

describe('EQD6.2 · la tarea nueva que ya cerró lo dice', () => {
  const fila = (venceEl: string | null): FilaDeAvisoAlumno => ({ tipo: 'tareaNueva', asignacionId: 1, grupo: 'G', tarea: 'T', disponibleDesde: horas(-48), venceEl })
  it('solo si el vencimiento ya pasó', () => {
    const titulo = (v: string | null) => armarAvisosDelAlumno([fila(v)], LEER, AHORA)[0].titulo
    expect(titulo(horas(-1))).toBe('Tarea nueva, ya cerrada')
    expect(titulo(horas(72))).toBe('Tarea nueva')
    expect(titulo(null)).toBe('Tarea nueva')
  })
})

describe('EQD6.2 (revisión) · el diagnóstico nuevo que ya cerró lo dice', () => {
  const fila = (venceEl: string | null): FilaDeAvisoAlumno => ({ tipo: 'diagnosticoNuevo', diagnosticoId: 3, primeraAsignacionId: 21, grupo: 'G', cuestionarios: 2, creadoEl: horas(-48), venceEl })
  it('solo si el vencimiento ya pasó', () => {
    const titulo = (v: string | null) => armarAvisosDelAlumno([fila(v)], LEER, AHORA)[0].titulo
    expect(titulo(horas(-1))).toBe('Diagnóstico nuevo, ya cerrado')
    expect(titulo(horas(2))).toBe('Diagnóstico nuevo')
    expect(titulo(null)).toBe('Diagnóstico nuevo')
  })
})
