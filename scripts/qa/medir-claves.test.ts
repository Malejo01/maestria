import { describe, expect, it } from 'vitest'
import { HAIKU, OPUS, PEDIDOS, PEDIDOS_OTRAS, PEDIDOS_OTRAS_2, PEDIDOS_BH2, PEDIDOS_BN2, consignaEnTuteo, SISTEMA_DEL_JUEZ, SISTEMA_DEL_JUEZ_OTRAS, SONNET, VARIANTES, claveMal, conDefecto, exigirModelosAnthropic, hayError, tablaPorMateria, tiposDeErrorDe, fijarModelosDeProduccion, itemParaElJuez, percentil } from './medir-claves'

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

describe('medir-claves · set de otras materias (AX1)', () => {
  const bien = { id: 'a', respuesta_del_juez: 'B', clave_correcta: true, mas_de_una_correcta: false, explicacion_contradice: false, contenido_falso: false, fuera_del_temario: false, nivel_inadecuado: false, nota: '' }

  it('son 10 pedidos, 2 por materia, uno de secundario y uno del ingreso', () => {
    expect(PEDIDOS_OTRAS).toHaveLength(10)
    const porMateria = new Map<string, typeof PEDIDOS_OTRAS>()
    for (const p of PEDIDOS_OTRAS) porMateria.set(p.materia, [...(porMateria.get(p.materia) ?? []), p])
    expect([...porMateria.keys()].sort()).toEqual(['Biología', 'Física', 'Historia', 'Inglés', 'Lengua'])
    for (const ps of porMateria.values()) expect(ps.map((p) => p.nivel).sort()).toEqual(['Secundario', 'Superior'])
    expect(new Set(PEDIDOS_OTRAS.map((p) => p.id)).size).toBe(10)
    expect(PEDIDOS_OTRAS.every((p) => p.temas.length > 0)).toBe(true)
  })
  it('BE3 · la segunda muestra: misma estructura, ningún tema repetido de la primera', () => {
    expect(PEDIDOS_OTRAS_2).toHaveLength(10)
    expect(PEDIDOS_OTRAS_2.map((p) => p.id)).toEqual(PEDIDOS_OTRAS.map((p) => p.id))
    expect(PEDIDOS_OTRAS_2.map((p) => `${p.materia}/${p.nivel}`)).toEqual(PEDIDOS_OTRAS.map((p) => `${p.materia}/${p.nivel}`))
    const antes = new Set(PEDIDOS_OTRAS.flatMap((p) => p.temas))
    for (const p of PEDIDOS_OTRAS_2) for (const t of p.temas) expect(antes.has(t), t).toBe(false)
    expect(PEDIDOS_OTRAS_2.find((p) => p.id === 'len-s')?.temas.join(' ')).toMatch(/biblioteca/)
  })
  it('no toca los pedidos de AS0 ni su juez', () => {
    expect(PEDIDOS).toHaveLength(10)
    expect(SISTEMA_DEL_JUEZ).not.toMatch(/contenido_falso|fuera_del_temario|nivel_inadecuado/)
    expect(SISTEMA_DEL_JUEZ_OTRAS.startsWith(SISTEMA_DEL_JUEZ)).toBe(true)
    expect(SISTEMA_DEL_JUEZ_OTRAS).toMatch(/contenido_falso[\s\S]*fuera_del_temario[\s\S]*nivel_inadecuado/)
  })
  it('Lengua trae un texto breve incluido en el pedido', () => {
    expect(PEDIDOS_OTRAS.find((p) => p.id === 'len-s')?.temas.join(' ')).toMatch(/Aconcagua/)
  })
  it('la etiqueta ampliada cuenta error con cualquiera de los seis campos', () => {
    expect(hayError(bien)).toBe(false)
    expect(hayError({ ...bien, clave_correcta: false })).toBe(true)
    for (const campo of ['mas_de_una_correcta', 'explicacion_contradice', 'contenido_falso', 'fuera_del_temario', 'nivel_inadecuado'] as const) {
      expect(hayError({ ...bien, [campo]: true })).toBe(true)
    }
    // una etiqueta de AS0 (sin los campos nuevos) no cuenta error de más
    const { contenido_falso, fuera_del_temario, nivel_inadecuado, ...vieja } = bien
    void contenido_falso; void fuera_del_temario; void nivel_inadecuado
    expect(hayError(vieja)).toBe(false)
    expect(tiposDeErrorDe({ ...bien, clave_correcta: false, nivel_inadecuado: true })).toEqual(['Clave mal', 'Nivel inadecuado'])
  })
  it('la tabla por materia y tipo de error con datos ficticios', () => {
    const tabla = tablaPorMateria([
      { materia: 'Lengua', etiqueta: bien },
      { materia: 'Lengua', etiqueta: { ...bien, contenido_falso: true } },
      { materia: 'Lengua', etiqueta: { ...bien, clave_correcta: false, fuera_del_temario: true } },
      { materia: 'Lengua', etiqueta: bien },
      { materia: 'Física', etiqueta: bien },
    ])
    const filas = tabla.split('\n')
    expect(filas[0]).toBe('| Materia | Juzgadas | Con algún error | Clave mal | Más de una correcta | Explicación contradice | Contenido falso | Fuera del temario | Nivel inadecuado |')
    expect(filas[2]).toBe('| Lengua | 4 | 2 (50,0 %) | 1 (25,0 %) | 0 (0,0 %) | 0 (0,0 %) | 1 (25,0 %) | 1 (25,0 %) | 0 (0,0 %) |')
    expect(filas[3]).toBe('| Física | 1 | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) | 0 (0,0 %) |')
    expect(filas[4]).toMatch(/^\| Total \| 5 \| 2 \(40,0 %\)/)
  })
  it('la guardia sigue cortando con un modelo que no es de Anthropic', () => {
    expect(() => exigirModelosAnthropic({ MAESTRIA_MODELO_GENERAR_CUESTIONARIO: 'google/gemini-2.5-flash', MAESTRIA_MODELO_VERIFICAR_PREGUNTA: SONNET })).toThrow(/no es un modelo de Anthropic/)
  })
})

describe('BH2', () => {
  it('son 5 pedidos con temas nuevos y uno de práctica del alumno', () => {
    expect(PEDIDOS_BH2).toHaveLength(5)
    const antes = new Set([...PEDIDOS, ...PEDIDOS_OTRAS, ...PEDIDOS_OTRAS_2].flatMap((p) => p.temas))
    for (const p of PEDIDOS_BH2) for (const t of p.temas) expect(antes.has(t), t).toBe(false)
    expect(PEDIDOS_BH2.filter((p) => p.alumno)).toHaveLength(1)
  })
  it('detecta imperativos tuteados y no los voseados', () => {
    expect(consignaEnTuteo('Observa el gráfico y elige la opción correcta.')).toBe(true)
    expect(consignaEnTuteo('Lee el texto y responde.')).toBe(true)
    expect(consignaEnTuteo('Observá el gráfico y elegí la opción correcta.')).toBe(false)
    expect(consignaEnTuteo('Calculá el área; el resultado se lee en metros.')).toBe(false)
    expect(consignaEnTuteo('¿Cuál es la capital de Mendoza?')).toBe(false)
  })
  it('CB0: los 5 «tuteos» de BN2 son falsos positivos (tercera persona o adjetivo): 0', () => {
    const bn2 = [
      'Lucía observa que el Sol sale por el este cada mañana. ¿Qué movimiento de la Tierra explica mejor este hecho?',
      'Si la Tierra tardara más tiempo en dar una vuelta completa sobre su eje, los días durarían más horas.',
      'Mariana observa que, al atardecer, el Sol parece hundirse detrás de los cerros. ¿Qué movimiento de la Tierra explica mejor esta observación?',
      'Un grupo de amigos observa la Luna durante varias noches seguidas y ve que su forma cambia. ¿Qué explica mejor estos cambios de forma?',
      'Un grupo de alumnos observa que, en el hemisferio sur, las estaciones del año llegan en momentos opuestos a los del hemisferio norte. ¿Qué explica mejor esta diferencia?',
    ]
    expect(bn2.filter(consignaEnTuteo)).toHaveLength(0)
  })
  it('CB0: el tuteo real (imperativo inicial o segunda persona) sigue dando positivo', () => {
    expect(consignaEnTuteo('Calcula la suma de las raíces de la función.')).toBe(true)
    expect(consignaEnTuteo('El gráfico muestra la población. Elige la opción correcta.')).toBe(true)
    expect(consignaEnTuteo('¿Cuál crees que es la causa principal de la crisis?')).toBe(true)
    expect(consignaEnTuteo('Si tú tienes 3 manzanas y puedes repartirlas, ¿cuántas quedan?')).toBe(true)
  })
})

describe('BN2', () => {
  it('son 5 pedidos con temas nuevos (ni de los sets anteriores ni de BH2) y uno de práctica del alumno', () => {
    expect(PEDIDOS_BN2).toHaveLength(5)
    const antes = new Set([...PEDIDOS, ...PEDIDOS_OTRAS, ...PEDIDOS_OTRAS_2, ...PEDIDOS_BH2].flatMap((p) => p.temas))
    for (const p of PEDIDOS_BN2) for (const t of p.temas) expect(antes.has(t), t).toBe(false)
    expect(PEDIDOS_BN2.filter((p) => p.alumno)).toHaveLength(1)
  })
})
