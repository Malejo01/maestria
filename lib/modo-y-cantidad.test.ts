import { describe, expect, it } from 'vitest'
import {
  CLAVE_ULTIMO_MODO,
  atajosEnRango,
  cantidadValida,
  guardarUltimoModo,
  leerUltimoModo,
  modoVecino,
  motivoDeshabilitado,
  textoDelBoton,
} from './modo-y-cantidad'

describe('AM4 · texto del botón', () => {
  it('dice lo que va a pasar', () => {
    expect(textoDelBoton('teorico', 10)).toBe('Generar 10 preguntas teóricas')
    expect(textoDelBoton('practico', 5)).toBe('Generar 5 preguntas prácticas')
    expect(textoDelBoton('mixto', 15)).toBe('Generar 15 preguntas mixtas')
  })
  it('singular para 1', () => {
    expect(textoDelBoton('teorico', 1)).toBe('Generar 1 pregunta teórica')
  })
  it('sin cantidad no inventa un número', () => {
    expect(textoDelBoton('mixto', null)).toBe('Generar preguntas mixtas')
  })
})

describe('AM4 · motivo y cantidad', () => {
  it('sin modo, el motivo es elegir el tipo', () => {
    expect(motivoDeshabilitado(null, true, 5, 50)).toBe('Elegí qué tipo de preguntas querés')
  })
  it('con modo y cantidad válida no hay motivo', () => {
    expect(motivoDeshabilitado('teorico', true, 5, 50)).toBeNull()
  })
  it('con cantidad fuera de rango, lo dice', () => {
    expect(motivoDeshabilitado('teorico', false, 5, 50)).toBe('Ingresá una cantidad entre 5 y 50')
  })
  it('cantidadValida respeta el rango y los enteros', () => {
    expect(cantidadValida('10', 5, 50)).toBe(10)
    expect(cantidadValida('4', 5, 50)).toBeNull()
    expect(cantidadValida('51', 5, 50)).toBeNull()
    expect(cantidadValida('7.5', 5, 50)).toBeNull()
    expect(cantidadValida('', 5, 50)).toBeNull()
  })
  it('los atajos se achican con el rango', () => {
    expect(atajosEnRango(5, 50)).toEqual([5, 10, 15])
    expect(atajosEnRango(5, 10)).toEqual([5, 10])
  })
})

describe('AM4 · flechas del teclado', () => {
  it('recorre circular', () => {
    expect(modoVecino('teorico', 1)).toBe('practico')
    expect(modoVecino('mixto', 1)).toBe('teorico')
    expect(modoVecino('teorico', -1)).toBe('mixto')
  })
  it('sin nada marcado, entra por un extremo', () => {
    expect(modoVecino(null, 1)).toBe('teorico')
    expect(modoVecino(null, -1)).toBe('mixto')
  })
})

describe('AM4 · último modo del alumno', () => {
  const almacen = () => {
    const datos = new Map<string, string>()
    return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) }
  }
  it('lo guarda y lo lee', () => {
    const a = almacen()
    guardarUltimoModo('practico', a)
    expect(leerUltimoModo(a)).toBe('practico')
  })
  it('un valor desconocido no marca nada', () => {
    const a = almacen()
    a.setItem(CLAVE_ULTIMO_MODO, 'otro')
    expect(leerUltimoModo(a)).toBeNull()
  })
  it('si el almacenamiento falla, no marca nada ni rompe', () => {
    const roto = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('bloqueado')
      },
    }
    expect(leerUltimoModo(roto)).toBeNull()
    expect(() => guardarUltimoModo('mixto', roto)).not.toThrow()
  })
})
