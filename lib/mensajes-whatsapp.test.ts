import { describe, expect, it } from 'vitest'
import {
  linkDeWhatsAppA,
  listaDeNombres,
  mensajeComoLeFue,
  mensajeRecordatorio,
  mensajeRecordatorioAlGrupo,
  notaParaMensaje,
} from './mensajes-whatsapp'

const LINK = 'https://maestria.example/aula/ABC123'
const JUEVES = new Date('2026-12-10T12:00:00-03:00') // jueves 10/12, hora de Argentina

describe('mensajeRecordatorio', () => {
  it('con fecha y nombre', () => {
    expect(mensajeRecordatorio({ nombre: 'Lucía Pérez', tarea: 'Fracciones', hasta: JUEVES, link: LINK })).toBe(
      `Hola Lucía, te recuerdo la tarea de Fracciones para el jueves 10/12:\n${LINK}`,
    )
  })
  it('sin fecha no inventa plazo; sin nombre saluda igual', () => {
    expect(mensajeRecordatorio({ nombre: null, tarea: 'Fracciones', hasta: null, link: LINK })).toBe(
      `Hola, te recuerdo la tarea de Fracciones:\n${LINK}`,
    )
  })
})

describe('mensajeRecordatorioAlGrupo', () => {
  it('nombra a los que faltan, con tildes', () => {
    const m = mensajeRecordatorioAlGrupo({ nombres: ['Ana Gómez', 'Bení Ruiz', 'Cami Sosa'], tarea: 'Límites', hasta: JUEVES, link: LINK })
    expect(m).toContain('les recuerdo la tarea de Límites para el jueves 10/12.')
    expect(m).toContain('Todavía no la hicieron: Ana, Bení y Cami.')
    expect(m.endsWith(LINK)).toBe(true)
  })
  it('uno solo va en singular y sin fecha', () => {
    const m = mensajeRecordatorioAlGrupo({ nombres: ['Ana'], tarea: 'Límites', hasta: null, link: LINK })
    expect(m).toBe(`Hola, les recuerdo la tarea de Límites. Todavía no la hizo: Ana.\n${LINK}`)
  })
  it('con muchos recorta la lista y el largo es razonable', () => {
    const nombres = Array.from({ length: 40 }, (_, i) => `Alumno${i}`)
    const m = mensajeRecordatorioAlGrupo({ nombres, tarea: 'Límites', hasta: JUEVES, link: LINK })
    expect(m).toContain('y 28 más')
    expect(m.length).toBeLessThan(500)
  })
})

describe('mensajeComoLeFue', () => {
  it('con nota y temas a reforzar', () => {
    const m = mensajeComoLeFue({ nombre: 'Lu', tarea: 'Fracciones', mejor: 7.5, reforzar: ['suma', 'resta', 'producto', 'otro'] })
    expect(m).toBe('Hola Lu, hiciste la tarea «Fracciones»: tu mejor nota fue 7,5 de 10. Para reforzar: suma y resta.')
  })
  it('sin temas y nota que no aprueba, cierre neutro y sin la nota', () => {
    const m = mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', mejor: 4, reforzar: [] })
    expect(m).toMatch(/Seguimos practicando.$/)
    expect(m).not.toMatch(/\d/)
  })
  it('AO7 · nota menor a 6: no dice el número, dice que hay temas para repasar', () => {
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'Fracciones', mejor: 4.5, reforzar: ['suma'] })).toBe(
      'Hola Lu, hiciste la tarea «Fracciones» y hay temas para repasar. Para reforzar: suma.',
    )
  })
  it('AO7 · temas: máximo 2, nombre corto hasta «:» o «.», sin doble punto', () => {
    const m = mensajeComoLeFue({
      nombre: 'Lu',
      tarea: 'X',
      mejor: 8,
      reforzar: ['Fracciones: suma de fracciones con distinto denominador.', 'Ecuaciones. Despeje de incógnitas.', 'Tercero'],
    })
    expect(m).toBe('Hola Lu, hiciste la tarea «X»: tu mejor nota fue 8,0 de 10. Para reforzar: Fracciones y Ecuaciones.')
    expect(m).not.toContain('..')
  })
  it('AO7 · la nota 6 sí se dice', () => {
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', mejor: 6, reforzar: [] })).toContain('6,0 de 10')
  })
  it('sin nada que reforzar felicita; sin nota no la nombra', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 10, reforzar: [] })).toBe(
      'Hola, hiciste la tarea «X»: tu mejor nota fue 10 de 10. Muy bien, seguí así.',
    )
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', mejor: null, reforzar: [] })).not.toContain('Muy bien')
  })
})

describe('EQB9.6 · una sola base con y sin temas flojos', () => {
  it('con temas flojos: tarea, mejor nota y «Para reforzar»', () => {
    expect(mensajeComoLeFue({ nombre: 'Martina Gil', tarea: 'Tarea 2 · Función lineal', mejor: 6, reforzar: ['Pendiente'] })).toBe(
      'Hola Martina, hiciste la tarea «Tarea 2 · Función lineal»: tu mejor nota fue 6,0 de 10. Para reforzar: Pendiente.',
    )
  })
  it('EQH5 · aprobada sin llegar a 8: no felicita ni inventa un tema', () => {
    expect(mensajeComoLeFue({ nombre: 'Ana', tarea: 'X', mejor: 6.9, reforzar: [] })).toBe('Hola Ana, hiciste la tarea «X»: tu mejor nota fue 6,9 de 10. Seguimos practicando.')
    expect(mensajeComoLeFue({ nombre: 'Ana', tarea: 'X', mejor: 8, reforzar: [] })).toContain('Muy bien, seguí así.')
  })
  it('sin temas flojos: la misma base (la tarea, no la materia, y la nota de la planilla) y «Muy bien, seguí así.»', () => {
    const m = mensajeComoLeFue({ nombre: 'Julieta Roca', tarea: 'Tarea 2 · Función lineal', mejor: 8, reforzar: [] })
    expect(m).toBe('Hola Julieta, hiciste la tarea «Tarea 2 · Función lineal»: tu mejor nota fue 8,0 de 10. Muy bien, seguí así.')
    expect(m).not.toContain('acertaste')
  })
  it('la nota sale con el formato de la planilla', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 7.25, reforzar: [] })).toContain(`tu mejor nota fue ${notaParaMensaje(7.25)}`)
  })
})

describe('listaDeNombres y nota', () => {
  it('uno, dos', () => {
    expect(listaDeNombres(['Ana Gómez'])).toBe('Ana')
    expect(listaDeNombres(['Ana', 'Bea'])).toBe('Ana y Bea')
    expect(listaDeNombres([])).toBe('')
  })
  it('nota con coma', () => expect(notaParaMensaje(6)).toBe('6,0 de 10'))
})

describe('linkDeWhatsAppA', () => {
  it('sin teléfono abre wa.me/?text=', () => {
    expect(linkDeWhatsAppA('hola')).toBe('https://wa.me/?text=hola')
  })
  it('con teléfono deja sólo dígitos', () => {
    expect(linkDeWhatsAppA('hola', '+54 9 11 5555-1234')).toBe('https://wa.me/5491155551234?text=hola')
  })
  it('codifica tildes, saltos de renglón y el link', () => {
    const u = linkDeWhatsAppA(`Hola Bení:\n${LINK}?a=1&b=2`)
    expect(u).toContain('%0A')
    expect(u).toContain(encodeURIComponent('Bení'))
    expect(decodeURIComponent(u.split('?text=')[1])).toBe(`Hola Bení:\n${LINK}?a=1&b=2`)
  })
})

import { ultimaTareaParaContar } from './mensajes-whatsapp'
import { notaDeMejoresIntentos } from './dos-poblaciones'

describe('ultimaTareaParaContar', () => {
  const i = (extra: object) => ({ tarea: 'Fracciones', temas: ['suma'], correctas: 5, calificadas: 10, completadoEl: '2026-12-01', deTarea: true, diagnostico: false, asignacionId: 1, ...extra })
  it('toma el mejor intento de la última tarea y los temas flojos que tocó', () => {
    const r = ultimaTareaParaContar([i({}), i({ correctas: 8, completadoEl: '2026-12-02' }), i({ tarea: null, deTarea: false })], ['Suma', 'otro'])
    expect(r).toEqual({ tarea: 'Fracciones', mejor: 8, reforzar: ['suma'] })
  })
  it('la nota es la de la app (redondeo a un decimal del mejor intento), no una cuenta propia', () => {
    const r = ultimaTareaParaContar([i({ correctas: 2, calificadas: 3 })], [])
    expect(r?.mejor).toBe(notaDeMejoresIntentos([{ asignacionId: 1, correctas: 2, calificadas: 3 }]))
    expect(r?.mejor).toBe(6.7)
  })
  it('sin tareas hechas devuelve null (la práctica no cuenta)', () => {
    expect(ultimaTareaParaContar([i({ deTarea: false }), i({ diagnostico: true })], [])).toBeNull()
  })
})

describe('EQB4.3 · mensajeComoLeFue con temas flojos de la ficha', () => {
  it('a quien está «Flojo» en un tema no le dice «seguí así»: nombra el tema', () => {
    const m = mensajeComoLeFue({ nombre: 'Lucas Pérez', tarea: 'Fracciones', mejor: 9, reforzar: [], flojos: ['Triángulos'] })
    expect(m).toContain('Para reforzar: Triángulos.')
    expect(m).not.toContain('seguí así')
  })
  it('sin flojos sigue igual', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 9, reforzar: [], flojos: [] })).toContain('Muy bien, seguí así.')
  })
  it('si la tarea tocó temas flojos, se nombran esos', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 4, reforzar: ['Áreas'], flojos: ['Triángulos'] })).toContain('Para reforzar: Áreas.')
  })
})

describe('EQC9.3 · «Recordarle» con dos materias', () => {
  const base = { nombre: 'Ana Paz', tarea: 'Fracciones', hasta: null, link: 'https://x/aula/p/T' }

  it('nombra las dos, con un solo link', () => {
    expect(mensajeRecordatorio({ ...base, otras: [{ tarea: 'Cinemática', hasta: null }] })).toBe('Hola Ana, te recuerdo las tareas «Fracciones» y «Cinemática»:\nhttps://x/aula/p/T')
  })

  it('tres, con coma; y sin otras, el singular de siempre', () => {
    expect(mensajeRecordatorio({ ...base, otras: [{ tarea: 'B', hasta: null }, { tarea: 'C', hasta: null }] })).toContain('las tareas «Fracciones», «B» y «C»:')
    expect(mensajeRecordatorio({ ...base, otras: [] })).toContain('te recuerdo la tarea de Fracciones:')
  })
})

describe('EQC10.4 · varias tareas: comillas y la fecha una sola vez', () => {
  const MIERCOLES = new Date('2026-12-30T12:00:00-03:00')
  const JUE = new Date('2026-12-31T12:00:00-03:00')
  const SABADO = new Date('2027-01-02T12:00:00-03:00')
  const frase = (hasta: Date | null, ...otras: { tarea: string; hasta: Date | null }[]) =>
    mensajeRecordatorio({ nombre: null, tarea: 'A', hasta, link: 'L', otras }).split('\n')[0]

  it('misma fecha: al final, «las dos» o «todas»', () => {
    expect(frase(MIERCOLES, { tarea: 'B', hasta: MIERCOLES })).toBe('Hola, te recuerdo las tareas «A» y «B», las dos para el miércoles 30/12:')
    expect(frase(MIERCOLES, { tarea: 'B', hasta: MIERCOLES }, { tarea: 'C', hasta: MIERCOLES })).toBe('Hola, te recuerdo las tareas «A», «B» y «C», todas para el miércoles 30/12:')
  })

  it('fechas distintas, o alguna sin fecha: cada una con la suya', () => {
    expect(frase(JUE, { tarea: 'B', hasta: SABADO })).toBe('Hola, te recuerdo las tareas «A» (para el jueves 31/12) y «B» (para el sábado 2/1):')
    expect(frase(JUE, { tarea: 'B', hasta: null }, { tarea: 'C', hasta: JUE })).toBe('Hola, te recuerdo las tareas «A» (para el jueves 31/12), «B» y «C» (para el jueves 31/12):')
  })

  it('la de una sola no cambia', () => {
    expect(frase(MIERCOLES)).toBe('Hola, te recuerdo la tarea de A para el miércoles 30/12:')
  })
})
