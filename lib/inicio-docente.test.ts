import { describe, expect, it } from 'vitest'
import { armarInicio, type EntradaDelInicio } from './inicio-docente'

const base: EntradaDelInicio = {
  examenes: [],
  tareasSinAprobar: 0,
  alumnosTotal: 0,
  sinPracticar: [],
  avisosSinLeer: 0,
  arranque: null,
}
const tipos = (e: Partial<EntradaDelInicio>) => armarInicio({ ...base, ...e }).urgentes.map((u) => u.tipo)

describe('armarInicio', () => {
  it('sin nada urgente: ninguna fila, pero los accesos están', () => {
    const r = armarInicio(base)
    expect(r.urgentes).toEqual([])
    expect(r.accesos).toBe(true)
  })

  it('el orden es examen, tareas sin aprobar, alumnos sin practicar y avisos', () => {
    expect(
      tipos({
        examenes: [{ clave: 'a', frase: 'A Juan le quedan 3 días para la mesa de Física', dias: 3 }],
        tareasSinAprobar: 2,
        alumnosTotal: 4,
        sinPracticar: ['Ana'],
        avisosSinLeer: 5,
      }),
    ).toEqual(['examen', 'sinAprobar', 'sinPracticar', 'avisos'])
  })

  it('muestra como mucho 2 exámenes, el más cercano primero', () => {
    const r = armarInicio({
      ...base,
      examenes: [
        { clave: 'c', frase: 'c', dias: 9 },
        { clave: 'a', frase: 'a', dias: 1 },
        { clave: 'b', frase: 'b', dias: 4 },
      ],
    })
    expect(r.urgentes.map((u) => u.clave)).toEqual(['examen-a', 'examen-b'])
  })

  it('cuenta las tareas sin aprobar en singular y plural', () => {
    expect(armarInicio({ ...base, tareasSinAprobar: 1 }).urgentes[0].texto).toBe('Tenés 1 tarea sin aprobar.')
    expect(armarInicio({ ...base, tareasSinAprobar: 3 }).urgentes[0].texto).toBe('Tenés 3 tareas sin aprobar.')
  })

  it('nombra hasta 2 alumnos que no practicaron y resume el resto', () => {
    const texto = (n: string[]) => armarInicio({ ...base, alumnosTotal: n.length + 1, sinPracticar: n }).urgentes[0].texto
    expect(texto(['Ana'])).toBe('Ana no practicó esta semana.')
    expect(texto(['Ana', 'Luis'])).toBe('Ana y Luis no practicaron esta semana.')
    expect(texto(['Ana', 'Luis', 'Eva', 'Teo'])).toBe('Ana, Luis y 2 más no practicaron esta semana.')
  })

  it('con el arranque a la vista se omite lo que el arranque ya pide y los accesos', () => {
    const r = armarInicio({
      ...base,
      arranque: 'lista',
      examenes: [{ clave: 'a', frase: 'x', dias: 2 }],
      tareasSinAprobar: 2,
      alumnosTotal: 3,
      sinPracticar: ['Ana'],
      avisosSinLeer: 1,
    })
    expect(r.urgentes.map((u) => u.tipo)).toEqual(['examen', 'avisos'])
    expect(r.accesos).toBe(false)
  })

  it('los avisos sin leer se dicen en singular y plural; con 0 no hay fila', () => {
    expect(armarInicio({ ...base, avisosSinLeer: 1 }).urgentes[0].texto).toBe('Tenés 1 aviso sin leer en la campanita.')
    expect(armarInicio({ ...base, avisosSinLeer: 7 }).urgentes[0].texto).toBe('Tenés 7 avisos sin leer en la campanita.')
    expect(tipos({ avisosSinLeer: 0 })).toEqual([])
  })

  it('cada fila lleva su link y su botón', () => {
    const r = armarInicio({ ...base, tareasSinAprobar: 1, avisosSinLeer: 2 })
    for (const u of r.urgentes) {
      expect(u.etiqueta.length).toBeGreaterThan(0)
      expect(u.href === null || /^[/#]/.test(u.href)).toBe(true)
      expect(u.boton.length).toBeGreaterThan(0)
    }
  })
})
