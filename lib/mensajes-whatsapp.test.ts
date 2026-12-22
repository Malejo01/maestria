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
    expect(m).toBe('Hola Lu, hiciste la tarea de Fracciones. Tu mejor nota fue 7,5 de 10. Para reforzar: suma y resta.')
  })
  it('sin temas y nota que no aprueba, cierre neutro y sin la nota', () => {
    const m = mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', mejor: 4, reforzar: [] })
    expect(m).toMatch(/Seguimos practicando.$/)
    expect(m).not.toMatch(/\d/)
  })
  it('AO7 · nota menor a 6: no dice el número, dice que hay temas para repasar', () => {
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'Fracciones', mejor: 4.5, reforzar: ['suma'] })).toBe(
      'Hola Lu, hiciste la tarea de Fracciones y hay temas para repasar. Para reforzar: suma.',
    )
  })
  it('AO7 · temas: máximo 2, nombre corto hasta «:» o «.», sin doble punto', () => {
    const m = mensajeComoLeFue({
      nombre: 'Lu',
      tarea: 'X',
      mejor: 8,
      reforzar: ['Fracciones: suma de fracciones con distinto denominador.', 'Ecuaciones. Despeje de incógnitas.', 'Tercero'],
    })
    expect(m).toBe('Hola Lu, hiciste la tarea de X. Tu mejor nota fue 8,0 de 10. Para reforzar: Fracciones y Ecuaciones.')
    expect(m).not.toContain('..')
  })
  it('AO7 · la nota 6 sí se dice', () => {
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', mejor: 6, reforzar: [] })).toContain('6,0 de 10')
  })
  it('sin nada que reforzar felicita; sin nota no la nombra', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 10, reforzar: [] })).toBe(
      'Hola, hiciste la tarea de X. Tu mejor nota fue 10 de 10. Muy bien, seguí así.',
    )
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', mejor: null, reforzar: [] })).not.toContain('Muy bien')
  })
})

describe('BM2b · mensajeComoLeFue con la materia y los aciertos', () => {
  it('sin temas flojos: la materia (no el título de la tarea), cuántas acertó y «Seguimos practicando»', () => {
    const m = mensajeComoLeFue({ nombre: 'Lu Pérez', tarea: 'Matemática · tarea del 10/12', materia: 'Matemática', mejor: 5, reforzar: [], aciertos: { correctas: 5, total: 10 } })
    expect(m).toBe('Hola Lu, hiciste la tarea de Matemática: acertaste 5 de 10. Seguimos practicando.')
    expect(m).not.toMatch(/temas para repasar|tarea del/)
  })
  it('sin materia usa el título; con buena nota cierra con «Muy bien, seguí así»', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'Fracciones', mejor: 9, reforzar: [], aciertos: { correctas: 9, total: 10 } })).toBe('Hola, hiciste la tarea de Fracciones: acertaste 9 de 10. Muy bien, seguí así.')
  })
  it('con temas flojos sigue como antes (para reforzar)', () => {
    expect(mensajeComoLeFue({ nombre: 'Lu', tarea: 'X', materia: 'Mate', mejor: 8, reforzar: ['suma'], aciertos: { correctas: 8, total: 10 } })).toContain('Para reforzar: suma.')
  })
  it('ultimaTareaParaContar trae la materia y los aciertos de la última tarea', () => {
    const r = ultimaTareaParaContar([{ tarea: 'Matemática · tarea del 10/12', materia: 'Matemática', temas: [], correctas: 6, calificadas: 8, completadoEl: '2026-12-10', deTarea: true, diagnostico: false, asignacionId: 3 }], [])
    expect(r).toMatchObject({ materia: 'Matemática', aciertos: { correctas: 6, total: 8 } })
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
    expect(r).toEqual({ tarea: 'Fracciones', mejor: 8, reforzar: ['suma'], materia: null, aciertos: { correctas: 8, total: 10 } })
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
    const m = mensajeComoLeFue({ nombre: 'Lucas Pérez', tarea: 'Fracciones', mejor: 9, reforzar: [], aciertos: { correctas: 9, total: 10 }, flojos: ['Triángulos'] })
    expect(m).toContain('Para reforzar: Triángulos.')
    expect(m).not.toContain('seguí así')
  })
  it('sin flojos sigue igual', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 9, reforzar: [], aciertos: { correctas: 9, total: 10 }, flojos: [] })).toContain('Muy bien, seguí así.')
  })
  it('si la tarea tocó temas flojos, se nombran esos', () => {
    expect(mensajeComoLeFue({ nombre: null, tarea: 'X', mejor: 4, reforzar: ['Áreas'], flojos: ['Triángulos'] })).toContain('Para reforzar: Áreas.')
  })
})
