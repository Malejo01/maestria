import { urlDeArmarConClaves } from '@/lib/banco-a-tarea'
import { urlDeVerQuien } from '@/lib/revision-del-alumno'
import { rutaDePestana } from '@/lib/grupo-del-docente'
import { describe, expect, it } from 'vitest'
import { tareaConMasFaltantes, armarInicio, arranqueSabidoPorLaSemana, type EntradaDelInicio } from './inicio-docente'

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

  it('con varias tareas nombra la que más falta y cuenta el resto', () => {
    const u = con([
      { id: 1, titulo: 'Tarea 1', entregaron: 23, de: 24 },
      { id: 2, titulo: 'Tarea 2', entregaron: 10, de: 24 },
    ])
    expect(u?.texto).toBe('10 de 24 entregaron «Tarea 2» y 1 tarea más')
    expect(u?.boton).toBe('Ver quién entregó')
  })

  it('con empate de faltantes, la más nueva; con prefijo común recortado', () => {
    const u = con([
      { id: 1, titulo: 'EQB Tarea de Lengua 1 · Gramática', entregaron: 1, de: 1 },
      { id: 2, titulo: 'EQB Tarea de Lengua 2 · El cuento', entregaron: 1, de: 1 },
    ])
    expect(u?.texto).toBe('1 de 1 entregó «Lengua 2 · El cuento» y 1 tarea más')
  })

  it('EQB9.5b · con empate, gana la abierta aunque sea la más vieja; y al revés', () => {
    const t = (id: number, cerrada: boolean) => ({ id, titulo: `Lengua ${id}`, entregaron: 1, de: 1, cerrada })
    expect(con([t(1, true), t(2, false)])?.texto).toContain('«Lengua 2»')
    expect(con([t(1, false), t(2, true)])?.texto).toContain('«Lengua 1»')
    expect(con([t(1, true), t(2, true)])?.texto).toContain('«Lengua 2»')
  })

  it('EQB9.5b · una abierta con menos faltantes gana a una cerrada con más', () => {
    const u = con([{ id: 1, titulo: 'A', entregaron: 0, de: 9, cerrada: true }, { id: 2, titulo: 'B', entregaron: 4, de: 5, cerrada: false }])
    expect(u?.texto).toContain('«B»')
  })

  it('una sola tarea: su título entero, sin recortar ni «y más»', () => {
    expect(con([{ id: 1, titulo: 'EQB Tarea de Lengua 1', entregaron: 2, de: 5 }])?.texto).toBe('2 de 5 entregaron «EQB Tarea de Lengua 1»')
  })

  it('con más de dos tareas cuenta el resto', () => {
    const u = con([1, 2, 3, 4, 5].map((id) => ({ id, titulo: `T${id}`, entregaron: 1, de: 2 })))
    expect(u?.texto).toBe('1 de 2 entregó «T5» y 4 tareas más')
  })

  it('el link abre el grupo y la tarea que nombra la frase', () => {
    const r = armarInicio({ ...base, alumnosTotal: 24, entregaron: ['Ana'], ultimaEntrega: { grupoId: 9, tareaId: null }, entregasPorTarea: [
      { id: 1, titulo: 'A', entregaron: 1, de: 1, grupoId: 9 },
      { id: 2, titulo: 'B', entregaron: 1, de: 3, grupoId: 9 },
    ] }).urgentes.find((u) => u.tipo === 'entregaron')
    expect(r?.href).toBe('/teacher/grupos/9?tarea=2&pesta%C3%B1a=tareas')
    expect(r?.texto).toContain('«B»')
  })

  it('EQB9.5c · dos tareas de grupos distintos: el grupo es el de la elegida, no el de la última entrega', () => {
    const r = armarInicio({ ...base, alumnosTotal: 24, entregaron: ['Ana'], ultimaEntrega: { grupoId: 9, tareaId: null }, entregasPorTarea: [
      { id: 1, titulo: 'A', entregaron: 1, de: 5, grupoId: 3 },
      { id: 2, titulo: 'B', entregaron: 1, de: 2, grupoId: 9 },
    ] }).urgentes.find((u) => u.tipo === 'entregaron')
    expect(r?.href).toBe('/teacher/grupos/3?tarea=1&pesta%C3%B1a=tareas')
  })

  it('EQB9.5c · con `tareaId` no nulo y otra tarea con más faltantes, el link abre la que nombra la frase', () => {
    const r = armarInicio({ ...base, alumnosTotal: 24, entregaron: ['Ana'], ultimaEntrega: { grupoId: 9, tareaId: 4 }, entregasPorTarea: [
      { id: 4, titulo: 'A', entregaron: 2, de: 2, grupoId: 9 },
      { id: 5, titulo: 'B', entregaron: 1, de: 4, grupoId: 9 },
    ] }).urgentes.find((u) => u.tipo === 'entregaron')
    expect(r?.href).toBe('/teacher/grupos/9?tarea=5&pesta%C3%B1a=tareas')
  })

  it('EQB9.5c · el prefijo se recorta solo entre las tareas del grupo de la elegida', () => {
    const u = con([
      { id: 1, titulo: 'EQB Tarea de Lengua 1 · X', entregaron: 1, de: 3, grupoId: 1 },
      { id: 2, titulo: 'EQB Tarea de Lengua 2 · Y', entregaron: 1, de: 1, grupoId: 1 },
      { id: 3, titulo: 'EQB Tarea de Lengua 3', entregaron: 1, de: 1, grupoId: 2 },
    ])
    expect(u?.texto).toBe('1 de 3 entregó «Lengua 1 · X» y 2 tareas más')
  })

  it('con una sola tarea (tareaId) o sin grupo único, el destino de antes', () => {
    const una = armarInicio({ ...base, alumnosTotal: 24, entregaron: ['Ana'], ultimaEntrega: { grupoId: 9, tareaId: 4 } }).urgentes.find((u) => u.tipo === 'entregaron')
    expect(una?.href).toContain('tarea=4')
    const varios = armarInicio({ ...base, alumnosTotal: 24, entregaron: ['Ana'], ultimaEntrega: null }).urgentes.find((u) => u.tipo === 'entregaron')
    expect(varios?.href).toBe('#esta-semana-titulo')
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
    expect(r.urgentes[1].etiqueta).toBe('Revisar cortas: 4 respuestas para revisar')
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

describe('EQB9.5 · recortarPrefijoComun', () => {
  it('quita el prefijo común por palabras y deja la última', async () => {
    const { recortarPrefijoComun } = await import('./inicio-docente')
    expect(recortarPrefijoComun(['EQB Tarea de Lengua 1 · Gramática', 'EQB Tarea de Lengua 2 · El cuento'])).toEqual(['Lengua 1 · Gramática', 'Lengua 2 · El cuento'])
    expect(recortarPrefijoComun(['Tarea 1', 'Tarea 2'])).toEqual(['Tarea 1', 'Tarea 2'])
    expect(recortarPrefijoComun(['Sola'])).toEqual(['Sola'])
  })
  it('EQB9.5c · ante la duda, los títulos enteros', async () => {
    const { recortarPrefijoComun } = await import('./inicio-docente')
    for (const t of [
      ['Mate · A', 'Mate · B'],
      ['Unidad 3 · Fracciones', 'Unidad 3 · Decimales'],
      ['Tarea de 1', 'Tarea de 2'],
      ['Tarea de Lengua', 'Tarea de Lengua'],
      ['Tarea de Lengua', 'Tarea de Lengua 2 · X'],
    ]) expect(recortarPrefijoComun(t)).toEqual(t)
  })
})

describe('armarInicio · EQC8.2 · la tarea que venció sin todas las entregas', () => {
  // 2026-12-09 es miércoles en Argentina.
  const ahora = new Date('2026-12-09T15:00:00Z')
  const base = { examenes: [], tareasSinAprobar: 0, alumnosTotal: 3, sinPracticar: [], avisosSinLeer: 0, arranque: null, ahora }
  const vencida = (extra: Record<string, unknown> = {}) => ({ id: 7, grupoId: 4, titulo: 'Fracciones', venceEl: '2026-12-07T23:00:00.000Z', faltan: 2, ...extra })
  const fila = (vencidas: ReturnType<typeof vencida>[]) => armarInicio({ ...base, vencidas }).urgentes.find((u) => u.tipo === 'vencida')

  it('dice cuántos, cuál y qué día, y «Ver quién» abre quién falta', () => {
    expect(fila([vencida()])).toMatchObject({ texto: '2 no entregaron «Fracciones», que venció el lunes.', boton: 'Ver quién', href: rutaDePestana(4, 'tareas', new URLSearchParams({ faltan: '7' })) })
  })

  it.each([
    ['2026-12-09T03:30:00.000Z', 'hoy'],
    ['2026-12-09T02:30:00.000Z', 'ayer'],
    ['2026-12-02T23:00:00.000Z', 'el miércoles pasado'],
  ])('el día es el de Argentina (%s: %s); con uno, en singular', (venceEl, dia) => {
    expect(fila([vencida({ venceEl, faltan: 1 })])?.texto).toBe(`1 no entregó «Fracciones», que venció ${dia}.`)
  })

  it('con varias, nombra la que más falta y cuenta el resto', () => {
    const u = fila([vencida(), vencida({ id: 8, titulo: 'Potencias', faltan: 5 })])
    expect(u?.texto).toBe('5 no entregaron «Potencias», que venció el lunes. Hay 1 tarea vencida más con entregas pendientes.')
  })

  it('sin vencidas no hay fila', () => {
    expect(fila([])).toBeUndefined()
  })

  it('si «entregaron» hablaría solo de esa misma tarea, no se repite; si hay otra, quedan las dos', () => {
    const entregas = [{ id: 7, grupoId: 4, titulo: 'Fracciones', entregaron: 1, de: 3, cerrada: true }]
    const tipos = (entregasPorTarea: typeof entregas) => armarInicio({ ...base, entregaron: ['Ana'], entregasPorTarea, vencidas: [vencida()] }).urgentes.map((u) => u.tipo)
    expect(tipos(entregas)).toEqual(['vencida'])
    expect(tipos([...entregas, { id: 9, grupoId: 4, titulo: 'Otra', entregaron: 2, de: 3, cerrada: false }])).toEqual(['vencida', 'entregaron'])
  })
})

describe('armarInicio · EQC8.2 · «entregaron» no nombra la tarea de la fila vencida', () => {
  const base = { examenes: [], tareasSinAprobar: 0, alumnosTotal: 3, sinPracticar: [], avisosSinLeer: 0, arranque: null, entregaron: ['Ana'], ahora: new Date('2026-12-09T15:00:00Z') }
  const vencidas = [{ id: 7, grupoId: 4, titulo: 'Fracciones', venceEl: '2026-12-07T23:00:00.000Z', faltan: 2 }]

  it('con otra además, nombra esa', () => {
    const entregasPorTarea = [
      { id: 7, grupoId: 4, titulo: 'Fracciones', entregaron: 1, de: 9, cerrada: true },
      { id: 9, grupoId: 4, titulo: 'Potencias', entregaron: 2, de: 3, cerrada: true },
    ]
    const fila = armarInicio({ ...base, vencidas, entregasPorTarea }).urgentes.find((u) => u.tipo === 'entregaron')
    expect(fila?.texto).toContain('«Potencias»')
    expect(fila?.texto).not.toContain('Fracciones')
    expect(fila?.href).toBe(urlDeVerQuien(4, 9))
  })
})

describe('C494 · lo que ya dice «El resumen del lunes» no se repite', () => {
  const porTarea = [
    { id: 7, titulo: 'Fracciones', entregaron: 1, de: 3 },
    { id: 8, titulo: 'Decimales', entregaron: 2, de: 3 },
  ]
  const conEntregas = { alumnosTotal: 3, entregaron: ['Ana'] }

  it('si el resumen ya cuenta la única tarea, no hay fila de entregas', () => {
    expect(tipos({ ...conEntregas, entregasPorTarea: [porTarea[0]], tareasDelResumen: [7] })).toEqual([])
  })

  it('con otra tarea que el resumen no cuenta, se habla sólo de esa', () => {
    const [fila] = armarInicio({ ...base, ...conEntregas, entregasPorTarea: porTarea, tareasDelResumen: [7] }).urgentes
    expect(fila.texto).toBe('2 de 3 entregaron «Decimales»')
  })

  it('sin el detalle por tarea, con curso en el resumen no se repite la frase por nombres', () => {
    expect(tipos({ ...conEntregas, tareasDelResumen: [7] })).toEqual([])
  })

  it('sin resumen (cualquier otro día, o sin cursos) queda como antes', () => {
    expect(tipos({ ...conEntregas, entregasPorTarea: [porTarea[0]], tareasDelResumen: [] })).toEqual(['entregaron'])
    expect(tipos({ ...conEntregas })).toEqual(['entregaron'])
  })
})

describe('C502 · «Cerró la tarea» y qué erraron', () => {
  const ahora = new Date('2026-12-09T15:00:00Z')
  const cerrada = (extra: Partial<NonNullable<EntradaDelInicio['cerradas']>[number]> = {}) => ({
    id: 7,
    grupoId: 4,
    titulo: 'Fracciones',
    grupo: '3.º B',
    modalidad: null as 'curso' | 'particular' | null,
    venceEl: '2026-12-08T23:00:00.000Z',
    porLaMitad: 2,
    repaso: { materiaId: 3, claves: ['12:0', '12:1'], temas: ['Suma'] },
    ...extra,
  })

  it('con la tarea cerrada y erradas: la fila, con «Armar un repaso» por el camino de «Las que más erraron»', () => {
    const [fila, ...resto] = armarInicio({ ...base, ahora, cerradas: [cerrada()] }).urgentes
    expect(resto).toEqual([])
    expect(fila).toEqual({
      clave: 'cerro-7',
      tipo: 'cerro',
      texto: 'Cerró «Fracciones»: 2 preguntas las erró la mitad o más.',
      boton: 'Armar un repaso',
      etiqueta: 'Armar un repaso de «Fracciones»',
      href: `${urlDeArmarConClaves(3, ['12:0', '12:1'], ['Suma'], 'repaso')}&grupo=4`,
    })
  })

  it('con una sola pregunta, en singular', () => {
    expect(armarInicio({ ...base, ahora, cerradas: [cerrada({ porLaMitad: 1 })] }).urgentes[0].texto).toBe('Cerró «Fracciones»: 1 pregunta la erró la mitad o más.')
  })

  it('sin erradas por la mitad no aparece', () => {
    expect(tipos({ ahora, cerradas: [cerrada({ porLaMitad: 0 })] })).toEqual([])
  })

  it('cerrada hace más de 7 días, o todavía abierta, no aparece', () => {
    expect(tipos({ ahora, cerradas: [cerrada({ venceEl: '2026-12-02T14:00:00.000Z' })] })).toEqual([])
    expect(tipos({ ahora, cerradas: [cerrada({ venceEl: '2026-12-10T14:00:00.000Z' })] })).toEqual([])
  })

  it('la tarea que ya nombra el resumen del lunes no se repite', () => {
    expect(tipos({ ahora, cerradas: [cerrada()], tareasDelResumen: [7] })).toEqual([])
    expect(tipos({ ahora, cerradas: [cerrada()], tareasDelResumen: [8] })).toEqual(['cerro'])
  })

  it('como mucho una por grupo: la que cerró último', () => {
    const r = armarInicio({ ...base, ahora, cerradas: [cerrada({ id: 6, venceEl: '2026-12-05T23:00:00.000Z' }), cerrada(), cerrada({ id: 9, grupoId: 5, titulo: 'Decimales' })] })
    expect(r.urgentes.map((u) => u.clave)).toEqual(['cerro-9', 'cerro-7'])
  })

  it('C503 · la tarea que ya sale como vencida no suma «Cerró»', () => {
    const vencida = { id: 7, grupoId: 4, titulo: 'Fracciones', venceEl: '2026-12-08T23:00:00.000Z', faltan: 2 }
    expect(tipos({ ahora, cerradas: [cerrada()], vencidas: [vencida] })).toEqual(['vencida'])
    expect(tipos({ ahora, cerradas: [cerrada()], vencidas: [{ ...vencida, id: 8 }] })).toEqual(['vencida', 'cerro'])
  })

  it('C505 · la tarea que sale en «Cerró» no vuelve a nombrarse en «entregaron»', () => {
    const entregas = { alumnosTotal: 3, entregaron: ['Ana', 'Beto'], ahora, cerradas: [cerrada()] }
    const suya = { id: 7, titulo: 'Fracciones', entregaron: 2, de: 3, grupoId: 4 }
    expect(tipos({ ...entregas, entregasPorTarea: [suya] })).toEqual(['cerro'])
    const conOtra = armarInicio({ ...base, ...entregas, entregasPorTarea: [suya, { id: 8, titulo: 'Decimales', entregaron: 1, de: 3, grupoId: 4 }] }).urgentes
    expect(conOtra.map((u) => u.tipo)).toEqual(['cerro', 'entregaron'])
    expect(conOtra[1].texto).toContain('Decimales')
    expect(conOtra[1].texto).not.toContain('Fracciones')
    expect(conOtra[1].texto).not.toContain('más')
  })

  it('con el mismo título en dos grupos, cada fila dice en cuál, con el vocabulario de la docente', () => {
    const dos = (modalidad: 'curso' | 'particular' | null) =>
      armarInicio({ ...base, ahora, cerradas: [cerrada({ modalidad }), cerrada({ id: 9, grupoId: 5, grupo: '3.º A', modalidad })] }).urgentes
    expect(dos(null).map((u) => u.texto)).toEqual([
      'Cerró «Fracciones» en el grupo 3.º A: 2 preguntas las erró la mitad o más.',
      'Cerró «Fracciones» en el grupo 3.º B: 2 preguntas las erró la mitad o más.',
    ])
    expect(dos(null)[0].etiqueta).toBe('Armar un repaso de «Fracciones» en el grupo 3.º A')
    expect(dos('curso')[0].texto).toBe('Cerró «Fracciones» en el curso 3.º A: 2 preguntas las erró la mitad o más.')
    expect(dos('particular')[0].texto).toBe('Cerró «Fracciones» en 3.º A: 2 preguntas las erró la mitad o más.')
  })
})

describe('EQE5.6 · «Hoy» nombra primero la tarea recién cerrada', () => {
  const vieja = { id: 9, grupoId: 4, titulo: 'Vieja', venceEl: '2026-12-02T23:00:00.000Z' }
  const nueva = { id: 3, grupoId: 4, titulo: 'Nueva', venceEl: '2026-12-07T23:00:00.000Z' }

  it('entre las vencidas, la que cerró último y no la que más debe', () => {
    const [fila] = armarInicio({ ...base, ahora: new Date('2026-12-08T12:00:00.000Z'), vencidas: [{ ...vieja, faltan: 9 }, { ...nueva, faltan: 1 }] }).urgentes
    expect(fila.texto).toContain('«Nueva»')
  })

  it('en las entregas, entre cerradas con faltantes, la que cerró último', () => {
    const tareas = [
      { ...vieja, entregaron: 1, de: 9, cerrada: true },
      { ...nueva, entregaron: 4, de: 5, cerrada: true },
      { id: 12, titulo: 'Completa', entregaron: 5, de: 5, cerrada: true, venceEl: '2026-12-08T10:00:00.000Z' },
    ]
    expect(tareaConMasFaltantes(tareas)?.titulo).toBe('Nueva')
  })

  it('una abierta le sigue ganando a una cerrada recién', () => {
    const tareas = [{ ...nueva, entregaron: 0, de: 9, cerrada: true }, { id: 1, titulo: 'Abierta', entregaron: 4, de: 5, cerrada: false }]
    expect(tareaConMasFaltantes(tareas)?.titulo).toBe('Abierta')
  })
})
