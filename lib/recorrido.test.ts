import { describe, expect, it } from 'vitest'
import {
  avanzarRecorrido,
  cerrarRecorrido,
  elegirObjetivo,
  estaEnLaRuta,
  iniciarRecorrido,
  leerRecorrido,
  pasoParaMostrar,
  declararPasosHechos,
  debeSeguirEsperando,
  pasosHechosDelRecorrido,
  posicionDelGlobo,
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

describe('AT4 · posicionDelGlobo: nunca tapa el objetivo', () => {
  const medidas = (ancho: number, alto: number, globoAlto: number) => ({
    ventana: { ancho, alto },
    globo: { ancho: 320, alto: globoAlto },
    margen: 12,
    barra: 68,
  })
  const caja = (top: number, left: number, width: number, height: number) => ({ top, left, width, height })
  /** ¿El globo ya colocado se pisa con el objetivo? */
  function seTapan(c: ReturnType<typeof caja>, p: ReturnType<typeof posicionDelGlobo>, globoAlto: number) {
    const alto = Math.min(globoAlto, p.altoMaximo)
    return p.left < c.left + c.width && p.left + p.ancho > c.left && p.top < c.top + c.height && p.top + alto > c.top
  }

  it('un botón en la mitad de arriba lleva el globo abajo', () => {
    const c = caja(200, 100, 160, 44)
    const p = posicionDelGlobo(c, medidas(1280, 800, 150))
    expect(p.lado).toBe('abajo')
    expect(p.top).toBe(256)
    expect(p.desplazar).toBe(0)
    expect(seTapan(c, p, 150)).toBe(false)
  })

  it('un botón en la mitad de abajo lleva el globo arriba', () => {
    const c = caja(600, 100, 160, 44)
    const p = posicionDelGlobo(c, medidas(1280, 800, 150))
    expect(p.lado).toBe('arriba')
    expect(p.top).toBe(600 - 12 - 150)
    expect(seTapan(c, p, 150)).toBe(false)
  })

  it('si el lado preferido no entra con el alto real, usa el otro', () => {
    // Botón apenas pasada la mitad, con un globo alto: abajo no entra, arriba sí.
    const c = caja(380, 100, 160, 44)
    const p = posicionDelGlobo(c, medidas(1280, 800, 330))
    expect(p.lado).toBe('abajo')
    expect(seTapan(c, p, 330)).toBe(false)
    // Un globo bajo entra en el preferido.
    expect(posicionDelGlobo(caja(300, 100, 160, 44), medidas(1280, 800, 330)).lado).toBe('abajo')
  })

  it('un objetivo que ocupa casi todo el alto, con lugar a los costados, lleva el globo al costado', () => {
    const c = caja(80, 20, 300, 640)
    const p = posicionDelGlobo(c, medidas(1280, 800, 200))
    expect(p.lado).toBe('derecha')
    expect(seTapan(c, p, 200)).toBe(false)
    const d = caja(80, 900, 300, 640)
    expect(posicionDelGlobo(d, medidas(1280, 800, 200)).lado).toBe('izquierda')
  })

  it('sin lugar ni a los costados (celular), pide mover la página lo justo para que entre', () => {
    // 390 × 844: botón ancho en el medio, globo alto. No entra arriba ni abajo y los costados no existen.
    const c = caja(330, 12, 366, 300)
    const p = posicionDelGlobo(c, medidas(390, 844, 300))
    expect(p.lado).toBe('desplazar')
    expect(p.tapa).toBe(false)
    expect(p.desplazar).not.toBe(0)
    // Con la página ya movida, el objetivo cambió de lugar y ahora entra sin tapar.
    const movida = caja(c.top - p.desplazar, c.left, c.width, c.height)
    const despues = posicionDelGlobo(movida, medidas(390, 844, 300))
    expect(['arriba', 'abajo']).toContain(despues.lado)
    expect(despues.desplazar).toBe(0)
    expect(seTapan(movida, despues, 300)).toBe(false)
  })

  it('un objetivo más alto que la pantalla lleva su comienzo a la vista y el globo queda abajo (tapa)', () => {
    const c = caja(150, 12, 366, 1500)
    const p = posicionDelGlobo(c, medidas(390, 844, 200))
    expect(p.lado).toBe('sobre')
    expect(p.tapa).toBe(true)
    expect(p.desplazar).toBe(150 - 80)
    expect(p.top + 200).toBeLessThanOrEqual(844 - 12)
  })

  it('el globo se queda en la pantalla: ancho acotado, a la izquierda y al borde derecho', () => {
    const p = posicionDelGlobo(caja(100, 1200, 70, 40), medidas(1280, 800, 150))
    expect(p.left + p.ancho).toBeLessThanOrEqual(1280 - 12)
    expect(posicionDelGlobo(caja(100, 0, 70, 40), medidas(390, 844, 150)).ancho).toBe(320)
    expect(posicionDelGlobo(caja(100, 0, 70, 40), medidas(320, 700, 150)).ancho).toBe(296)
  })

  it('con poca altura (1280 × 600) el alto máximo respeta la barra y los márgenes', () => {
    expect(posicionDelGlobo(caja(300, 100, 160, 44), medidas(1280, 600, 150)).altoMaximo).toBe(600 - 68 - 24)
  })
})

describe('AT5 · «Mostrame dónde» no vuelve si el paso ya está hecho', () => {
  const delPaso = (completaCon?: string) => paso({ objetivo: 'temario', ruta: '/teacher?seccion=materias', completaCon })
  const aca = params('seccion=materias')

  it('no muestra un paso cuyo paso de «Tus primeros pasos» ya está hecho', () => {
    const estado = { pasos: [delPaso('temario')], indice: 0 }
    expect(pasoParaMostrar(estado, '/teacher', aca, [])?.objetivo).toBe('temario')
    expect(pasoParaMostrar(estado, '/teacher', aca, ['alumno'])?.objetivo).toBe('temario')
    expect(pasoParaMostrar(estado, '/teacher', aca, ['temario'])).toBeNull()
  })

  it('un paso sin marca (como-hago, la demo) se muestra aunque exista un paso hecho con ese nombre', () => {
    const estado = { pasos: [delPaso()], indice: 0 }
    expect(pasoParaMostrar(estado, '/teacher', aca, ['temario'])?.objetivo).toBe('temario')
  })

  it('declararPasosHechos cierra el recorrido que señala un paso ya hecho', () => {
    const almacen = memoria()
    declararPasosHechos([], almacen)
    iniciarRecorrido([delPaso('temario')], almacen)
    declararPasosHechos(['alumno'], almacen)
    expect(leerRecorrido(almacen)).not.toBeNull()
    declararPasosHechos(['alumno', 'temario'], almacen)
    expect(leerRecorrido(almacen)).toBeNull()
    expect(pasosHechosDelRecorrido()).toEqual(['alumno', 'temario'])
    declararPasosHechos([], almacen)
  })

  it('la marca sobrevive al guardado (sessionStorage) y se valida', () => {
    const almacen = memoria()
    iniciarRecorrido([delPaso('temario')], almacen)
    expect(leerRecorrido(almacen)?.pasos[0].completaCon).toBe('temario')
    almacen.setItem('maestria-recorrido', JSON.stringify({ indice: 0, pasos: [{ ...delPaso(), completaCon: 3 }] }))
    expect(leerRecorrido(almacen)).toBeNull()
  })
})

describe('AT4 · tocarAlSeguir', () => {
  it('se guarda y se lee', () => {
    const almacen = memoria()
    iniciarRecorrido([paso({ tocarAlSeguir: true })], almacen)
    expect(leerRecorrido(almacen)?.pasos[0].tocarAlSeguir).toBe(true)
  })
})

describe('AT4 · el globo queda dentro de la pantalla aunque el objetivo no', () => {
  const m = { ventana: { ancho: 1280, alto: 800 }, globo: { ancho: 320, alto: 150 }, margen: 12, barra: 68 }
  it('objetivo muy arriba (fuera de la pantalla): el globo no sube por debajo de la barra ni se sale', () => {
    const p = posicionDelGlobo({ top: -400, left: 100, width: 160, height: 44 }, m)
    expect(p.top).toBeGreaterThanOrEqual(68 + 12)
    expect(p.top + 150).toBeLessThanOrEqual(800 - 12)
  })
  it('objetivo muy abajo (fuera de la pantalla): el globo queda dentro', () => {
    const p = posicionDelGlobo({ top: 1500, left: 100, width: 160, height: 44 }, m)
    expect(p.top).toBeGreaterThanOrEqual(68 + 12)
    expect(p.top + 150).toBeLessThanOrEqual(800 - 12)
  })
})

describe('LS66 · debeSeguirEsperando: la espera del objetivo no corre mientras la pantalla está cargando', () => {
  it('sin nada cargando, vence a los 6 s: no cambia lo de siempre', () => {
    expect(debeSeguirEsperando(6_000, false, 6_000)).toBe(false)
  })
  it('con una carga en curso sigue esperando después de los 6 s', () => {
    expect(debeSeguirEsperando(6_000, true, 6_000)).toBe(true)
    expect(debeSeguirEsperando(12_000, true, 6_000)).toBe(true)
  })
  it('pero no para siempre: a las 3 esperas (18 s) vence aunque la carga siga', () => {
    expect(debeSeguirEsperando(17_999, true, 6_000)).toBe(true)
    expect(debeSeguirEsperando(18_000, true, 6_000)).toBe(false)
  })
})
