import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { aptaParaElBanco, claveDeTema, fuenteDeLaPractica, motivoDeNoAptaParaElBanco, temasDelPrograma } from './programas-compartidos-banco'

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
