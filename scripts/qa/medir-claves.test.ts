import { describe, expect, it } from 'vitest'
import { HAIKU, OPUS, PEDIDOS, SONNET, VARIANTES, claveMal, conDefecto, exigirModelosAnthropic, fijarModelosDeProduccion, itemParaElJuez, percentil } from './medir-claves'

describe('medir-claves · la guardia', () => {
  it('corta con una generación de Google, con el nombre del que falla', () => {
    expect(() => exigirModelosAnthropic({ MAESTRIA_MODELO_GENERAR_CUESTIONARIO: 'google/gemini-2.5-flash', MAESTRIA_MODELO_VERIFICAR_PREGUNTA: HAIKU })).toThrow(/GENERAR_CUESTIONARIO.*no es un modelo de Anthropic/)
  })
  it('corta con un verificador de Google', () => {
    expect(() => exigirModelosAnthropic({ MAESTRIA_MODELO_GENERAR_CUESTIONARIO: HAIKU, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'google/gemini-2.5-flash' })).toThrow(/VERIFICAR_PREGUNTA/)
  })
  it('corta con un juez o un respaldo que no son de Anthropic', () => {
    const ok = { MAESTRIA_MODELO_GENERAR_CUESTIONARIO: HAIKU, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: HAIKU }
    expect(() => exigirModelosAnthropic({ ...ok, MAESTRIA_MODELO_EVALUAR_CALIDAD: 'google/gemini-2.5-flash' })).toThrow(/juez/)
    expect(() => exigirModelosAnthropic({ ...ok, MAESTRIA_MODELO_RESPALDO: 'google/gemini-2.5-flash' })).toThrow(/respaldo/)
  })
  it('corta si no hay modelo de generación fijado (sería Gemini)', () => {
    expect(() => exigirModelosAnthropic({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: HAIKU })).toThrow(/no está fijada/)
  })
  it('pasa con todo de Anthropic y el respaldo apagado', () => {
    const env: Record<string, string | undefined> = { MAESTRIA_MODELO_GENERAR_CUESTIONARIO: 'google/x' }
    fijarModelosDeProduccion(env)
    expect(() => exigirModelosAnthropic(env)).not.toThrow()
  })
  it('fijarModelosDeProduccion pisa lo que haya en el entorno', () => {
    const env: Record<string, string | undefined> = { MAESTRIA_MODELO_GENERAR_CUESTIONARIO: 'google/gemini-2.5-flash', MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO: 'medio', MAESTRIA_MODELO_RESPALDO: 'google/gemini-2.5-flash' }
    fijarModelosDeProduccion(env)
    expect(env).toMatchObject({
      MAESTRIA_MODELO_GENERAR_CUESTIONARIO: HAIKU,
      MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO: 'bajo',
      MAESTRIA_MODELO_VERIFICAR_PREGUNTA: HAIKU,
      MAESTRIA_ESFUERZO_VERIFICAR_PREGUNTA: 'ninguno',
      MAESTRIA_MODELO_EVALUAR_CALIDAD: OPUS,
      MAESTRIA_MODELO_RESPALDO: 'ninguno',
    })
  })
})

describe('medir-claves · variantes y cuentas', () => {
  it('las tres variantes que pide el diseño', () => {
    expect(VARIANTES.haiku).toMatchObject({ verificador: HAIKU, esfuerzoGenerar: 'bajo' })
    expect(VARIANTES.sonnet).toMatchObject({ verificador: SONNET, esfuerzoGenerar: 'bajo' })
    expect(VARIANTES['haiku-medio']).toMatchObject({ verificador: HAIKU, esfuerzoGenerar: 'medio' })
    const env: Record<string, string | undefined> = {}
    fijarModelosDeProduccion(env, VARIANTES['haiku-medio'])
    expect(env.MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO).toBe('medio')
  })
  it('el set: 80 de matemática y 20 de control, en pedidos de 10', () => {
    expect(PEDIDOS).toHaveLength(10)
    expect(PEDIDOS.filter((p) => p.materia === 'Matemática')).toHaveLength(8)
    expect(PEDIDOS.filter((p) => p.materia !== 'Matemática').map((p) => p.materia).sort()).toEqual(['Biología', 'Historia'])
  })
  it('percentil', () => {
    expect(percentil([], 50)).toBe(0)
    expect(percentil([5, 1, 3], 50)).toBe(3)
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9)
  })
  it('claveMal y conDefecto', () => {
    const bien = { id: 'a', respuesta_del_juez: 'B', clave_correcta: true, mas_de_una_correcta: false, explicacion_contradice: false, nota: '' }
    expect(claveMal(bien)).toBe(false)
    expect(conDefecto(bien)).toBe(false)
    expect(conDefecto({ ...bien, mas_de_una_correcta: true })).toBe(true)
    expect(claveMal({ ...bien, clave_correcta: false })).toBe(true)
  })
  it('el item del juez lleva la clave como letra y opción', () => {
    const it = itemParaElJuez('x', { type: 'multiple_choice', question: '¿2+2?', options: ['3', '4'], correctAnswer: 1, explanation: 'cuatro' })
    expect(it).toMatchObject({ clave: 'B) 4', opciones: ['A) 3', 'B) 4'] })
  })
})
