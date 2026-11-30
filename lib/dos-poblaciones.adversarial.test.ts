import { describe, expect, it } from 'vitest'
import { fraseDeEjercicios, fraseDeNota, separar, type IntentoParaSeparar } from '@/lib/dos-poblaciones'

/**
 * AK3 (QA) · Adversarial: ningún número del reporte mezcla tareas y práctica.
 * Datos inventados; el generador es determinista (sin Math.random).
 */
const intento = (p: Partial<IntentoParaSeparar>): IntentoParaSeparar => ({ deTarea: false, ejercicios: 10, correctas: 5, calificadas: 10, ...p })

function generar(n: number): IntentoParaSeparar[] {
  let s = 7
  const sig = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
  return Array.from({ length: n }, (_, i) => {
    const calificadas = Math.floor(sig() * 10)
    return {
      deTarea: sig() < 0.4,
      diagnostico: sig() < 0.15,
      ejercicios: calificadas + Math.floor(sig() * 3),
      correctas: Math.floor(sig() * (calificadas + 1)),
      calificadas,
      completadoEl: new Date(2026, 10, 1, 0, i).toISOString(),
    }
  })
}

describe('separar · invariantes', () => {
  it('es una partición: tareas + práctica + diagnósticos = todos los intentos', () => {
    for (const n of [0, 1, 2, 7, 50, 200]) {
      const r = separar(generar(n))
      expect(r.tareas.intentos + r.practica.intentos + r.diagnosticos.intentos).toBe(n)
    }
  })

  it('cambiar la práctica no mueve la nota de tareas, y al revés', () => {
    const tareas = Array.from({ length: 4 }, () => intento({ deTarea: true, correctas: 8, calificadas: 10 }))
    const basePractica = [intento({ correctas: 1, calificadas: 10 })]
    const otraPractica = [intento({ correctas: 10, calificadas: 10 }), intento({ correctas: 9, calificadas: 10 })]
    expect(separar([...tareas, ...basePractica]).tareas).toEqual(separar([...tareas, ...otraPractica]).tareas)
    expect(separar([...tareas, ...basePractica]).practica.porcentaje).toBe(10)
    expect(separar([...basePractica]).practica).toEqual(separar([...tareas, ...basePractica]).practica)
  })

  it('un diagnóstico, con cualquier resultado, no mueve ninguna de las dos', () => {
    const base = [intento({ deTarea: true, correctas: 6, calificadas: 10 }), intento({ correctas: 3, calificadas: 10 })]
    const con = [...base, intento({ deTarea: true, diagnostico: true, correctas: 10, calificadas: 10 }), intento({ diagnostico: true, correctas: 0, calificadas: 10 })]
    const a = separar(base)
    const b = separar(con)
    expect(b.tareas).toEqual(a.tareas)
    expect(b.practica).toEqual(a.practica)
    expect(b.diagnosticos.intentos).toBe(2)
  })

  it('la nota de tareas no es el promedio de los porcentajes ni incluye la práctica: 8 de 10 en tareas, 0 de 10 en práctica', () => {
    const r = separar([intento({ deTarea: true, correctas: 8 }), intento({ correctas: 0 })])
    expect(r.tareas.nota).toBe(8)
    expect(r.practica.porcentaje).toBe(0)
  })
})

describe('separar · bordes', () => {
  it('sin intentos: todo en cero, sin nota ni mejora', () => {
    const r = separar([])
    expect(r.tareas).toMatchObject({ intentos: 0, nota: null, porcentaje: null })
    expect(r.practica).toMatchObject({ intentos: 0, ejercicios: 0, mejora: null })
  })

  it('un solo diagnóstico: ni nota ni práctica', () => {
    const r = separar([intento({ deTarea: true, diagnostico: true })])
    expect(r.tareas.nota).toBeNull()
    expect(r.practica.ejercicios).toBe(0)
    expect(r.diagnosticos.intentos).toBe(1)
  })

  it('una tarea sin respuestas corregidas cuenta el intento pero no inventa nota', () => {
    const r = separar([intento({ deTarea: true, correctas: 0, calificadas: 0 })])
    expect(r.tareas.intentos).toBe(1)
    expect(r.tareas.nota).toBeNull()
  })

  it('práctica sin tareas: la nota de tareas es null aunque la práctica sea perfecta', () => {
    const r = separar([intento({ correctas: 10 }), intento({ correctas: 10 })])
    expect(r.tareas.nota).toBeNull()
    expect(r.practica.porcentaje).toBe(100)
  })

  it('la mejora de la práctica ignora las tareas aunque estén entre medio', () => {
    const f = (min: number) => new Date(2026, 10, 1, 0, min).toISOString()
    const r = separar([
      intento({ correctas: 2, completadoEl: f(1) }),
      intento({ deTarea: true, correctas: 10, completadoEl: f(2) }),
      intento({ deTarea: true, correctas: 0, completadoEl: f(3) }),
      intento({ correctas: 8, completadoEl: f(4) }),
    ])
    expect(r.practica.mejora).toBe(60)
  })
})

describe('frases', () => {
  it('nunca dicen "promedio" a secas ni juntan nota y ejercicios en una frase', () => {
    const frases = [fraseDeNota(8), fraseDeNota(null), fraseDeEjercicios(14, 12), fraseDeEjercicios(1, 1), fraseDeEjercicios(0, null)]
    for (const f of frases) expect(f).not.toMatch(/promedio/i)
    expect(fraseDeNota(8)).not.toMatch(/ejercicio/i)
    expect(fraseDeEjercicios(14, 12)).not.toMatch(/sobre 10|nota/i)
  })

  it('singular y plural, y mejora no positiva se calla', () => {
    expect(fraseDeEjercicios(1, null)).toContain('1 ejercicio')
    expect(fraseDeEjercicios(1, null)).not.toContain('ejercicios')
    expect(fraseDeEjercicios(14, 1)).toContain('1 punto')
    expect(fraseDeEjercicios(14, 0)).not.toContain('mejora')
    expect(fraseDeEjercicios(14, -5)).not.toContain('mejora')
  })
})
