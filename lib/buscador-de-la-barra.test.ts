import { describe, expect, it } from 'vitest'
import {
  LIMITES,
  armarLista,
  cuantosResultados,
  elegidoConEnter,
  esAtajoDeBusqueda,
  hayQueBuscar,
  ATAJOS_DEL_BUSCADOR,
  PAGINAS,
  RUTA_DE_ALUMNOS,
  moverActivo,
  palabrasDe,
  puntaje,
  resultadosDeAyuda,
  resultadosDeTareas,
  resultadosDeMaterias,
  type DatosDelBuscador,
} from '@/lib/buscador-de-la-barra'
import { ACCIONES, accionesPara } from '@/lib/como-hago'
import type { AlumnoBuscable } from '@/lib/buscar-alumno'

const alumno = (clave: string, nombre: string, extra: Partial<AlumnoBuscable> = {}): AlumnoBuscable => ({
  clave,
  userId: clave,
  pendiente: null,
  nombre,
  ...extra,
})

const DATOS: DatosDelBuscador = {
  alumnos: [
    alumno('a1', 'Mónica Pérez'),
    alumno('a2', 'Lucas Monteverde'),
    alumno('a3', 'Sofía Ramírez'),
    alumno('p1', 'Beto Ruiz', { userId: null, pendiente: { invitacionId: 7 } }),
    alumno('sin-ficha', 'Alguien Sin Ficha', { userId: null }),
  ],
  tareas: [
    { id: 1, titulo: 'Fracciones: suma y resta', materia: 'Matemática' },
    { id: 2, titulo: 'Ecuaciones de primer grado', materia: 'Matemática' },
    { id: 3, titulo: 'La célula', materia: 'Biología' },
  ],
  materias: [
    { id: 10, nombre: 'Matemática 2.º año' },
    { id: 11, nombre: 'Biología' },
  ],
  acciones: ACCIONES,
  articulos: [{ slug: 'diagnostico', titulo: 'Armar un diagnóstico', resumen: 'Una evaluación para saber cómo arrancan.' }],
}

describe('BD12 · una acción y una guía con el mismo título son un solo resultado', () => {
  const accion = ACCIONES.find((a) => a.titulo === 'Mandarle una tarea a un solo alumno')!
  const guia = { slug: 'mandar-a-un-alumno', titulo: 'MANDARLE una tarea a un solo alumno', resumen: 'Cómo mandarle una tarea a uno.' }

  it('la guía va como opción propia justo debajo de la acción, sin repetir el título suelto', () => {
    const r = resultadosDeAyuda(ACCIONES, [guia, { slug: 'otra', titulo: 'Otra guía', resumen: 'tarea a un solo alumno' }], 'solo alumno')
    const i = r.findIndex((x) => x.accionId === accion.id)
    expect(r[i + 1]).toMatchObject({ tipo: 'articulo', clave: 'articulo-mandar-a-un-alumno', titulo: `${accion.titulo} · Leer la guía`, href: '/ayuda/mandar-a-un-alumno' })
    expect(r.filter((x) => x.titulo === guia.titulo)).toHaveLength(0)
    expect(r.some((x) => x.clave === 'articulo-otra')).toBe(true)
  })

  it('sin guía del mismo título, no hay opción de guía', () => {
    const r = resultadosDeAyuda(ACCIONES, [], 'solo alumno')
    expect(r.some((x) => x.tipo === 'articulo')).toBe(false)
  })
})

describe('palabrasDe y puntaje', () => {
  it('sin tildes, sin mayúsculas y sin relleno', () => {
    expect(palabrasDe('  Cómo HAGO para IMPRIMIR una Tarea  ')).toEqual(['imprimir', 'tarea'])
    expect(palabrasDe('Mónica   PÉREZ')).toEqual(['monica', 'perez'])
    expect(palabrasDe('cómo hago para mandar la tarea')).toEqual(['mandar', 'tarea'])
  })

  it('todas las palabras tienen que estar; al comienzo de una palabra vale más', () => {
    expect(puntaje('Tareas guardadas', ['tarea'])).toBe(2)
    expect(puntaje('Cuestionarios de la tarea', ['tarea'])).toBe(2)
    expect(puntaje('Subtarea', ['tarea'])).toBe(1)
    expect(puntaje('Tareas guardadas', ['tarea', 'banco'])).toBeNull()
    expect(puntaje('lo que sea', [])).toBeNull()
  })

  it('hay que escribir al menos dos letras', () => {
    expect(hayQueBuscar('')).toBe(false)
    expect(hayQueBuscar(' a ')).toBe(false)
    expect(hayQueBuscar('al')).toBe(true)
  })
})

describe('armarLista', () => {
  it('sin texto, no hay nada (ni «preguntar»)', () => {
    expect(armarLista(DATOS, '')).toEqual({ grupos: [], filas: [] })
    expect(armarLista(DATOS, ' x ')).toEqual({ grupos: [], filas: [] })
  })

  it('busca alumnos sin tildes ni mayúsculas y lleva a su ficha', () => {
    const lista = armarLista(DATOS, 'MONICA')
    const g = lista.grupos.find((x) => x.clave === 'alumnos')!
    expect(g.resultados.map((r) => r.titulo)).toEqual(['Mónica Pérez'])
    expect(g.resultados[0].href).toBe('/teacher/alumnos/a1')
  })

  it('los que no tienen ficha no aparecen y las invitaciones llevan a la suya', () => {
    expect(armarLista(DATOS, 'ficha').grupos.find((x) => x.clave === 'alumnos')).toBeUndefined()
    const beto = armarLista(DATOS, 'beto').grupos[0].resultados[0]
    expect(beto.href).toBe('/teacher/alumnos/invitacion/7')
    expect(beto.detalle).toContain('Todavía no entró')
  })

  it('busca a la vez en alumnos, tareas, materias y ayuda, en ese orden', () => {
    const lista = armarLista(DATOS, 'mat')
    const orden = ['alumnos', 'tareas', 'materias', 'ayuda']
    const claves = lista.grupos.map((g) => g.clave)
    expect(claves.length).toBeGreaterThan(1)
    expect(claves).toEqual(orden.filter((c) => claves.includes(c as never)))
    const tareas = armarLista(DATOS, 'fracciones').grupos.find((g) => g.clave === 'tareas')!
    expect(tareas.resultados[0]).toMatchObject({ tipo: 'tarea', titulo: 'Fracciones: suma y resta', href: expect.stringMatching(/^\/teacher\?seccion=tareas&destacar=\d+$/) })
    const materias = armarLista(DATOS, 'biologia').grupos.find((g) => g.clave === 'materias')!
    expect(materias.resultados[0]).toMatchObject({ tipo: 'materia', titulo: 'Biología', href: expect.stringMatching(/^\/teacher\?seccion=materias&destacar=\d+$/) })
  })

  it('las acciones de la ayuda se encuentran por título y por sinónimos', () => {
    const imprimir = armarLista(DATOS, 'imprimir tarea').grupos.find((g) => g.clave === 'ayuda')!
    expect(imprimir.resultados[0]).toMatchObject({ tipo: 'accion', accionId: 'imprimir-tarea' })
    const calendario = armarLista(DATOS, 'cuándo rinde').grupos.find((g) => g.clave === 'ayuda')!
    expect(calendario.resultados.map((r) => r.accionId)).toContain('calendario-examenes')
    const diag = armarLista(DATOS, 'diagnostico').grupos.find((g) => g.clave === 'ayuda')!
    expect(diag.resultados.find((r) => r.tipo === 'articulo')).toMatchObject({ href: '/ayuda/diagnostico' })
  })

  it('cada acción nueva de AO, AP y AS se encuentra con sus propias palabras', () => {
    const casos: [string, string][] = [
      ['imprimir una tarea', 'imprimir-tarea'],
      ['banco de preguntas', 'banco-de-preguntas'],
      ['calendario de examenes', 'calendario-examenes'],
      ['importar alumnos', 'importar-alumnos'],
      ['informe a la familia', 'informe-familia'],
      ['en vivo', 'en-vivo'],
      ['pidio pista', 'ver-pistas'],
      ['mandar a un alumno', 'mandar-a-un-alumno'],
    ]
    for (const [frase, id] of casos) {
      const ayuda = armarLista(DATOS, frase).grupos.find((g) => g.clave === 'ayuda')
      expect(ayuda?.resultados.map((r) => r.accionId), frase).toContain(id)
    }
  })

  it('respeta el tope de cada grupo', () => {
    const muchos: DatosDelBuscador = { ...DATOS, alumnos: Array.from({ length: 20 }, (_, i) => alumno(`x${i}`, `Ana ${i}`)) }
    const g = armarLista(muchos, 'ana').grupos.find((x) => x.clave === 'alumnos')!
    // Cinco alumnos y, al final, «Ver los 20 alumnos» (nada se corta sin avisar).
    expect(g.resultados).toHaveLength(LIMITES.alumnos + 1)
    expect(g.resultados.slice(0, LIMITES.alumnos).every((r) => r.tipo === 'alumno')).toBe(true)
    expect(g.resultados.at(-1)).toMatchObject({ tipo: 'ver-todos', titulo: 'Ver los 20 alumnos', href: `${RUTA_DE_ALUMNOS}&buscar=ana` })
  })

  it('con cinco o menos alumnos no hay «Ver los N» y «Ver los N» no cuenta como resultado', () => {
    const cinco: DatosDelBuscador = { ...DATOS, alumnos: Array.from({ length: 5 }, (_, i) => alumno(`y${i}`, `Ana ${i}`)) }
    expect(armarLista(cinco, 'ana').filas.some((f) => f.tipo === 'ver-todos')).toBe(false)
    const muchos: DatosDelBuscador = { ...DATOS, alumnos: Array.from({ length: 8 }, (_, i) => alumno(`z${i}`, `Ana ${i}`)) }
    expect(armarLista(muchos, 'ana').filas.filter((f) => f.tipo === 'alumno')).toHaveLength(LIMITES.alumnos)
  })

  it('cada alumno dice sólo el nombre de su grupo, sin repetir la materia', () => {
    const conGrupo: DatosDelBuscador = {
      ...DATOS,
      alumnos: [
        alumno('g1', 'Julia Gómez', { pertenencias: [{ grupoId: 4, grupo: '3.º B', materia: 'Matemática', particular: false }] }),
        alumno('g2', 'Julio Gómez', { pertenencias: [{ grupoId: 4, grupo: '3.º B', materia: 'Matemática', particular: false }, { grupoId: 0, grupo: 'x', materia: 'Física', particular: true }] }),
      ],
    }
    const filas = armarLista(conGrupo, 'gomez').grupos.find((g) => g.clave === 'alumnos')!.resultados
    expect(filas[0].detalle).toBe('3.º B')
    expect(filas[1].detalle).toBe('Particular · 3.º B')
    expect(filas.every((f) => !f.detalle.includes('Matemática'))).toBe(true)
  })

  it('la última fila es siempre «Preguntarle a la ayuda», con la frase tal cual', () => {
    const sinNada = armarLista(DATOS, '  zzz   qqq ')
    expect(sinNada.grupos).toEqual([])
    expect(sinNada.filas).toHaveLength(1)
    expect(sinNada.filas[0]).toMatchObject({ tipo: 'preguntar', pregunta: 'zzz qqq', href: null })
    expect(sinNada.filas[0].titulo).toBe('Preguntarle a la ayuda: «zzz qqq»')
    const con = armarLista(DATOS, 'monica')
    expect(con.filas.at(-1)?.tipo).toBe('preguntar')
    expect(cuantosResultados(con)).toBe(con.filas.length - 1)
  })

  it('una frase larga, como la escribe una persona, no encuentra nada exacto y queda «preguntar»', () => {
    const lista = armarLista(DATOS, 'como le aviso a la mamá de lucas que no vino')
    expect(cuantosResultados(lista)).toBe(0)
    expect(lista.filas).toHaveLength(1)
  })
})

describe('teclado', () => {
  it('las flechas dan la vuelta y empiezan por el primero o el último', () => {
    expect(moverActivo(-1, 1, 3)).toBe(0)
    expect(moverActivo(-1, -1, 3)).toBe(2)
    expect(moverActivo(2, 1, 3)).toBe(0)
    expect(moverActivo(0, -1, 3)).toBe(2)
    expect(moverActivo(0, 1, 0)).toBe(-1)
  })

  it('Enter abre lo marcado; sin marcar, el único resultado; sin ninguno, pregunta; con varios, nada', () => {
    const uno = armarLista(DATOS, 'sofia')
    expect(elegidoConEnter(uno, -1)?.titulo).toBe('Sofía Ramírez')
    expect(elegidoConEnter(uno, 1)?.tipo).toBe('preguntar')
    const ninguno = armarLista(DATOS, 'zzzz')
    expect(elegidoConEnter(ninguno, -1)?.tipo).toBe('preguntar')
    const varios = armarLista(DATOS, 'mat')
    expect(cuantosResultados(varios)).toBeGreaterThan(1)
    expect(elegidoConEnter(varios, -1)).toBeNull()
    expect(elegidoConEnter(varios, 0)).toBe(varios.filas[0])
    expect(elegidoConEnter({ grupos: [], filas: [] }, -1)).toBeNull()
  })

  it('«/» es el atajo salvo que se esté escribiendo en un campo o con Ctrl, Alt o Cmd', () => {
    expect(esAtajoDeBusqueda({ key: '/' }, false)).toBe(true)
    expect(esAtajoDeBusqueda({ key: '/' }, true)).toBe(false)
    expect(esAtajoDeBusqueda({ key: '/', ctrlKey: true }, false)).toBe(false)
    expect(esAtajoDeBusqueda({ key: '/', metaKey: true }, false)).toBe(false)
    expect(esAtajoDeBusqueda({ key: 'a' }, false)).toBe(false)
  })
})

const primeraAccion = (frase: string) =>
  armarLista(DATOS, frase).grupos.find((g) => g.clave === 'ayuda')?.resultados.find((r) => r.tipo === 'accion')?.accionId

describe('AT6a · las frases de Laura, Martín y Mónica encuentran lo correcto', () => {
  it('quién no entregó y recordar', () => {
    for (const frase of ['quién falta', 'quién no entregó', 'no la hizo', 'recordatorio', 'avisarles', 'whatsapp al curso', 'ver quién no hizo la tarea', 'quién no la hizo']) {
      expect(primeraAccion(frase), frase).toBe('quien-falta')
    }
  })

  it('importar preguntas de Moodle, corregir respuestas largas y subir el temario en PDF', () => {
    for (const frase of ['importar preguntas', 'subir preguntas', 'gift', 'xml', 'moodle']) expect(primeraAccion(frase), frase).toBe('importar-preguntas')
    for (const frase of ['corregir', 'respuestas largas', 'ensayos', 'poner nota']) expect(primeraAccion(frase), frase).toBe('corregir-respuestas')
    expect(primeraAccion('subir el temario en pdf')).toBe('subir-programa')
  })

  it('el título gana a los sinónimos y los sinónimos a la guía', () => {
    expect(primeraAccion('ver quién pidió pista')).toBe('ver-pistas')
    expect(primeraAccion('mandarle a un alumno')).toBe('mandar-a-un-alumno')
    expect(primeraAccion('mandarle a una alumna')).toBe('mandar-a-un-alumno')
    // «tarea» está en muchos títulos y sinónimos: «Imprimir una tarea» va antes que las que sólo la nombran en un sinónimo.
    const ayuda = armarLista(DATOS, 'diagnostico').grupos.find((g) => g.clave === 'ayuda')!.resultados
    expect(ayuda.findIndex((r) => r.tipo === 'articulo')).toBeGreaterThan(ayuda.findIndex((r) => r.tipo === 'accion') - 1)
  })

  it('cada acción nueva apunta a una ruta real del docente', () => {
    for (const id of ['quien-falta', 'importar-preguntas', 'corregir-respuestas']) {
      const a = ACCIONES.find((x) => x.id === id)!
      expect(a.ruta).toMatch(/^\/teacher/)
    }
    expect(ACCIONES.find((a) => a.id === 'importar-preguntas')!.ruta).toBe('/teacher/importar')
    expect(ACCIONES.find((a) => a.id === 'corregir-respuestas')!.ruta).toBe('/teacher/correcciones')
  })
})

describe('AT6a · la sección «Páginas»', () => {
  const pagina = (frase: string) => armarLista(DATOS, frase).grupos.find((g) => g.clave === 'paginas')?.resultados[0]

  it('cinco destinos fijos con su subtítulo «Página»', () => {
    expect(PAGINAS.map((p) => p.titulo)).toEqual(['Mi cuenta', 'Cómo das clases', 'Mails que recibís', 'Novedades', 'Mi plan'])
    const casos: [string, string, string][] = [
      ['cuenta', 'Mi cuenta', '/cuenta'],
      ['perfil', 'Mi cuenta', '/cuenta'],
      ['particular', 'Cómo das clases', '/teacher?comoDasClases=1'],
      ['modalidad', 'Cómo das clases', '/teacher?comoDasClases=1'],
      ['avisos', 'Mails que recibís', '/cuenta/avisos'],
      ['notificaciones', 'Mails que recibís', '/cuenta/avisos'],
      ['correo', 'Mails que recibís', '/cuenta/avisos'],
      ['novedades', 'Novedades', '/novedades'],
      ['pagar', 'Mi plan', '/precios'],
      ['precio', 'Mi plan', '/precios'],
      ['vence', 'Mi plan', '/precios'],
    ]
    for (const [frase, titulo, href] of casos) expect(pagina(frase), frase).toMatchObject({ tipo: 'pagina', titulo, href, detalle: 'Página' })
  })

  it('va después de la ayuda y no aparece si nada coincide', () => {
    const claves = armarLista(DATOS, 'plan').grupos.map((g) => g.clave)
    expect(claves.at(-1)).toBe('paginas')
    expect(armarLista(DATOS, 'zzzz qqqq').grupos).toEqual([])
  })
})

describe('AT6a · el buscador vacío', () => {
  it('ofrece cuatro atajos, cada uno una acción del índice', () => {
    expect(ATAJOS_DEL_BUSCADOR.map((a) => a.titulo)).toEqual(['Imprimir una tarea', 'Mandarle una tarea a un alumno', 'Ver quién no la hizo', 'Agregar un alumno'])
    for (const a of ATAJOS_DEL_BUSCADOR) expect(ACCIONES.some((x) => x.id === a.accionId), a.accionId).toBe(true)
  })
})

describe('EQB33.3 · notas e informe', () => {
  it.each([
    ['descargar-notas', ['descargar notas', 'planilla de notas', 'excel', 'csv', 'bajar las notas']],
    ['imprimir-informe', ['imprimir informe', 'informe del curso', 'informe para dirección']],
  ])('%s', (id, frases) => {
    for (const frase of frases) expect(primeraAccion(frase), frase).toBe(id)
  })

  it('«imprimir» e «informe» sueltos siguen ofreciendo primero lo de antes', () => {
    expect(primeraAccion('imprimir')).toBe('imprimir-tarea')
    expect(primeraAccion('informe')).toBe('informe-familia')
  })
})

describe('EQB39.3 · como pregunta quien recién llega', () => {
  it.each([
    ['cómo creo una materia', 'cargar-temario'],
    ['como armo mi curso', 'crear-grupo'],
    ['pasar el link', 'crear-grupo'],
    ['cómo paso el link', 'crear-grupo'],
    ['quitar un alumno', 'quitar-alumno'],
    ['cómo quito a un alumno', 'quitar-alumno'],
    ['sacar un alumno del curso', 'quitar-alumno'],
  ])('«%s» encuentra %s en las dos modalidades', (frase, id) => {
    for (const m of ['curso', 'particular'] as const) {
      expect(resultadosDeAyuda(accionesPara(m), [], frase)[0]?.accionId, `${m}: ${frase}`).toBe(id)
    }
  })
})

describe('EQB40.3 · la forma que se escribió también sirve', () => {
  const guia = (titulo: string) => [{ slug: 'x', titulo, resumen: '' }]
  it.each(['Guía paso a paso', 'Cómo paso las notas'])('«%s» se sigue encontrando con sus palabras', (titulo) => {
    expect(resultadosDeAyuda([], guia(titulo), titulo).map((r) => r.titulo)).toEqual([titulo])
  })
  it('y además con el infinitivo', () => {
    expect(resultadosDeAyuda([], guia('Pasar el link'), 'paso el link')).toHaveLength(1)
  })
})

describe('EQD8.2 · el resultado lleva a esa tarea o materia', () => {
  it('con `destacar`', () => {
    expect(resultadosDeTareas([{ id: 9, titulo: 'Fracciones', materia: 'Matemática' }], 'frac')[0].href).toBe('/teacher?seccion=tareas&destacar=9')
    expect(resultadosDeMaterias([{ id: 4, nombre: 'Historia' }], 'hist')[0].href).toBe('/teacher?seccion=materias&destacar=4')
  })
})
