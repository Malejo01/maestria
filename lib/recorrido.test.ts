import { describe, expect, it } from 'vitest'
import {
  avanzarRecorrido,
  cerrarRecorrido,
  elegirObjetivo,
  estaEnLaRuta,
  iniciarRecorrido,
  leerRecorrido,
  pasoParaMostrar,
  selectorDelObjetivo,
  type PasoDelRecorrido,
} from './recorrido'

function memoria() {
  const datos = new Map<string, string>()
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  }
}

const params = (consulta: string) => new URLSearchParams(consulta)
const paso = (parcial: Partial<PasoDelRecorrido> = {}): PasoDelRecorrido => ({
  ruta: '/teacher?seccion=alumnos',
  objetivo: 'alumno',
  texto: 'Tocá «Alumno».',
  ...parcial,
})

describe('estaEnLaRuta', () => {
  it('el camino y los parámetros de la ruta tienen que estar; la URL puede tener más', () => {
    expect(estaEnLaRuta('/teacher?seccion=alumnos', '/teacher', params('seccion=alumnos&vista=grupos'))).toBe(true)
  })
  it('otro valor de un parámetro no es la misma pantalla', () => {
    expect(estaEnLaRuta('/teacher?seccion=alumnos', '/teacher', params('seccion=tareas'))).toBe(false)
    expect(estaEnLaRuta('/teacher?seccion=alumnos', '/teacher', params(''))).toBe(false)
  })
  it('otro camino no es la misma pantalla', () => {
    expect(estaEnLaRuta('/teacher', '/aulas', params(''))).toBe(false)
    expect(estaEnLaRuta('/teacher', null, null)).toBe(false)
  })
  it('una barra al final no cambia nada', () => {
    expect(estaEnLaRuta('/teacher/', '/teacher', params(''))).toBe(true)
  })
  it('una ruta sin parámetros se cumple en cualquier consulta', () => {
    expect(estaEnLaRuta('/teacher', '/teacher', null)).toBe(true)
  })
})

describe('el estado del recorrido sobrevive en el almacén', () => {
  it('se inicia, se lee y avanza hasta terminar', () => {
    const almacen = memoria()
    const pasos = [paso(), paso({ objetivo: 'cuestionario', ruta: '/teacher?seccion=tareas' })]
    expect(iniciarRecorrido(pasos, almacen)).toEqual({ pasos, indice: 0 })
    expect(leerRecorrido(almacen)?.indice).toBe(0)
    expect(avanzarRecorrido(almacen)?.indice).toBe(1)
    expect(avanzarRecorrido(almacen)).toBeNull()
    expect(leerRecorrido(almacen)).toBeNull()
  })

  it('cerrar lo borra', () => {
    const almacen = memoria()
    iniciarRecorrido([paso()], almacen)
    cerrarRecorrido(almacen)
    expect(leerRecorrido(almacen)).toBeNull()
  })

  it('no inicia una lista vacía ni pasos mal formados', () => {
    const almacen = memoria()
    expect(iniciarRecorrido([], almacen)).toBeNull()
    expect(iniciarRecorrido([paso({ objetivo: '' })], almacen)).toBeNull()
    expect(leerRecorrido(almacen)).toBeNull()
  })

  it('datos rotos o sin almacenamiento: no hay recorrido', () => {
    expect(leerRecorrido(null)).toBeNull()
    expect(leerRecorrido({ getItem: () => '{no es json', setItem: () => {}, removeItem: () => {} })).toBeNull()
    expect(leerRecorrido({ getItem: () => JSON.stringify({ pasos: [paso()], indice: 3 }), setItem: () => {}, removeItem: () => {} })).toBeNull()
  })
})

describe('sinObjetivo: qué decir cuando falta el botón', () => {
  const anterior = paso({ objetivo: 'cuestionario', ruta: '/teacher?seccion=tareas&armar=1' })
  const conAviso = paso({ sinObjetivo: { texto: 'Primero armá un cuestionario.', accion: { texto: 'Ir al paso 3', paso: anterior } } })

  it('se guarda y se lee junto con el paso', () => {
    const almacen = memoria()
    iniciarRecorrido([conAviso], almacen)
    expect(leerRecorrido(almacen)?.pasos[0].sinObjetivo?.accion?.paso.objetivo).toBe('cuestionario')
  })

  it('un aviso mal formado invalida el recorrido', () => {
    const almacen = memoria()
    expect(iniciarRecorrido([paso({ sinObjetivo: { texto: 3 } as never })], almacen)).toBeNull()
    expect(iniciarRecorrido([paso({ sinObjetivo: { texto: 'x', accion: { texto: 'y', paso: { ruta: '' } } } as never })], almacen)).toBeNull()
  })
})

describe('pasoParaMostrar', () => {
  const estado = { pasos: [paso()], indice: 0 }
  it('muestra el paso sólo en su pantalla', () => {
    expect(pasoParaMostrar(estado, '/teacher', params('seccion=alumnos'))?.objetivo).toBe('alumno')
    expect(pasoParaMostrar(estado, '/teacher', params('seccion=tareas'))).toBeNull()
    expect(pasoParaMostrar(null, '/teacher', params('seccion=alumnos'))).toBeNull()
  })
})

describe('elegirObjetivo y selectorDelObjetivo', () => {
  it('toma el primero que se ve', () => {
    expect(elegirObjetivo([{ visible: false }, { visible: true }, { visible: true }])).toBe(1)
  })
  it('si ninguno se ve, ninguno', () => {
    expect(elegirObjetivo([{ visible: false }])).toBe(-1)
    expect(elegirObjetivo([])).toBe(-1)
  })
  it('el selector va por data-recorrido y escapa las comillas', () => {
    expect(selectorDelObjetivo('ficha')).toBe('[data-recorrido="ficha"]')
    expect(selectorDelObjetivo('a"b')).toBe('[data-recorrido="a\\"b"]')
  })
})
