import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CostosPorUso } from '@/lib/capacidad-del-piloto'
import { BANCO_DEL_PROGRAMA } from '@/lib/textos'
import {
  aptaParaElBanco, claveDeTema, costosPorTarifa, LLAMADAS_DEL_VERIFICADOR_POR_CORTA, LLAMADAS_DEL_VERIFICADOR_POR_PREGUNTA, estimarCostoDelBanco, fuenteDeLaPractica, motivoDeNoAptaParaElBanco, PREGUNTAS_POR_TEMA_DEL_BANCO, temasDelPrograma,
  MAXIMO_DEL_DETALLE_DE_RETIRO, textoDelRetiro,
} from './programas-compartidos-banco'

const buena = {
  type: 'multiple_choice',
  question: '¿Cuál es el resultado de 3 + 4?',
  options: ['5', '6', '7', '8'],
  correctAnswer: 2,
  explanation: 'Se suma.',
}

describe('claveDeTema (C263)', () => {
  it('es la misma con tildes, mayúsculas y espacios de más', () => {
    expect(claveDeTema('Límite de una función ')).toBe(claveDeTema('limite de una funcion'))
    expect(claveDeTema('Límite de una función ')).toBe('limite de una funcion')
  })
  it('no depende del id: renombrar el id no cambia la clave', () => {
    expect(claveDeTema('Derivadas')).toBe('derivadas')
  })
})

describe('temasDelPrograma', () => {
  it('aplana el temario con las claves por nombre, sin ids', () => {
    const temas = temasDelPrograma([
      { id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Límite de una función' }, { id: 'u-1-t-2', name: 'Continuidad' }] },
      { id: 'u-2', name: 'Derivadas', topics: [{ id: 'u-2-t-1', name: 'Regla de la cadena' }] },
    ])
    expect(temas).toEqual([
      { unidadClave: 'limites', unidadNombre: 'Límites', temaClave: 'limite de una funcion', temaNombre: 'Límite de una función' },
      { unidadClave: 'limites', unidadNombre: 'Límites', temaClave: 'continuidad', temaNombre: 'Continuidad' },
      { unidadClave: 'derivadas', unidadNombre: 'Derivadas', temaClave: 'regla de la cadena', temaNombre: 'Regla de la cadena' },
    ])
  })
  it('descarta el tema repetido en la misma unidad y tolera un temario roto', () => {
    const temas = temasDelPrograma([{ id: 'u-1', name: 'A', topics: [{ id: 'x', name: 'Tema' }, { id: 'y', name: 'tema ' }] }])
    expect(temas).toHaveLength(1)
    expect(temasDelPrograma(null)).toEqual([])
    expect(temasDelPrograma([{ name: 'Sin temas' }, null, 3])).toEqual([])
  })
})

describe('aptaParaElBanco (C270)', () => {
  it('acepta una pregunta normal', () => {
    expect(aptaParaElBanco(buena)).toBe(true)
    expect(motivoDeNoAptaParaElBanco(buena)).toBeNull()
  })
  it('rechaza una consigna que pide mirar algo subrayado (BW0)', () => {
    const q = { ...buena, question: '¿Cuál es la palabra subrayada en el texto?' }
    expect(aptaParaElBanco(q)).toBe(false)
    expect(motivoDeNoAptaParaElBanco(q)).toBe('formato')
  })
  it('rechaza lo que no es una pregunta', () => {
    expect(aptaParaElBanco(null)).toBe(false)
    expect(aptaParaElBanco({ type: 'multiple_choice', question: '  ' })).toBe(false)
    expect(aptaParaElBanco({ question: 'sin tipo' })).toBe(false)
  })
  it('rechaza una con aviso de clave (CO4): la correcta no está entre las opciones', () => {
    const q = { ...buena, correctAnswer: 99 }
    expect(aptaParaElBanco(q)).toBe(false)
    expect(motivoDeNoAptaParaElBanco(q)).toBe('clave')
  })
  it('rechaza una corta que acepta dos números distintos (L13.3)', () => {
    const q = { type: 'short_answer', question: '¿Cuánto es 6 + 6?', acceptedAnswers: ['12', '13'], explanation: 'Se suma.' }
    expect(motivoDeNoAptaParaElBanco(q)).toBe('clave')
  })
  it('rechaza opciones equivalentes', () => {
    const q = { ...buena, question: '¿Cuánto es 3 + 4?', options: ['7', '7,0', '8', '9'], correctAnswer: 0 }
    expect(aptaParaElBanco(q)).toBe(false)
  })
})

describe('aptaParaElBanco usa las mismas reglas que la generación (no las copia)', () => {
  const fuente = readFileSync(join(process.cwd(), 'lib', 'programas-compartidos-banco.ts'), 'utf8')
  it('importa problemaDeFormato de consigna-sin-formato', () => {
    expect(fuente).toMatch(/import\s*\{[^}]*\bproblemaDeFormato\b[^}]*\}\s*from\s*'@\/lib\/consigna-sin-formato'/)
    expect(fuente).toMatch(/problemaDeFormato\(/)
  })
  it('importa avisosDeClave y los validadores de tipo, y no repite el patrón de subrayado', () => {
    expect(fuente).toMatch(/from '@\/lib\/avisos-de-clave'/)
    expect(fuente).toMatch(/from '@\/lib\/tipos-moodle'/)
    expect(fuente).not.toMatch(/subrayad/i)
  })
})

// Los costos de CX4 (staging): una práctica con su verificación = USD 0,026727 de mediana y 0,044657 de p90.
const CX4: CostosPorUso = {
  generacion: { mediana: 0.02, p90: 0.035 },
  verificador: { mediana: 0.006727, p90: 0.009657 },
  verificacionesPorGeneracion: 1,
}

describe('estimarCostoDelBanco (C266)', () => {
  it('16 temas de 15 preguntas: sin lotes, 51 generaciones con 20 verificaciones cada una', () => {
    const e = estimarCostoDelBanco({ temas: 16, porTema: PREGUNTAS_POR_TEMA_DEL_BANCO, costos: CX4 })
    expect(PREGUNTAS_POR_TEMA_DEL_BANCO).toBe(15)
    expect(e.generaciones).toBe(51)
    expect(e.medianaUsd).toBeCloseTo(51 * (0.02 + 20 * 0.006727), 6)
    expect(e.p90Usd).toBeCloseTo(51 * (0.035 + 20 * 0.009657), 6)
    expect(e.sinMedir).toBe(false)
  })
  it('redondea para arriba dos veces: las tandas de 10 y el 1,5 de los reintentos, sobre lo generado con el descarte', () => {
    // 1 tema x 15 = 15 preguntas -> 21 generadas -> 3 tandas de 10 -> x1,5 = 5
    expect(estimarCostoDelBanco({ temas: 1, porTema: 15, costos: CX4 }).generaciones).toBe(5)
    // 9 temas x 15 = 135 -> 188 -> 19 -> 29
    expect(estimarCostoDelBanco({ temas: 9, porTema: 15, costos: CX4 }).generaciones).toBe(29)
  })
  it('sin temas o sin preguntas no cuesta nada', () => {
    expect(estimarCostoDelBanco({ temas: 0, porTema: 15, costos: CX4 })).toMatchObject({ generaciones: 0, medianaUsd: 0, p90Usd: 0 })
    expect(estimarCostoDelBanco({ temas: 3, porTema: 0, costos: CX4 }).generaciones).toBe(0)
  })
  it('suma las verificaciones por generación al costo de cada generación', () => {
    const e = estimarCostoDelBanco({ temas: 1, porTema: 10, costos: { ...CX4, verificacionesPorGeneracion: 23 } })
    // 10 preguntas -> 14 generadas -> 2 tandas -> x1,5 = 3 ; 3 x (0,02 + 23 x 0,006727)
    expect(e.generaciones).toBe(3)
    expect(e.medianaUsd).toBeCloseTo(3 * (0.02 + 23 * 0.006727), 6)
  })
  it('marca «sin medir» cuando los costos salen de la tarifa y no de filas', () => {
    const c = costosPorTarifa((_modelo, entrada, salida) => (entrada + salida) / 1_000_000, 'gen', 'ver')
    expect(c.sinMedir).toBe(true)
    expect(estimarCostoDelBanco({ temas: 2, porTema: 15, costos: c }).sinMedir).toBe(true)
    expect(c.generacion.p90).toBeGreaterThanOrEqual(c.generacion.mediana)
  })
  it('no lleva ningún precio escrito: los costos entran por parámetro', () => {
    const fuente = readFileSync(join(process.cwd(), 'lib', 'programas-compartidos-banco.ts'), 'utf8')
    expect(fuente).not.toMatch(/0[.,]0\d{2,}/)
  })
})

describe('COM2d · fuenteDeLaPractica (C265)', () => {
  const base = { variablePrendida: true, tiene080: true, programaId: 7, programaConInstituto: true, tipo: 'practica' as const, esInvitadoDelPortal: true, paseVigente: false }

  it("da 'banco' para el invitado del portal, en práctica y en diagnóstico", () => {
    expect(fuenteDeLaPractica(base)).toBe('banco')
    expect(fuenteDeLaPractica({ ...base, tipo: 'diagnostico' })).toBe('banco')
  })
  it("da 'banco' para una cuenta sin pase, en práctica y en diagnóstico", () => {
    expect(fuenteDeLaPractica({ ...base, esInvitadoDelPortal: false })).toBe('banco')
    expect(fuenteDeLaPractica({ ...base, esInvitadoDelPortal: false, tipo: 'diagnostico' })).toBe('banco')
  })
  it("da 'generar' sin la variable, sin la 080, sin programa o con un programa sin instituto", () => {
    expect(fuenteDeLaPractica({ ...base, variablePrendida: false })).toBe('generar')
    expect(fuenteDeLaPractica({ ...base, tiene080: false })).toBe('generar')
    expect(fuenteDeLaPractica({ ...base, programaId: null })).toBe('generar')
    expect(fuenteDeLaPractica({ ...base, programaConInstituto: false })).toBe('generar')
  })
  it("da 'generar' con el simulacro, y con el pase vigente de una cuenta", () => {
    expect(fuenteDeLaPractica({ ...base, tipo: 'simulacro' })).toBe('generar')
    expect(fuenteDeLaPractica({ ...base, esInvitadoDelPortal: false, paseVigente: true })).toBe('generar')
  })
})

describe('textoDelRetiro (L12.2 y L31-a)', () => {
  it('arma lo que se guarda, y «otro» exige el texto', () => {
    expect(textoDelRetiro('tema', 'se ignora')).toBe(`Retirada por el admin: ${BANCO_DEL_PROGRAMA.varias.motivos.tema}`)
    expect(textoDelRetiro('otro', '  a mano  ')).toBe('Retirada por el admin: a mano')
    expect(textoDelRetiro('otro', '')).toBeNull()
    expect(textoDelRetiro('otro', 'x'.repeat(MAXIMO_DEL_DETALLE_DE_RETIRO + 1))).toBeNull()
    expect(textoDelRetiro('nada', 'x')).toBeNull()
  })
})

describe('L31-b (C465) · una corta abierta no entra al banco', () => {
  const corta = (question: string) => ({ type: 'short_answer', question, acceptedAnswers: ['azul'], explanation: 'Porque sí.' })

  it.each([
    'Nombrá un ejemplo de roca ígnea.',
    'Mencioná una característica de los anfibios.',
    'Mencioná una.',
    'Citá algún río de la región.',
    'Nombrá alguno de los estados de la materia.',
    '¿Cuál es un ejemplo de energía renovable?',
    'Dá un ejemplo de palabra aguda.',
    'Indicá uno de los poderes del Estado.',
    '¿Cuál es una de las causas de la erosión?',
    '¿Qué es la erosión?',
    '¿Qué es un ecosistema?',
    'En biología, ¿qué significa homeostasis?',
    'Explicá por qué flota el hielo.',
    'Describí el ciclo del agua.',
    'Observá el caso. Justificá tu respuesta.',
    '¿Por qué flota el hielo?',
  ])('frena: «%s»', (q) => {
    expect(motivoDeNoAptaParaElBanco(corta(q))).toBe('corta-abierta')
  })

  it.each([
    '¿En qué año se firmó el tratado ficticio del Sur?',
    '¿Cuál es la capital de Francia?',
    '¿Cómo se llama la capa que rodea la Tierra?',
    'Escribí con una sola palabra cómo se llama el paso de líquido a gas.',
    '¿Qué es el 20 % de 50?',
    'Si alguno de los factores es cero, ¿cuánto vale el producto?',
    '¿Qué es mayor, tres cuartos o dos tercios?',
    '¿Por qué número hay que multiplicar 4 para obtener 12?',
    '¿Qué nombre recibe la ciencia que explica el movimiento?',
    'En el ejemplo de la caída libre, ¿qué fuerza actúa?',
  ])('pasa: «%s»', (q) => {
    expect(motivoDeNoAptaParaElBanco(corta(q))).toBeNull()
  })

  it('solo mira las cortas', () => {
    expect(motivoDeNoAptaParaElBanco({ ...buena, question: '¿Qué es un ecosistema?' })).toBeNull()
  })

  it('un verdadero/falso cuya explicación contradice la clave es «clave»', () => {
    const q = { type: 'true_false', question: 'El hierro es un gas.', correctAnswer: true, explanation: 'Falso. Es un metal.' }
    expect(motivoDeNoAptaParaElBanco(q)).toBe('clave')
  })

  it('el costo sin lotes medidos ya cubre la llamada de cada corta: una, contra las dos que se suponen por pregunta', () => {
    expect(LLAMADAS_DEL_VERIFICADOR_POR_CORTA).toBe(1)
    expect(LLAMADAS_DEL_VERIFICADOR_POR_CORTA).toBeLessThanOrEqual(LLAMADAS_DEL_VERIFICADOR_POR_PREGUNTA)
  })
})
