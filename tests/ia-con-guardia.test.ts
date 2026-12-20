/**
 * LS347 · Toda llamada al modelo pasa por `guardAiCall` (cupo, tope de gasto y fila en `ai_usage_log`, con cierre en éxito
 * y en error). Un archivo nuevo que llame al SDK de IA tiene que:
 *  - ser una ruta que use la guardia ella misma, o
 *  - ser un helper de lib/ listado acá con las rutas que lo llaman (cada una tiene que usar la guardia), o
 *  - figurar en EXCEPCIONES con el motivo.
 * Los clientes del SDK (`@ai-sdk/*`, `@anthropic-ai/sdk`) solo se crean en lib/modelos-ia.ts. Los scripts de QA (scripts/qa)
 * están afuera a propósito: se corren a mano, con tope propio y sin usuarios.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')

/** ¿Importa del SDK una función que llama al modelo? (los `import type` no cuentan). */
export function llamaAlModelo(fuente: string): boolean {
  for (const m of fuente.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s+from\s+['"]ai['"]/g)) {
    if (/\b(generateObject|generateText|streamText|streamObject|embed|embedMany)\b/.test(m[1].replace(/\btype\s+\w+/g, ''))) return true
  }
  return false
}

/** ¿Importa un cliente de un proveedor de IA? */
export function creaClienteDeIa(fuente: string): boolean {
  return /from\s+['"](@ai-sdk\/[\w-]+|@anthropic-ai\/sdk|@google\/genai|@google\/generative-ai|openai)['"]/.test(fuente.replace(/import\s+type\b[^\n]*\n/g, ''))
}

/** Helpers de lib/ que llaman al modelo -> las rutas (o archivos) que los usan y tienen que tener la guardia. */
const HELPERS: Record<string, string[]> = {
  'lib/como-hago-ia.ts': ['app/api/ayuda/como-hago/route.ts'],
  'lib/corregir-respuesta-corta.ts': ['app/api/quiz/grade-short-answer/route.ts'],
  'lib/corregir-tipos-server.ts': ['app/api/teacher/quizzes/[id]/corregir-tipos/route.ts'],
  'lib/dividir-parrafo-server.ts': ['app/api/teacher/programs/[id]/separar-tema/route.ts', 'app/api/teacher/programs/extract/route.ts'],
  'lib/ensayo-ia.ts': ['app/api/teacher/correcciones/[answerId]/sugerir/route.ts', 'app/api/teacher/ensayos/rubrica/route.ts'],
  'lib/extraer-preguntas-server.ts': ['app/api/teacher/banco/examen-viejo/leer/route.ts'],
  'lib/leer-programa-ia.ts': ['app/api/curriculum/parse-program/route.ts', 'lib/programas-compartidos-lectura-server.ts'],
  'lib/pista-ia.ts': ['app/api/quiz/pista/route.ts'],
  'lib/quiz-generation.ts': [
    'app/api/generate-quiz/route.ts',
    'app/api/teacher/diagnosticos/[id]/cuestionarios/route.ts',
    'app/api/teacher/grupos/[id]/reparto/[repartoId]/generar/route.ts',
    'app/api/teacher/quizzes/[id]/regenerate-question/route.ts',
  ],
  'lib/trabajo-practico-ia.ts': ['app/api/autodidacta/[id]/trabajo-practico/route.ts'],
  'lib/verificar-pregunta.ts': ['app/api/teacher/banco/examen-viejo/aceptar/route.ts', 'app/api/teacher/quizzes/[id]/regenerate-question/route.ts'],
}

/** Archivos que llaman al modelo (o crean un cliente) sin guardia propia, con el motivo. */
const EXCEPCIONES: Record<string, string> = {
  'lib/modelos-ia.ts': 'único lugar que crea los clientes de los proveedores; no llama al modelo: devuelve el modelo a quien ya pasó por la guardia',
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = path.join(dir, n)
    if (statSync(r).isDirectory()) return n === 'node_modules' || n === '.next' ? [] : archivos(r)
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [r] : []
  })
}

const FUENTES = ['lib', 'app', 'components'].flatMap((c) => archivos(path.join(RAIZ, c))).map((r) => ({
  rel: path.relative(RAIZ, r).split(path.sep).join('/'),
  texto: readFileSync(r, 'utf8'),
}))
const leer = (rel: string) => FUENTES.find((f) => f.rel === rel)?.texto ?? null
/** Usa la guardia: la llama, o la recibe como dependencia (fuera de la línea del import). */
const conGuardia = (texto: string | null) => texto !== null && /\bguardAiCall\b/.test(texto.replace(/^import[^\n]*\n/gm, ''))

describe('LS347 · autotest de los detectores', () => {
  it('detecta una llamada real y no un import de tipos', () => {
    expect(llamaAlModelo(`import { generateObject } from 'ai'`)).toBe(true)
    expect(llamaAlModelo(`import { streamText, type X } from "ai"`)).toBe(true)
    expect(llamaAlModelo(`import type { LanguageModel } from 'ai'`)).toBe(false)
    expect(llamaAlModelo(`import { type LanguageModel } from 'ai'`)).toBe(false)
    expect(llamaAlModelo(`import { generateObject } from './ai'`)).toBe(false)
  })
  it('detecta un cliente de proveedor', () => {
    expect(creaClienteDeIa(`import { createAnthropic } from '@ai-sdk/anthropic'`)).toBe(true)
    expect(creaClienteDeIa(`import Anthropic from '@anthropic-ai/sdk'`)).toBe(true)
    expect(creaClienteDeIa(`import { algo } from '@/lib/ai-guard'`)).toBe(false)
  })
})

describe('LS347 · toda llamada al modelo pasa por la guardia', () => {
  const llaman = FUENTES.filter((f) => llamaAlModelo(f.texto))

  it('una ruta que llama al modelo usa guardAiCall', () => {
    const sinGuardia = llaman.filter((f) => /\/route\.ts$/.test(f.rel) && !conGuardia(f.texto) && !(f.rel in EXCEPCIONES)).map((f) => f.rel)
    expect(sinGuardia).toEqual([])
  })

  it('un archivo de lib/ que llama al modelo está en HELPERS (o usa la guardia, o es una excepción)', () => {
    const sueltos = llaman
      .filter((f) => f.rel.startsWith('lib/') && !(f.rel in HELPERS) && !(f.rel in EXCEPCIONES) && !conGuardia(f.texto))
      .map((f) => f.rel)
    expect(sueltos).toEqual([])
  })

  it('ninguna página ni componente llama al modelo', () => {
    expect(llaman.filter((f) => !/\/route\.ts$/.test(f.rel) && !f.rel.startsWith('lib/')).map((f) => f.rel)).toEqual([])
  })

  it('cada helper listado sigue llamando al modelo, y sus rutas existen y usan la guardia', () => {
    const problemas: string[] = []
    for (const [helper, rutas] of Object.entries(HELPERS)) {
      const texto = leer(helper)
      if (texto === null || !llamaAlModelo(texto)) problemas.push(`${helper}: ya no llama al modelo (sacalo de HELPERS)`)
      for (const ruta of rutas) if (!conGuardia(leer(ruta))) problemas.push(`${helper}: ${ruta} no existe o no usa guardAiCall`)
    }
    expect(problemas).toEqual([])
  })

  it('cada helper listado lo importa al menos una de sus rutas', () => {
    const sinUso = Object.entries(HELPERS)
      .filter(([helper, rutas]) => {
        const base = helper.replace(/^lib\//, '').replace(/\.ts$/, '')
        return !rutas.some((r) => new RegExp(`['"]@/lib/${base}['"]`).test(leer(r) ?? ''))
      })
      .map(([h]) => h)
    expect(sinUso).toEqual([])
  })

  it('los clientes de proveedores solo se crean donde dice EXCEPCIONES', () => {
    const otros = FUENTES.filter((f) => creaClienteDeIa(f.texto) && !(f.rel in EXCEPCIONES)).map((f) => f.rel)
    expect(otros).toEqual([])
  })

  it('cada excepción sigue existiendo', () => {
    expect(Object.keys(EXCEPCIONES).filter((rel) => leer(rel) === null)).toEqual([])
  })
})
