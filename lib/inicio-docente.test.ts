import { describe, expect, it } from 'vitest'
import { armarInicio, arranqueSabidoPorLaSemana, type EntradaDelInicio } from './inicio-docente'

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
  it('sin nada urgente: ninguna fila', () => {
    const r = armarInicio(base)
    expect(r.urgentes).toEqual([])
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

  it('AT6b · con 8 o más no lista nombres: dice cuántos', () => {
    const texto = (n: number) => armarInicio({ ...base, alumnosTotal: n + 1, sinPracticar: Array.from({ length: n }, (_, i) => `Alumno${i}`) }).urgentes[0].texto
    expect(texto(7)).toBe('Alumno0, Alumno1 y 5 más no practicaron esta semana.')
    expect(texto(8)).toBe('8 alumnos no practicaron por su cuenta esta semana.')
    expect(texto(90)).toBe('90 alumnos no practicaron por su cuenta esta semana.')
  })

  it('con el arranque a la vista se omite lo que el arranque ya pide ', () => {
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

  it('AU6c · quien no practicó pero sí entregó no figura como «no practicó»', () => {
    const textos = (n: string[], e: string[]) => armarInicio({ ...base, alumnosTotal: n.length + 1, sinPracticar: n, sinPracticarQueEntregaron: e, entregaron: e }).urgentes.map((u) => u.texto)
    expect(textos(['Sofía'], ['Sofía'])).toEqual(['Sofía entregó la tarea esta semana.'])
    // BF5 · Si sólo algunos entregaron, «no practicó» nombra sólo a quien no hizo nada.
    expect(textos(['Ana', 'Luis'], ['Ana'])).toEqual(['Ana entregó la tarea esta semana.', 'Luis no practicó esta semana.'])
    expect(textos(['Ana'], [])).toEqual(['Ana no practicó esta semana.'])
  })
  it('BF5 · «Para hoy» nombra quién entregó y no lo marca como «no practicó»', () => {
    const i = armarInicio({ ...base, alumnosTotal: 3, sinPracticar: ['Ana', 'Luis'], sinPracticarQueEntregaron: ['Ana'], entregaron: ['Ana'] })
    expect(i.urgentes.map((u) => u.texto)).toEqual(['Ana entregó la tarea esta semana.', 'Luis no practicó esta semana.'])
    // Si todos los que no practicaron entregaron, queda sólo la línea de quien entregó.
    const j = armarInicio({ ...base, alumnosTotal: 2, sinPracticar: ['Ana'], sinPracticarQueEntregaron: ['Ana'], entregaron: ['Ana'] })
    expect(j.urgentes.map((u) => u.texto)).toEqual(['Ana entregó la tarea esta semana.'])
  })
})

describe('EQB4.1 · cada cifra dice de qué tarea es y sobre cuántos', () => {
  const con = (entregasPorTarea: EntradaDelInicio['entregasPorTarea']) =>
    armarInicio({ ...base, alumnosTotal: 24, entregaron: ['Ana'], entregasPorTarea }).urgentes.find((u) => u.tipo === 'entregaron')

  it('una sola frase para las entregas, por tarea', () => {
    const u = con([
      { id: 1, titulo: 'Tarea 1', entregaron: 23, de: 24 },
      { id: 2, titulo: 'Tarea 2', entregaron: 10, de: 24 },
    ])
    expect(u?.texto).toBe('23 de 24 entregaron «Tarea 1» · 10 de 24, «Tarea 2»')
    expect(u?.boton).toBe('Ver quién entregó')
  })

  it('con más de tres tareas nombra tres y cuenta el resto', () => {
    const u = con([1, 2, 3, 4, 5].map((id) => ({ id, titulo: `T${id}`, entregaron: 1, de: 2 })))
    expect(u?.texto).toBe('1 de 2 entregó «T1» · 1 de 2, «T2» · 1 de 2, «T3» · y 2 tareas más')
  })

  it('sin el dato por tarea (servidor viejo) queda la frase por nombres de antes', () => {
    expect(con(undefined)?.texto).toBe('Ana entregó la tarea esta semana.')
    expect(con([])?.texto).toBe('Ana entregó la tarea esta semana.')
  })

  it('cada botón dice a dónde va', () => {
    const r = armarInicio({ ...base, alumnosTotal: 4, sinPracticar: ['Ana'], tareasSinAprobar: 1, cortasParaRevisar: 2 })
    const botones = Object.fromEntries(r.urgentes.map((u) => [u.tipo, u.boton]))
    expect(botones).toMatchObject({ sinPracticar: 'Ver quién no practicó', sinAprobar: 'Revisar tareas', revisarCortas: 'Revisar cortas' })
  })
})

describe('LS5 · alumnos rindiendo ahora', () => {
  const rindiendoAhora = { alumnos: 1, href: '/teacher/grupos/4?pesta%C3%B1a=tareas&tarea=9' }

  it('va primero, con «Ver en vivo» y el enlace a la vista en vivo', () => {
    const r = armarInicio({ ...base, rindiendoAhora, tareasSinAprobar: 1, avisosSinLeer: 1 })
    expect(r.urgentes[0]).toMatchObject({ tipo: 'rindiendo', texto: '1 alumno rindiendo ahora.', boton: 'Ver en vivo', href: rindiendoAhora.href })
    expect(r.urgentes.map((u) => u.tipo)).toEqual(['rindiendo', 'sinAprobar', 'avisos'])
  })

  it('en plural, y aparece también con el arranque a la vista', () => {
    const r = armarInicio({ ...base, rindiendoAhora: { ...rindiendoAhora, alumnos: 3 }, arranque: 'lista' })
    expect(r.urgentes.map((u) => u.texto)).toEqual(['3 alumnos rindiendo ahora.'])
  })

  it('sin nadie rindiendo no agrega nada', () => {
    expect(tipos({ rindiendoAhora: null })).toEqual([])
    expect(tipos({ rindiendoAhora: { alumnos: 0, href: '/x' } })).toEqual([])
  })
})

describe('BM2a · armarInicio: respuestas largas para corregir', () => {
  it('con respuestas esperando, la fila va arriba de todo, con el botón «Corregir» a /teacher/correcciones', () => {
    const r = armarInicio({ ...base, paraCorregir: 3, rindiendoAhora: { alumnos: 2, href: '/x' }, tareasSinAprobar: 1, avisosSinLeer: 1 })
    expect(r.urgentes[0]).toMatchObject({ tipo: 'corregir', texto: '3 respuestas largas para corregir.', boton: 'Corregir', href: '/teacher/correcciones' })
    expect(r.urgentes.map((u) => u.tipo)).toEqual(['corregir', 'rindiendo', 'sinAprobar', 'avisos'])
  })
  it('una sola, en singular', () => {
    expect(armarInicio({ ...base, paraCorregir: 1 }).urgentes[0].texto).toBe('1 respuesta larga para corregir.')
  })
  it('con 0 o sin dato, no hay fila', () => {
    expect(tipos({ paraCorregir: 0 })).toEqual([])
    expect(tipos({})).toEqual([])
  })
  it('también con el arranque guiado a la vista (bloquea la nota de un alumno)', () => {
    expect(tipos({ paraCorregir: 2, arranque: 'lista' })).toEqual(['corregir'])
  })
})

describe('BO3 · armarInicio: respuestas cortas para revisar', () => {
  it('con cortas esperando, la fila lleva a la sección de cortas, justo después de las largas', () => {
    const r = armarInicio({ ...base, paraCorregir: 1, cortasParaRevisar: 4, rindiendoAhora: { alumnos: 2, href: '/x' } })
    expect(r.urgentes.map((u) => u.tipo)).toEqual(['corregir', 'revisarCortas', 'rindiendo'])
    expect(r.urgentes[1]).toMatchObject({ texto: '4 respuestas cortas para revisar.', boton: 'Revisar cortas', href: '/teacher/correcciones#cortas' })
    expect(r.urgentes[1].etiqueta).toBe('Revisar cortas: 4 respuestas que corrigió la IA')
  })
  it('una sola, en singular; con 0 o sin dato, no hay fila', () => {
    expect(armarInicio({ ...base, cortasParaRevisar: 1 }).urgentes[0].texto).toBe('1 respuesta corta para revisar.')
    expect(tipos({ cortasParaRevisar: 0 })).toEqual([])
    expect(tipos({})).toEqual([])
  })
  it('también con el arranque guiado a la vista (cambia la nota de un alumno)', () => {
    expect(tipos({ cortasParaRevisar: 2, arranque: 'lista' })).toEqual(['revisarCortas'])
  })
})

describe('CE5 · «Ver quién entregó» lleva al grupo, en Tareas', () => {
  const entradas = { ...base, alumnosTotal: 3, sinPracticar: ['Ana'], sinPracticarQueEntregaron: ['Ana'], entregaron: ['Ana', 'Bruno'] }
  it('con la tarea conocida, abre el grupo en la pestaña de tareas con esa tarea', () => {
    const u = armarInicio({ ...entradas, ultimaEntrega: { grupoId: 7, tareaId: 99 } }).urgentes.find((x) => x.tipo === 'entregaron')
    expect(u?.href).toBe('/teacher/grupos/7?tarea=99&pesta%C3%B1a=tareas')
  })
  it('sin el dato, queda como antes (el detalle de «Esta semana»)', () => {
    const u = armarInicio(entradas).urgentes.find((x) => x.tipo === 'entregaron')
    expect(u?.href).toBe('#esta-semana-titulo')
  })
})

describe('arranqueSabidoPorLaSemana (EQB8.5)', () => {
  it('con dos o más alumnos que entregaron el arranque no puede estar en «lista»: se sabe sin esperarlo', () => {
    expect(arranqueSabidoPorLaSemana(2)).toBe(null)
    expect(arranqueSabidoPorLaSemana(23)).toBe(null)
  })
  it('con menos de dos no se sabe: hay que esperar al arranque', () => {
    expect(arranqueSabidoPorLaSemana(0)).toBeUndefined()
    expect(arranqueSabidoPorLaSemana(1)).toBeUndefined()
  })
})
