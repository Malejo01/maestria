import { describe, expect, it } from 'vitest'
import { guardarFoto, leerFoto, mensajeDeProgreso, verFoto, type FotoDeNiveles } from './autodidacta-progreso'

const almacen = () => {
  const d = new Map<string, string>()
  return { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v), removeItem: (k: string) => void d.delete(k) }
}

const antes: FotoDeNiveles = { Fracciones: 'flojo', Ecuaciones: 'regular', Geometría: 'bien' }

describe('BK4 · mensajeDeProgreso', () => {
  it('subió: dice cuál subió y a qué nivel', () => {
    const m = mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { ...antes, Fracciones: 'regular' }, diasAlExamen: null })
    expect(m.situacion).toBe('subio')
    expect(m.subieron).toEqual([{ tema: 'Fracciones', a: 'regular' }])
    expect(m.bajaron).toEqual([])
  })

  it('un tema que pasó de Sin datos a Bien cuenta como que subió', () => {
    const m = mensajeDeProgreso({ resultadosAntes: 2, antes: { ...antes, Nuevo: 'sin_datos' }, despues: { ...antes, Nuevo: 'bien' }, diasAlExamen: null })
    expect(m.situacion).toBe('subio')
    expect(m.subieron).toEqual([{ tema: 'Nuevo', a: 'bien' }])
  })

  it('bajó: no dice que subió', () => {
    const m = mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { ...antes, Geometría: 'regular' }, diasAlExamen: null })
    expect(m.situacion).toBe('bajo')
    expect(m.subieron).toEqual([])
    expect(m.bajaron).toEqual(['Geometría'])
  })

  it('subió uno y bajó otro: lo dice todo', () => {
    const m = mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { ...antes, Fracciones: 'regular', Geometría: 'regular' }, diasAlExamen: null })
    expect(m.situacion).toBe('mixto')
    expect(m.subieron).toHaveLength(1)
    expect(m.bajaron).toEqual(['Geometría'])
  })

  it('igual: nada subió y no se inventa', () => {
    const m = mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { ...antes }, diasAlExamen: null })
    expect(m.situacion).toBe('igual')
    expect(m.subieron).toEqual([])
    expect(m.bajaron).toEqual([])
  })

  it('un tema que pasó de Sin datos a Flojo no es una baja: recién se midió', () => {
    const m = mensajeDeProgreso({ resultadosAntes: 2, antes: { ...antes, Nuevo: 'sin_datos' }, despues: { ...antes, Nuevo: 'flojo' }, diasAlExamen: null })
    expect(m.situacion).toBe('igual')
    expect(m.bajaron).toEqual([])
    expect(m.flojos).toContain('Nuevo')
  })

  it('primera vez (sin foto): no compara', () => {
    const m = mensajeDeProgreso({ resultadosAntes: 2, antes: null, despues: antes, diasAlExamen: null })
    expect(m.situacion).toBe('primera')
    expect(m.subieron).toEqual([])
    expect(m.bajaron).toEqual([])
  })

  it('primera práctica (la materia no tenía resultados): no compara', () => {
    const m = mensajeDeProgreso({ resultadosAntes: 0, antes: { Fracciones: 'sin_datos', Ecuaciones: 'sin_datos' }, despues: { Fracciones: 'bien', Ecuaciones: 'flojo' }, diasAlExamen: null })
    expect(m.situacion).toBe('primera')
    expect(m.subieron).toEqual([])
  })

  it('con resultados anteriores, «Sin datos» antes NO es primera práctica: pasar a Bien es haber subido', () => {
    // Pocos datos por tema (menos de 2 respuestas) no es lo mismo que «no practicó nunca».
    const m = mensajeDeProgreso({ resultadosAntes: 1, antes: { Fracciones: 'sin_datos', Ecuaciones: 'sin_datos' }, despues: { Fracciones: 'bien', Ecuaciones: 'flojo' }, diasAlExamen: null })
    expect(m.situacion).toBe('subio')
    expect(m.subieron).toEqual([{ tema: 'Fracciones', a: 'bien' }])
  })

  describe('qué conviene hacer ahora', () => {
    it('con un tema flojo: practicarlo (el primero)', () => {
      const m = mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { ...antes, Ecuaciones: 'flojo' }, diasAlExamen: 30 })
      expect(m.flojos).toEqual(['Fracciones', 'Ecuaciones'])
      expect(m.paso).toEqual({ tipo: 'practicar', tema: 'Fracciones' })
    })

    it('sin flojos: volver al plan', () => {
      const m = mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { Fracciones: 'regular', Ecuaciones: 'regular', Geometría: 'bien' }, diasAlExamen: 30 })
      expect(m.flojos).toEqual([])
      expect(m.paso).toEqual({ tipo: 'plan' })
    })

    it('sin fecha de examen y sin flojos: volver al plan', () => {
      expect(mensajeDeProgreso({ antes, resultadosAntes: 2, despues: { Geometría: 'bien' }, diasAlExamen: null }).paso).toEqual({ tipo: 'plan' })
    })

    it('con el examen a 7 días o menos: el simulacro, aunque haya flojos', () => {
      expect(mensajeDeProgreso({ antes, resultadosAntes: 2, despues: antes, diasAlExamen: 7 }).paso).toEqual({ tipo: 'simulacro' })
      expect(mensajeDeProgreso({ antes, resultadosAntes: 2, despues: antes, diasAlExamen: 0 }).paso).toEqual({ tipo: 'simulacro' })
      expect(mensajeDeProgreso({ antes, resultadosAntes: 2, despues: antes, diasAlExamen: 8 }).paso).toEqual({ tipo: 'practicar', tema: 'Fracciones' })
    })

    it('con el examen ya pasado no se ofrece el simulacro', () => {
      expect(mensajeDeProgreso({ antes, resultadosAntes: 2, despues: antes, diasAlExamen: -2 }).paso).toEqual({ tipo: 'practicar', tema: 'Fracciones' })
    })

    it('también en la primera práctica hay un paso', () => {
      expect(mensajeDeProgreso({ resultadosAntes: 2, antes: null, despues: antes, diasAlExamen: null }).paso).toEqual({ tipo: 'practicar', tema: 'Fracciones' })
    })
  })
})

describe('BK4 · verFoto', () => {
  it('lee la foto sin borrarla (leerFoto después todavía la encuentra)', () => {
    const a = almacen()
    guardarFoto(a, 5, { niveles: antes, resultados: 2 })
    expect(verFoto(a, 5)).toEqual({ niveles: antes, resultados: 2 })
    expect(verFoto(a, 5)).not.toBeNull()
    expect(leerFoto(a, 5)).not.toBeNull()
    expect(verFoto(a, 5)).toBeNull()
  })
  it('sin almacén o con basura, null', () => {
    expect(verFoto(null, 1)).toBeNull()
    const a = almacen()
    a.setItem('maestria-autodidacta-foto-1', 'no es json')
    expect(verFoto(a, 1)).toBeNull()
  })
})
