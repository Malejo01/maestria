import { describe, expect, it } from 'vitest'
import { importarMoodleXml } from '@/lib/importar-moodle'
import { clasificar, MOTIVOS_DEL_BANCO, paraElBanco } from '@/lib/importar-al-banco'
import { validarPregunta } from '@/lib/banco-guardadas'
import { huellaDePregunta } from '@/lib/banco-huella'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'

/** BB2 · Importar de Moodle al banco, con un Moodle XML ficticio: buenas, un Cloze, un ensayo y una rota. */
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<quiz>
  <question type="category"><category><text>$course$/top/Prueba ficticia</text></category></question>
  <question type="multichoice">
    <name><text>Par o impar</text></name>
    <questiontext format="html"><text>&lt;p&gt;¿Cuál de estos números es par?&lt;/p&gt;</text></questiontext>
    <generalfeedback format="html"><text>Los pares terminan en 0, 2, 4, 6 u 8.</text></generalfeedback>
    <single>true</single>
    <answer fraction="0" format="html"><text>3</text></answer>
    <answer fraction="100" format="html"><text>8</text></answer>
    <answer fraction="0" format="html"><text>7</text></answer>
  </question>
  <question type="truefalse">
    <name><text>Suma</text></name>
    <questiontext format="html"><text>&lt;p&gt;2 + 2 es 4.&lt;/p&gt;</text></questiontext>
    <answer fraction="100"><text>true</text></answer>
    <answer fraction="0"><text>false</text></answer>
  </question>
  <question type="multianswer">
    <name><text>Cloze de prueba</text></name>
    <questiontext format="html"><text>&lt;p&gt;La capital es {1:SHORTANSWER:=Lima}&lt;/p&gt;</text></questiontext>
  </question>
  <question type="essay">
    <name><text>Contá un recuerdo</text></name>
    <questiontext format="html"><text>&lt;p&gt;Escribí sobre tu escuela.&lt;/p&gt;</text></questiontext>
  </question>
  <question type="multichoice">
    <name><text>Rota</text></name>
    <questiontext format="html"><text>&lt;p&gt;¿Cuánto es 1 + 1?&lt;/p&gt;</text></questiontext>
    <single>true</single>
    <answer fraction="0"><text>3</text></answer>
    <answer fraction="0"><text>4</text></answer>
  </question>
</quiz>`

describe('la lectura dice qué pasó con cada pregunta', () => {
  const r = importarMoodleXml(XML)

  it('entran las buenas, con su número y nombre en el archivo', () => {
    expect(r.preguntas).toHaveLength(2)
    expect(r.ubicaciones).toEqual([
      { numero: 1, nombre: 'Par o impar' },
      { numero: 2, nombre: 'Suma' },
    ])
  })

  it('las que no entran traen número, nombre, tipo y motivo', () => {
    expect(r.salteadas).toHaveLength(3)
    const [cloze, ensayo, rota] = r.salteadas
    expect(cloze).toMatchObject({ numero: 3, donde: 'Cloze de prueba', tipo: 'Cloze' })
    expect(cloze.motivo).toContain('Cloze')
    expect(ensayo).toMatchObject({ numero: 4, donde: 'Contá un recuerdo', tipo: 'Respuesta larga' })
    expect(ensayo.motivo).toContain('3 criterios')
    expect(rota).toMatchObject({ numero: 5, donde: 'Rota', tipo: 'Opción múltiple' })
    expect(rota.motivo).toContain('sin respuesta correcta')
  })
})

describe('clasificar: lo que pasaría en el banco', () => {
  const items = paraElBanco(importarMoodleXml(XML), ETIQUETA_DE_TIPO)
  const sinNada = new Set<string>()

  it('todas nuevas la primera vez, con tipo en palabras de la profe', () => {
    const { items: vista, nuevas } = clasificar(items, validarPregunta, huellaDePregunta, sinNada)
    expect(vista.map((i) => i.estado)).toEqual(['nueva', 'nueva'])
    expect(vista[0]).toMatchObject({ numero: 1, nombre: 'Par o impar', tipo: ETIQUETA_DE_TIPO.multiple_choice })
    expect(nuevas).toHaveLength(2)
    expect(nuevas[0].pregunta).not.toHaveProperty('id')
  })

  it('la que ya está en el banco (misma huella) se marca repetida y no se vuelve a guardar', () => {
    const ya = validarPregunta(items[0].pregunta)!
    const { items: vista, nuevas } = clasificar(items, validarPregunta, huellaDePregunta, new Set([huellaDePregunta(ya)]))
    expect(vista.map((i) => i.estado)).toEqual(['repetida', 'nueva'])
    expect(vista[0].motivo).toBe(MOTIVOS_DEL_BANCO.yaEstaba)
    expect(nuevas).toHaveLength(1)
  })

  it('dos veces en el mismo archivo: la segunda es repetida', () => {
    const { items: vista } = clasificar([items[0], { ...items[0], numero: 9 }], validarPregunta, huellaDePregunta, sinNada)
    expect(vista.map((i) => i.estado)).toEqual(['nueva', 'repetida'])
    expect(vista[1].motivo).toBe(MOTIVOS_DEL_BANCO.repetidaEnElArchivo)
  })

  it('una pregunta que no pasa el esquema es inválida, con su número y motivo', () => {
    const { items: vista, nuevas } = clasificar([{ numero: 7, nombre: 'Rota', tipo: 'Opción múltiple', pregunta: { type: 'multiple_choice', question: '' } }], validarPregunta, huellaDePregunta, sinNada)
    expect(vista[0]).toMatchObject({ numero: 7, estado: 'invalida', motivo: MOTIVOS_DEL_BANCO.invalida })
    expect(nuevas).toEqual([])
  })
})
