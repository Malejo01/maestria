import { describe, expect, it } from 'vitest'
import { lecturaDelError, textoPlano } from './lectura-docente'

const SEGUNDA_PERSONA = /(?<![\p{L}])(vos|tu|tus|te|preguntate|fijate|pensá|recordá|probá|revisá|intentá|acordate)(?![\p{L}])/iu

describe('textoPlano', () => {
  it('saca las marcas de markdown', () => {
    expect(textoPlano('**Confunde** el `mcm` con el _mcd_')).toBe('Confunde el mcm con el mcd')
    expect(textoPlano('## Título\n- uno\n- dos')).toBe('Título uno dos')
    expect(textoPlano('[ver](http://x.test)')).toBe('ver')
  })
})

describe('textoPlano · no rompe la matemática', () => {
  it('un asterisco de multiplicación y los signos al inicio quedan', () => {
    expect(textoPlano('Calcula 3*4 y 2 * 5')).toBe('Calcula 3*4 y 2 * 5')
    expect(textoPlano('- 3x + 2')).toBe('- 3x + 2')
    expect(textoPlano('> 5 es mayor')).toBe('> 5 es mayor')
    expect(textoPlano('*cursiva* y **negrita** y __otra__')).toBe('cursiva y negrita y otra')
  })
})

describe('lecturaDelError · segunda persona', () => {
  it.each([
    'Piensa en el denominador', 'Recuerda pasar de término', 'Revisa los signos', 'Intenta de nuevo', 'Fíjate en el signo',
    'Recordalo siempre', 'Revisalo con calma', 'Fijate en el exponente', 'Pensalo de nuevo',
  ])('«%s» no se muestra a la docente', (tipo) => {
    expect(lecturaDelError({ tema: 'Álgebra', tipo })).toBe('Se equivocó en Álgebra.')
  })
})

describe('lecturaDelError · lo que lee la docente', () => {
  it('una etiqueta corta se arma con el tema, en tercera persona', () => {
    expect(lecturaDelError({ tema: 'Fracciones', tipo: 'Confusión conceptual' })).toBe('Confusión conceptual en Fracciones.')
  })
  it('sin tipo, o con uno genérico del sistema, dice en qué tema se equivocó', () => {
    expect(lecturaDelError({ tema: 'Fracciones', tipo: '' })).toBe('Se equivocó en Fracciones.')
    expect(lecturaDelError({ tema: 'Fracciones', tipo: 'ejemplo' })).toBe('Se equivocó en Fracciones.')
  })
  it('una descripción larga se respeta, sin markdown ni emoji', () => {
    const r = lecturaDelError({ tema: 'Verbos', tipo: '**Confunde** el tiempo verbal cuando la oración tiene "mañana" 💡' })
    expect(r).toBe('Confunde el tiempo verbal cuando la oración tiene "mañana".')
    expect(r).not.toContain('*')
  })
  it('si lo que hay le habla al alumno, no se muestra: se arma con el tema', () => {
    const r = lecturaDelError({ tema: 'Fracciones', tipo: 'Preguntate qué pasa con el denominador cuando sumás' })
    expect(r).toBe('Se equivocó en Fracciones.')
    expect(r).not.toMatch(SEGUNDA_PERSONA)
  })
  it('una pregunta (pista para el alumno, aun sin voseo) no se muestra', () => {
    expect(lecturaDelError({ tema: 'Verbos', tipo: '**¿la acción ya pasó, está pasando o va a pasar?**' })).toBe('Se equivocó en Verbos.')
    expect(lecturaDelError({ tema: 'Verbos', tipo: 'Antes de elegir, preguntate: **¿la acción ya pasó?** Si la oración dice "mañana"…' })).toBe('Se equivocó en Verbos.')
  })
  it('nunca queda markdown, emoji ni segunda persona', () => {
    for (const tipo of ['', 'ejemplo', 'Cálculo', '**Error** de signo 😅', 'Tenés que revisar los signos']) {
      const r = lecturaDelError({ tema: 'Ecuaciones', tipo })
      expect(r).not.toContain('**')
      expect(r).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(r).not.toMatch(SEGUNDA_PERSONA)
    }
  })
})
