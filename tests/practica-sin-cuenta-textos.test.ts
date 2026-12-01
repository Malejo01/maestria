/**
 * AG8 · Los textos que el encargo fija al pie de la letra, y el voseo de todos.
 * Son los de lib/textos.ts (PRACTICA_SIN_CUENTA); acá se prueba que no se
 * perdieron ni se reescribieron.
 */
import { describe, expect, it } from 'vitest'
import { PRACTICA_SIN_CUENTA as T } from '@/lib/textos'

function cadenas(valor: unknown, salida: string[] = []): string[] {
  if (typeof valor === 'string') salida.push(valor)
  else if (typeof valor === 'function') {
    // Las funciones de texto se evalúan con números de ejemplo.
    try {
      const r = (valor as (...a: number[]) => unknown)(2, 5)
      if (typeof r === 'string') salida.push(r)
    } catch {
      /* no es una función de texto */
    }
  } else if (valor && typeof valor === 'object') Object.values(valor).forEach((v) => cadenas(v, salida))
  return salida
}

describe('AG8 · textos de la práctica sin cuenta', () => {
  it('el tope a la vista dice lo que pide el encargo', () => {
    expect(T.invitado.quedan(2)).toBe('Te quedan 2 prácticas hoy. Con cuenta no tenés tope.')
    expect(T.invitado.quedan(1)).toBe('Te queda 1 práctica hoy. Con cuenta no tenés tope.')
    expect(T.invitado.quedan(3)).toContain('3 prácticas')
  })

  it('la entrada del visitante y el cierre de la muestra son los del encargo', () => {
    expect(T.muestra.entrada).toBe('Probá cómo es')
    expect(T.muestra.cierre).toBe('Así se ve una tarea. Creá tu cuenta para armar las tuyas.')
  })

  it('la muestra dice que no guarda nada, sin hablar de IA (AG6: sin jerga)', () => {
    expect(T.muestra.sinGuardar).toMatch(/no se guarda nada/)
    expect(T.muestra.sinGuardar).not.toMatch(/\bIA\b|inteligencia artificial/i)
  })

  it('cuando se acaba el cupo, el texto invita a volver o a crear la cuenta (no ofrece subir el tope)', () => {
    expect(T.invitado.sinCupo).toMatch(/mañana/)
    expect(T.invitado.sinCupo).toMatch(/cuenta/)
  })

  it('el docente ve la opción como secundaria: dice 3 por día y que se puede desactivar', () => {
    expect(T.docente.detalle).toMatch(/3 veces por día/)
    expect(T.docente.detalle).toMatch(/desactivala/)
  })

  it('todos los textos están en voseo, sin «tú», sin imperativo en tuteo y sin jerga de IA', () => {
    const todos = cadenas(T)
    expect(todos.length).toBeGreaterThan(20)
    for (const texto of todos) {
      const t = texto.toLowerCase()
      expect(t, texto).not.toMatch(/(^|[^a-záéíóúñ])(tienes|puedes|tu cuenta es|elige|crea|vuelve|prueba|escribe|entra)([^a-záéíóúñ]|$)/)
      expect(t, texto).not.toMatch(/\b(prompt|llm|token|gemini|modelo de lenguaje)\b/)
    }
  })
})
