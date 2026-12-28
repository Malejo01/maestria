import { describe, expect, it } from 'vitest'
import {
  calcularOnboarding,
  contarTemas,
  guardarMarcas,
  leerMarcas,
  PASOS,
  pasoDelRecorrido,
  primerosPasosAbiertosPorDefecto,
  RUTA_DEL_PASO,
  queMostrar,
  SIN_MARCAS,
  textosDelPaso,
  type DatosOnboarding,
} from './onboarding-docente'

const nada: DatosOnboarding = { materias: 0, temas: 0, alumnos: 0, tareasAprobadas: 0, tareasMandadas: 0, intentos: 0 }
const con = (parcial: Partial<DatosOnboarding>) => calcularOnboarding({ ...nada, ...parcial })

describe('calcularOnboarding · EQB23.2 (H2): «asignar» pide a quién', () => {
  it('con una tarea mandada y ningún alumno ni invitación, «asignar» sigue sin hacer', () => {
    const estado = con({ tareasMandadas: 1, alumnos: 0 })
    expect(estado.hechos).toMatchObject({ cuestionario: true, asignar: false })
  })
  it('con un alumno (o invitación) y la tarea mandada, hecho', () => {
    expect(con({ tareasMandadas: 1, alumnos: 1 }).hechos.asignar).toBe(true)
    expect(con({ tareasMandadas: 0, alumnos: 1 }).hechos.asignar).toBe(false)
  })
})

describe('pasoDelRecorrido · EQB23.2: el aviso de «asignar» por modalidad', () => {
  it('particular no habla de grupo', () => {
    const texto = pasoDelRecorrido('asignar', true, 'particular').sinObjetivo?.texto
    expect(texto).not.toMatch(/grupo/i)
    expect(texto).toContain('tu alumno')
  })
  it('curso dice curso, y sin modalidad queda como estaba', () => {
    expect(pasoDelRecorrido('asignar', true, 'curso').sinObjetivo?.texto).toContain('«Mandar a mi curso»')
    expect(pasoDelRecorrido('asignar').sinObjetivo?.texto).toContain('«Mandar a mi grupo»')
  })
})

describe('calcularOnboarding (AM7: cinco pasos)', () => {
  it('un docente recién llegado no tiene ningún paso y empieza por el temario', () => {
    const estado = con({})
    expect(estado.cantidadHechos).toBe(0)
    expect(estado.siguiente).toBe('temario')
    expect(estado.completo).toBe(false)
  })

  it('una materia sin temas todavía no tiene temario', () => {
    expect(con({ materias: 1 }).hechos.temario).toBe(false)
    expect(con({ materias: 1, temas: 4 }).hechos.temario).toBe(true)
  })

  it('temas sueltos sin materia no cuentan', () => {
    expect(con({ materias: 0, temas: 4 }).hechos.temario).toBe(false)
  })

  it('un alumno tilda el paso 2', () => {
    expect(con({ alumnos: 1 }).hechos.alumno).toBe(true)
  })

  it('un cuestionario sin aprobar no tilda el paso 3; aprobado, sí', () => {
    expect(con({ materias: 1, temas: 2, alumnos: 1 }).hechos.cuestionario).toBe(false)
    expect(con({ tareasAprobadas: 1 }).hechos.cuestionario).toBe(true)
  })

  it('mandar una tarea implica que ya estaba aprobada', () => {
    const estado = con({ tareasMandadas: 1, alumnos: 1 })
    expect(estado.hechos).toMatchObject({ cuestionario: true, asignar: true })
  })

  it('el paso 5 se tilda con al menos un intento de un alumno', () => {
    expect(con({ intentos: 0 }).hechos.ficha).toBe(false)
    expect(con({ intentos: 1 }).hechos.ficha).toBe(true)
  })

  it('cuenta los hechos y dice cuál sigue (el primero sin hacer)', () => {
    const estado = con({ materias: 1, temas: 3, alumnos: 2 })
    expect(estado.cantidadHechos).toBe(2)
    expect(estado.siguiente).toBe('cuestionario')
  })

  it('termina con los cinco', () => {
    const estado = con({ materias: 1, temas: 3, alumnos: 2, tareasAprobadas: 1, tareasMandadas: 1, intentos: 4 })
    expect(estado.cantidadHechos).toBe(5)
    expect(estado.siguiente).toBeNull()
    expect(estado.completo).toBe(true)
  })

  it('si borra su única materia, el paso se desmarca solo', () => {
    const antes = con({ materias: 1, temas: 3 })
    const despues = con({ materias: 0, temas: 0 })
    expect(antes.hechos.temario).toBe(true)
    expect(despues.hechos.temario).toBe(false)
  })
})

describe('pasoDelRecorrido (AM7c)', () => {
  it('cada paso lleva su pantalla, su data-recorrido y su globo', () => {
    for (const p of PASOS) {
      const r = pasoDelRecorrido(p)
      expect(r.objetivo).toBe(p)
      expect(r.ruta).toBe(RUTA_DEL_PASO[p])
      expect(r.sinObjetivo?.texto).toBeTruthy()
    }
  })

  it('si el botón falta, el globo manda al paso que falta antes', () => {
    expect(pasoDelRecorrido('asignar').sinObjetivo?.accion).toMatchObject({ texto: 'Ir al paso 3', paso: { objetivo: 'cuestionario' } })
    expect(pasoDelRecorrido('alumno').sinObjetivo?.accion).toMatchObject({ texto: 'Ir al paso 1', paso: { objetivo: 'temario' } })
    expect(pasoDelRecorrido('temario').sinObjetivo?.accion).toBeUndefined()
  })

  it('el paso al que se manda no vuelve a mandar a otro (sin cadena infinita)', () => {
    expect(pasoDelRecorrido('asignar').sinObjetivo?.accion?.paso.sinObjetivo).toBeUndefined()
  })

  it('el alumno se busca en la vista de alumnos, también para un docente de curso', () => {
    expect(RUTA_DEL_PASO.alumno).toContain('vista=alumnos')
  })
})

describe('contarTemas', () => {
  it('suma los temas de todas las unidades', () => {
    expect(contarTemas([{ topics: [1, 2] }, { topics: [3] }])).toBe(3)
  })
  it('no confía en la forma del JSON', () => {
    expect(contarTemas(null)).toBe(0)
    expect(contarTemas([null, { topics: 'x' }, {}])).toBe(0)
  })
})

describe('queMostrar: la lista, la felicitación (una vez) o nada', () => {
  const incompleto = con({ alumnos: 1 })
  const completo = con({ materias: 1, temas: 1, alumnos: 1, tareasAprobadas: 1, tareasMandadas: 1, intentos: 1 })

  it('incompleto: la lista, salvo que la haya cerrado', () => {
    expect(queMostrar(incompleto, SIN_MARCAS)).toBe('lista')
    expect(queMostrar(incompleto, { ...SIN_MARCAS, cerrado: true })).toBeNull()
  })

  it('felicita sólo a quien vio la lista incompleta, y una sola vez', () => {
    expect(queMostrar(completo, { ...SIN_MARCAS, vistaIncompleta: true })).toBe('felicitacion')
    expect(queMostrar(completo, { cerrado: false, vistaIncompleta: true, felicitado: true })).toBeNull()
  })

  it('quien ya había terminado antes de que existiera la lista no recibe nada', () => {
    expect(queMostrar(completo, SIN_MARCAS)).toBeNull()
  })

  it('cerrada la lista, igual se felicita al completar (el logro no depende de haberla cerrado)', () => {
    expect(queMostrar(completo, { cerrado: true, vistaIncompleta: true, felicitado: false })).toBe('felicitacion')
  })
})

describe('marcas en el navegador', () => {
  const memoria = () => {
    const datos = new Map<string, string>()
    return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) }
  }

  it('guarda y vuelve a leer, sumando sin pisar lo anterior', () => {
    const almacen = memoria()
    guardarMarcas(almacen, { vistaIncompleta: true })
    guardarMarcas(almacen, { cerrado: true })
    expect(leerMarcas(almacen)).toEqual({ cerrado: true, vistaIncompleta: true, felicitado: false })
  })

  it('sin almacenamiento o con datos rotos, como si fuera la primera vez', () => {
    expect(leerMarcas(null)).toEqual(SIN_MARCAS)
    expect(leerMarcas({ getItem: () => '{no es json', setItem: () => {} })).toEqual(SIN_MARCAS)
    expect(leerMarcas({ getItem: () => { throw new Error('bloqueado') }, setItem: () => {} })).toEqual(SIN_MARCAS)
  })

  it('si escribir falla, devuelve igual las marcas nuevas para esta carga', () => {
    const roto = { getItem: () => null, setItem: () => { throw new Error('lleno') } }
    expect(guardarMarcas(roto, { felicitado: true }).felicitado).toBe(true)
  })
})

describe('AT6b · «Mandáselo a tu alumno» con modalidad particular', () => {
  it('particular: no habla de grupo; curso: «un curso»; sin dato: «un grupo»', () => {
    expect(textosDelPaso('asignar', 'particular').titulo).toBe('Mandáselo a tu alumno')
    expect(textosDelPaso('asignar', 'particular').globo).not.toMatch(/grupo/i)
    expect(textosDelPaso('asignar', 'curso').titulo).toBe('Mandáselo a un curso')
    expect(textosDelPaso('asignar', 'curso').globo).toBe('Tocá este botón para mandarle la tarea a tu curso.')
    expect(pasoDelRecorrido('asignar', true, 'curso').texto).not.toMatch(/grupo/i)
    expect(textosDelPaso('asignar', null).titulo).toBe('Mandáselo a un grupo')
    expect(textosDelPaso('ficha', 'particular').titulo).toBe(textosDelPaso('ficha', null).titulo)
  })
  it('el globo del recorrido sigue la modalidad', () => {
    expect(pasoDelRecorrido('asignar', true, 'particular').texto).toBe(textosDelPaso('asignar', 'particular').globo)
    expect(pasoDelRecorrido('asignar').texto).toBe(textosDelPaso('asignar', null).globo)
  })
})

describe('BF5 · «Tus primeros pasos» arranca desplegada', () => {
  it('desplegada con pasos sin hacer y ninguna tarea mandada', () => {
    expect(primerosPasosAbiertosPorDefecto({ hechos: 0, total: 5, tareasMandadas: 0 })).toBe(true)
  })
  it('plegada si ya mandó una tarea o si están todos hechos', () => {
    expect(primerosPasosAbiertosPorDefecto({ hechos: 4, total: 5, tareasMandadas: 1 })).toBe(false)
    expect(primerosPasosAbiertosPorDefecto({ hechos: 5, total: 5, tareasMandadas: 0 })).toBe(false)
  })
  it('lo que ella eligió manda', () => {
    expect(primerosPasosAbiertosPorDefecto({ hechos: 0, total: 5, tareasMandadas: 0 }, false)).toBe(false)
    expect(primerosPasosAbiertosPorDefecto({ hechos: 5, total: 5, tareasMandadas: 3 }, true)).toBe(true)
  })
})

describe('EQB29.2 · el paso 2 en curso es crear el curso', () => {
  it('curso: título, detalle, botón y pantalla', () => {
    expect(textosDelPaso('alumno', 'curso')).toMatchObject({ titulo: 'Creá tu curso', detalle: 'Ponele nombre y pasales el link a tus alumnos.' })
    const r = pasoDelRecorrido('alumno', true, 'curso')
    expect(r).toMatchObject({ ruta: '/teacher?seccion=alumnos&vista=grupos', objetivo: 'crear-grupo' })
    expect(r.sinObjetivo?.texto).toContain('crear tu curso')
  })
  it.each(['particular', null] as const)('%s: como estaba', (m) => {
    expect(textosDelPaso('alumno', m).titulo).toBe('Agregá un alumno')
    expect(pasoDelRecorrido('alumno', true, m)).toMatchObject({ ruta: RUTA_DEL_PASO.alumno, objetivo: 'alumno' })
  })
  it('un curso creado, sin alumnos, tilda el paso 2', () => {
    expect(con({ cursoCreado: true }).hechos.alumno).toBe(true)
    expect(con({ cursoCreado: false }).hechos.alumno).toBe(false)
  })
})

describe('EQB31.1 · el paso que falta también habla de «curso»', () => {
  it('«Mandar a mi curso», y el globo de «Ir al paso 4» no dice «grupo»', () => {
    expect(pasoDelRecorrido('asignar', true, 'curso').sinObjetivo?.texto).toContain('«Mandar a mi curso»')
    expect(pasoDelRecorrido('ficha', true, 'curso').sinObjetivo?.accion?.paso.texto).toBe(textosDelPaso('asignar', 'curso').globo)
  })

  it.each([['particular' as const], [null]])('%s: igual que antes', (modalidad) => {
    expect(pasoDelRecorrido('ficha', true, modalidad).sinObjetivo?.accion?.paso.texto).toBe(textosDelPaso('asignar', null).globo)
  })
})

describe('EQD7.2 · mandada y sin nadie en el curso', () => {
  const datos = { materias: 1, temas: 3, alumnos: 0, cursoCreado: true, tareasAprobadas: 1, tareasMandadas: 1, intentos: 0 }
  it('el paso de mandar queda esperando que entre alguien, no «falta mandarla»', () => {
    expect(calcularOnboarding(datos).esperandoAlumnos).toBe(true)
    expect(calcularOnboarding({ ...datos, alumnos: 1 }).esperandoAlumnos).toBeUndefined()
    expect(calcularOnboarding({ ...datos, tareasMandadas: 0 }).esperandoAlumnos).toBeUndefined()
  })
})
