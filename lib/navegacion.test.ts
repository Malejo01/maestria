import { describe, expect, it } from 'vitest'
import { entradaActiva, esPantallaDeInstitucion, inicioDe, muestraAvisoDeInvitado, resolverCaparazon } from './navegacion'

const visitante = null
const invitado = { rol: 'ALUMNO' as const, esInvitado: true }
const alumno = { rol: 'ALUMNO' as const, esInvitado: false }
const docente = { rol: 'DOCENTE' as const, esInvitado: false }

const etiquetas = (quien: Parameters<typeof resolverCaparazon>[0], pathname: string) =>
  resolverCaparazon(quien, pathname).entradas.map((entrada) => entrada.etiqueta)

describe('resolverCaparazon — cada quien ve su navegación y nada más', () => {
  it('el visitante no tiene navegación', () => {
    expect(resolverCaparazon(visitante, '/aulas')).toEqual({ contexto: 'visitante', entradas: [], vistaPrevia: false, campanita: null })
  })

  it('el invitado ve su grupo y nada más: sin pestañas, aunque su rol sea ALUMNO', () => {
    expect(resolverCaparazon(invitado, '/aulas')).toEqual({ contexto: 'invitado', entradas: [], vistaPrevia: false, campanita: 'alumno' })
  })

  it('el alumno ve Mis tareas, Practicar y Mi progreso', () => {
    expect(etiquetas(alumno, '/aulas')).toEqual(['Mis tareas', 'Practicar', 'Mi progreso'])
  })

  it('el docente ve cuatro destinos: Hoy, Cursos (sin modalidad), Materias y Tareas', () => {
    expect(etiquetas(docente, '/teacher')).toEqual(['Hoy', 'Cursos', 'Materias', 'Tareas'])
    expect(resolverCaparazon(docente, '/teacher/diagnostico').contexto).toBe('docente')
  })

  it('AG2/AN1 · el destino de los alumnos se llama Cursos para quien da clases en un curso', () => {
    const particular = { ...docente, modalidad: 'particular' as const }
    const curso = { ...docente, modalidad: 'curso' as const }
    expect(etiquetas(particular, '/teacher')).toEqual(['Hoy', 'Alumnos', 'Materias', 'Tareas'])
    expect(etiquetas(curso, '/teacher')).toEqual(['Hoy', 'Cursos', 'Materias', 'Tareas'])
    // AN1: sin dato (docentes de antes de la 050) arranca como el curso.
    expect(etiquetas({ ...docente, modalidad: null }, '/teacher')).toEqual(['Hoy', 'Cursos', 'Materias', 'Tareas'])
  })

  it('AG2 · cada destino del docente lleva a su sección y la barra no repite ids', () => {
    const entradas = resolverCaparazon(docente, '/teacher').entradas
    expect(entradas.map((e) => e.href)).toEqual(['/teacher', '/teacher?seccion=alumnos&vista=grupos', '/teacher?seccion=materias', '/teacher?seccion=tareas'])
    expect(new Set(entradas.map((e) => e.id)).size).toBe(4)
  })

  it('el docente NO ve la navegación de alumno en su panel', () => {
    expect(etiquetas(docente, '/teacher')).not.toContain('Practicar')
    expect(etiquetas(docente, '/teacher')).not.toContain('Mi progreso')
  })

  it('un docente en una pantalla de alumno está en vista previa: barra de alumno, rol intacto', () => {
    for (const ruta of ['/aulas', '/history', '/tips']) {
      const caparazon = resolverCaparazon(docente, ruta)
      expect(caparazon.contexto).toBe('alumno')
      expect(caparazon.vistaPrevia).toBe(true)
    }
  })

  it('un alumno nunca está en vista previa', () => {
    expect(resolverCaparazon(alumno, '/aulas').vistaPrevia).toBe(false)
    expect(resolverCaparazon(alumno, '/history').vistaPrevia).toBe(false)
  })

  it('las pantallas legales no sacan al docente de su barra', () => {
    expect(resolverCaparazon(docente, '/terminos')).toMatchObject({ contexto: 'docente', vistaPrevia: false })
    expect(resolverCaparazon(docente, '/privacidad')).toMatchObject({ contexto: 'docente', vistaPrevia: false })
  })

  it('/teacherx no es una ruta de docente: el prefijo se compara por segmento', () => {
    expect(resolverCaparazon(docente, '/teacherx').vistaPrevia).toBe(true)
  })
})

describe('AN1 · el perfil de inicio en la barra', () => {
  const con = (modalidad: 'particular' | 'curso' | null, inicio: 'alumnos' | 'cursos' | 'ambos' | null) => ({ ...docente, modalidad, inicio })

  it('sin preferencia sale de la modalidad; la preferencia manda y no toca la modalidad', () => {
    expect(etiquetas(con('particular', null), '/teacher')).toEqual(['Hoy', 'Alumnos', 'Materias', 'Tareas'])
    expect(etiquetas(con('curso', null), '/teacher')).toEqual(['Hoy', 'Cursos', 'Materias', 'Tareas'])
    expect(etiquetas(con('particular', 'cursos'), '/teacher')).toEqual(['Hoy', 'Cursos', 'Materias', 'Tareas'])
    expect(etiquetas(con('curso', 'alumnos'), '/teacher')).toEqual(['Hoy', 'Alumnos', 'Materias', 'Tareas'])
  })

  it('con «los dos» hay las dos entradas, con ids distintos y cada una a su lista', () => {
    const entradas = resolverCaparazon(con('curso', 'ambos'), '/teacher').entradas
    expect(entradas.map((e) => e.etiqueta)).toEqual(['Hoy', 'Alumnos', 'Cursos', 'Materias', 'Tareas'])
    expect(entradas.map((e) => e.href)).toContain('/teacher?seccion=alumnos&vista=alumnos')
    expect(entradas.map((e) => e.href)).toContain('/teacher?seccion=alumnos&vista=grupos')
    expect(new Set(entradas.map((e) => e.id)).size).toBe(5)
  })

  it('BV6b · la coordinación del instituto no marca ninguna pestaña ni pide la acción primaria', () => {
    expect(entradaActiva('docente', '/teacher/institucion', null)).toBeNull()
    expect(entradaActiva('docente', '/teacher/institucion/seguimiento', null)).toBeNull()
    expect(esPantallaDeInstitucion('/teacher/institucion/seguimiento')).toBe(true)
    expect(esPantallaDeInstitucion('/teacher')).toBe(false)
    expect(esPantallaDeInstitucion('/teacher/institucionales')).toBe(false)
  })

  it('con «los dos» la activa sigue a la vista; sin ?vista=, a la de la modalidad', () => {
    const ambos = { modalidad: 'curso' as const }
    expect(entradaActiva('docente', '/teacher', 'alumnos', { vista: 'alumnos', ambos })).toBe('alumnos')
    expect(entradaActiva('docente', '/teacher', 'alumnos', { vista: 'grupos', ambos })).toBe('cursos')
    expect(entradaActiva('docente', '/teacher', 'alumnos', { ambos })).toBe('cursos')
    expect(entradaActiva('docente', '/teacher', 'alumnos', { ambos: { modalidad: 'particular' } })).toBe('alumnos')
    expect(entradaActiva('docente', '/teacher/grupos/4', null, { ambos })).toBe('cursos')
    expect(entradaActiva('docente', '/teacher/alumnos/u1', null, { ambos })).toBe('alumnos')
    expect(entradaActiva('docente', '/teacher', 'materias', { ambos })).toBe('materias')
  })
})

describe('entradaActiva', () => {
  it('sin ?seccion=, el inicio del docente es Hoy', () => {
    expect(entradaActiva('docente', '/teacher', null)).toBe('hoy')
  })

  it('AG2 · los links de siempre (?vista=, ?agregar=1) marcan Alumnos/Grupos', () => {
    expect(entradaActiva('docente', '/teacher', null, { vista: 'grupos' })).toBe('alumnos')
    expect(entradaActiva('docente', '/teacher', null, { agregar: true })).toBe('alumnos')
    expect(entradaActiva('docente', '/teacher', 'alumnos')).toBe('alumnos')
  })

  it('AG2 · grupos, fichas y diagnósticos cuelgan de Alumnos/Grupos; banco, importar y correcciones, de Tareas', () => {
    for (const ruta of ['/teacher/grupos/4', '/teacher/alumnos/u1', '/teacher/alumnos/invitacion/3', '/teacher/diagnosticos/cargar/9']) {
      expect(entradaActiva('docente', ruta, null)).toBe('alumnos')
    }
    for (const ruta of ['/teacher/banco', '/teacher/banco/traer', '/teacher/importar', '/teacher/correcciones', '/teacher/tareas/7/revisar']) {
      expect(entradaActiva('docente', ruta, null)).toBe('tareas')
    }
  })

  it('la sección del docente la manda la URL', () => {
    expect(entradaActiva('docente', '/teacher', 'materias')).toBe('materias')
    expect(entradaActiva('docente', '/teacher', 'tareas')).toBe('tareas')
  })

  it('una sección desconocida cae en Hoy en vez de no marcar nada', () => {
    expect(entradaActiva('docente', '/teacher', 'cualquiera')).toBe('hoy')
  })

  it('el diagnóstico cuelga de Alumnos/Grupos, diga lo que diga ?seccion=', () => {
    expect(entradaActiva('docente', '/teacher/diagnostico', 'tareas')).toBe('alumnos')
  })

  it('historial y tips son los dos "Mi progreso"', () => {
    expect(entradaActiva('alumno', '/history', null)).toBe('progreso')
    expect(entradaActiva('alumno', '/tips', null)).toBe('progreso')
  })

  it('«Mi progreso» es una sola pantalla (BE2): la barra apunta a /history y /aulas sigue siendo «Mis tareas»', () => {
    const progreso = resolverCaparazon(alumno, '/aulas').entradas.find((e) => e.id === 'progreso')
    expect(progreso?.href).toBe('/history')
    expect(entradaActiva('alumno', progreso!.href, null)).toBe('progreso')
    expect(entradaActiva('alumno', '/aulas', null)).toBe('tareas')
    expect(entradaActiva('alumno', '/aulas/12', null)).toBe('tareas')
  })

  it('marca Mis tareas y Practicar', () => {
    expect(entradaActiva('alumno', '/aulas', null)).toBe('tareas')
    expect(entradaActiva('alumno', '/practicar', null)).toBe('practicar')
  })

  it('en una pantalla legal no hay entrada activa', () => {
    expect(entradaActiva('docente', '/terminos', null)).toBeNull()
    expect(entradaActiva('alumno', '/privacidad', null)).toBeNull()
  })

  it('visitante e invitado no tienen entradas que marcar', () => {
    expect(entradaActiva('visitante', '/aulas', null)).toBeNull()
    expect(entradaActiva('invitado', '/aulas', null)).toBeNull()
  })
})

describe('inicioDe — a dónde va cada quien desde la raíz', () => {
  it('el visitante se queda en la entrada', () => {
    expect(inicioDe(visitante)).toBeNull()
  })

  it('el docente va a su panel, que abre en Hoy', () => {
    expect(inicioDe(docente)).toBe('/teacher')
  })

  it('alumno e invitado van a Mis tareas', () => {
    expect(inicioDe(alumno)).toBe('/aulas')
    expect(inicioDe(invitado)).toBe('/aulas')
  })

  it('una cuenta sin rol se queda en la raíz, que le muestra la bienvenida', () => {
    expect(inicioDe({ rol: null, esInvitado: false })).toBeNull()
  })
})

describe('P3 · qué campanita va en la barra', () => {
  const alumno = { rol: 'ALUMNO' as const, esInvitado: false }
  const docente = { rol: 'DOCENTE' as const, esInvitado: false }
  const invitado = { rol: null, esInvitado: true }

  it('el alumno y el invitado tienen la suya, en todas sus pantallas', () => {
    for (const ruta of ['/aulas', '/practicar', '/history', '/reportes/3']) {
      expect(resolverCaparazon(alumno, ruta).campanita).toBe('alumno')
      expect(resolverCaparazon(invitado, ruta).campanita).toBe('alumno')
    }
  })

  it('el docente, la suya; en la vista de alumno, ninguna', () => {
    expect(resolverCaparazon(docente, '/teacher').campanita).toBe('docente')
    expect(resolverCaparazon(docente, '/aulas')).toMatchObject({ vistaPrevia: true, campanita: null })
  })

  it('el visitante no tiene campanita', () => {
    expect(resolverCaparazon(null, '/').campanita).toBeNull()
  })
})

describe('W1 · el banco y la revisión de una tarea son de "Mis tareas"', () => {
  it('marca Mis tareas', () => {
    expect(entradaActiva('docente', '/teacher/banco', null)).toBe('tareas')
    expect(entradaActiva('docente', '/teacher/tareas/12/revisar', null)).toBe('tareas')
    expect(entradaActiva('docente', '/teacher/grupos/3', null)).toBe('alumnos')
  })
})

describe('AG2 · ayuda, novedades y precios llevan la barra de quien mira', () => {
  it.each(['/ayuda', '/ayuda/diagnostico', '/novedades', '/novedades/x', '/precios', '/precios/pagar'])('un docente en %s sigue en su barra', (ruta) => {
    expect(resolverCaparazon({ rol: 'DOCENTE', esInvitado: false }, ruta)).toMatchObject({ contexto: 'docente', vistaPrevia: false })
  })

  it('el alumno en esas rutas sigue con la suya, y /autodidacta marca «practicar»', () => {
    expect(resolverCaparazon({ rol: 'ALUMNO', esInvitado: false }, '/ayuda')).toMatchObject({ contexto: 'alumno', vistaPrevia: false })
    expect(entradaActiva('alumno', '/autodidacta', null)).toBe('practicar')
    expect(entradaActiva('alumno', '/autodidacta/5', null)).toBe('practicar')
  })
})

describe('AT1 · «Mi cuenta» es del docente y no una pantalla de alumno', () => {
  it.each(['/cuenta', '/cuenta/avisos', '/cuenta/borrar'])('un docente en %s sigue en su barra, sin vista previa', (ruta) => {
    expect(resolverCaparazon({ rol: 'DOCENTE', esInvitado: false }, ruta)).toMatchObject({ contexto: 'docente', vistaPrevia: false, campanita: 'docente' })
  })

  it('una ruta que sólo empieza parecido no cuenta: /cuentas es una pantalla de alumno para un docente', () => {
    expect(resolverCaparazon({ rol: 'DOCENTE', esInvitado: false }, '/cuentas')).toMatchObject({ contexto: 'alumno', vistaPrevia: true })
  })

  it('ninguna entrada queda marcada en «Mi cuenta»', () => {
    expect(entradaActiva('docente', '/cuenta', null)).toBeNull()
  })
})

describe('BJ3 · «Mis tareas» o «Mis materias» en la barra del alumno', () => {
  const con = (contextoAlumno: 'grupos' | 'materias' | 'nada' | null) => ({ ...alumno, contextoAlumno })

  it('sin grupos y con materias: «Mis materias» lleva a /autodidacta', () => {
    const entradas = resolverCaparazon(con('materias'), '/aulas').entradas
    expect(entradas.map((e) => e.etiqueta)).toEqual(['Mis materias', 'Practicar', 'Mi progreso'])
    expect(entradas[0]).toMatchObject({ id: 'materias', href: '/autodidacta' })
  })

  it('con grupos (tenga o no materias), sin nada o sin dato: «Mis tareas» como siempre', () => {
    for (const c of ['grupos', 'nada', null] as const) {
      const entradas = resolverCaparazon(con(c), '/aulas').entradas
      expect(entradas.map((e) => e.etiqueta)).toEqual(['Mis tareas', 'Practicar', 'Mi progreso'])
      expect(entradas[0].href).toBe('/aulas')
    }
    expect(etiquetas(alumno, '/aulas')[0]).toBe('Mis tareas')
  })

  it('el invitado y el docente no cambian', () => {
    expect(resolverCaparazon({ ...invitado, contextoAlumno: 'materias' }, '/aulas').entradas).toEqual([])
    expect(etiquetas({ ...docente, contextoAlumno: 'materias' } as never, '/aulas')[0]).toBe('Mis tareas')
    expect(etiquetas({ ...docente, contextoAlumno: 'materias' } as never, '/teacher')[0]).toBe('Hoy')
  })

  it('EQE3 · sin nada todavía, en «Me preparo solo» ya dice «Mis materias»; en el resto, «Mis tareas»', () => {
    const quien = { rol: 'ALUMNO' as const, esInvitado: false, contextoAlumno: 'nada' as const }
    for (const ruta of ['/autodidacta', '/autodidacta/nueva']) {
      expect(resolverCaparazon(quien, ruta).entradas[0].id).toBe('materias')
      expect(entradaActiva('alumno', ruta, null, { contextoAlumno: 'nada' })).toBe('materias')
    }
    expect(resolverCaparazon(quien, '/aulas').entradas[0].id).toBe('tareas')
    expect(entradaActiva('alumno', '/aulas', null, { contextoAlumno: 'nada' })).toBe('tareas')
  })

  it('con «Mis materias», /autodidacta y /aulas la marcan; sin eso, /autodidacta marca Practicar', () => {
    expect(entradaActiva('alumno', '/autodidacta', null, { contextoAlumno: 'materias' })).toBe('materias')
    expect(entradaActiva('alumno', '/autodidacta/7', null, { contextoAlumno: 'materias' })).toBe('materias')
    expect(entradaActiva('alumno', '/aulas', null, { contextoAlumno: 'materias' })).toBe('materias')
    expect(entradaActiva('alumno', '/practicar', null, { contextoAlumno: 'materias' })).toBe('practicar')
    expect(entradaActiva('alumno', '/autodidacta', null)).toBe('practicar')
    expect(entradaActiva('alumno', '/aulas', null, { contextoAlumno: 'grupos' })).toBe('tareas')
  })
})

describe('BV (C12) · aviso de invitado', () => {
  it('no va en la materia del portal ni en /autodidacta', () => {
    expect(muestraAvisoDeInvitado('/autodidacta')).toBe(false)
    expect(muestraAvisoDeInvitado('/autodidacta/12')).toBe(false)
  })
  it('sigue en el aula y en el resto', () => {
    expect(muestraAvisoDeInvitado('/aulas')).toBe(true)
    expect(muestraAvisoDeInvitado('/quiz')).toBe(true)
    expect(muestraAvisoDeInvitado('/autodidactas')).toBe(true)
  })
})

describe('ux84-8 · /preparar, sin materias todavía, ya es «Mis materias»', () => {
  const quien = { rol: 'ALUMNO' as const, esInvitado: false, contextoAlumno: 'nada' as const }

  it.each(['/preparar', '/preparar/fecha'])('%s: la barra dice «Mis materias» y queda marcada', (ruta) => {
    expect(resolverCaparazon(quien, ruta).entradas[0].id).toBe('materias')
    expect(entradaActiva('alumno', ruta, null, { contextoAlumno: 'nada' })).toBe('materias')
    expect(entradaActiva('alumno', ruta, null, { contextoAlumno: 'materias' })).toBe('materias')
  })

  it('con grupos sigue «Mis tareas», y una ruta que solo empieza igual no cuenta', () => {
    expect(resolverCaparazon({ ...quien, contextoAlumno: 'grupos' }, '/preparar').entradas[0].id).toBe('tareas')
    expect(resolverCaparazon(quien, '/preparar-otra').entradas[0].id).toBe('tareas')
  })
})
