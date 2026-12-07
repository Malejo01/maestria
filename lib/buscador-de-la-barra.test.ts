import { describe, expect, it } from 'vitest'
import {
  LIMITES,
  armarLista,
  cuantosResultados,
  elegidoConEnter,
  esAtajoDeBusqueda,
  hayQueBuscar,
  moverActivo,
  palabrasDe,
  puntaje,
  type DatosDelBuscador,
} from '@/lib/buscador-de-la-barra'
import { ACCIONES } from '@/lib/como-hago'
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
    expect(tareas.resultados[0]).toMatchObject({ tipo: 'tarea', titulo: 'Fracciones: suma y resta', href: '/teacher?seccion=tareas' })
    const materias = armarLista(DATOS, 'biologia').grupos.find((g) => g.clave === 'materias')!
    expect(materias.resultados[0]).toMatchObject({ tipo: 'materia', titulo: 'Biología', href: '/teacher?seccion=materias' })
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
    expect(g.resultados).toHaveLength(LIMITES.alumnos)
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
