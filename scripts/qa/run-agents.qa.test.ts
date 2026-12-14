/**
 * Adversarial sobre el CLI de `run-agents.ts` (AJ1/AJ5), en proceso: se fija `process.argv`, se importa el script
 * (que corre solo) y se miran consola, `process.exitCode`, red y disco. Nada toca red ni base.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Budget, BudgetExceededError } from './lib/budget'

const resolveDbTarget = vi.fn()
vi.mock('../lib/db-target', () => ({ resolveDbTarget: (...a: unknown[]) => resolveDbTarget(...a) }))
// No leer .env.local (producción) ni .env.staging.local: las claves son las que pone cada test.
vi.mock('./lib/entorno', async (orig) => ({ ...(await orig<typeof import('./lib/entorno')>()), cargarClavesDeIA: () => {} }))

const CLAVES = ['ANTHROPIC_API_KEY', 'AI_GATEWAY_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'MAESTRIA_QA_MAX_USD']
const argvOriginal = process.argv
const envOriginal: Record<string, string | undefined> = {}
let log: ReturnType<typeof vi.spyOn>
let err: ReturnType<typeof vi.spyOn>
let fetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  for (const k of CLAVES) {
    envOriginal[k] = process.env[k]
    delete process.env[k]
  }
  log = vi.spyOn(console, 'log').mockImplementation(() => {})
  err = vi.spyOn(console, 'error').mockImplementation(() => {})
  fetchSpy = vi.fn(async () => {
    throw new Error('red prohibida en este test')
  })
  vi.stubGlobal('fetch', fetchSpy)
  resolveDbTarget.mockReset()
  vi.resetModules()
  process.exitCode = undefined
})

afterEach(() => {
  process.argv = argvOriginal
  for (const k of CLAVES) {
    if (envOriginal[k] === undefined) delete process.env[k]
    else process.env[k] = envOriginal[k]
  }
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  process.exitCode = undefined
})

const salida = () => [...log.mock.calls, ...err.mock.calls].map((c: unknown[]) => c.join(' ')).join('\n')

/** Corre el CLI con esos argumentos y espera a que termine (el script no exporta su promesa). */
async function correr(...args: string[]): Promise<{ codigo: number; texto: string }> {
  process.argv = ['node', 'run-agents.ts', ...args]
  await import('./run-agents')
  await vi.waitFor(
    () => {
      const t = salida()
      if (!/\[BLOQUEADO\]|Informe:|Volvé con|❌|Techo de gasto|Gasto:/.test(t)) throw new Error('todavía corre')
    },
    { timeout: 20000, interval: 25 }
  )
  return { codigo: Number(process.exitCode ?? 0), texto: salida() }
}

const carpeta = () => mkdtempSync(join(tmpdir(), 'qa-aj-'))

// LS106 · El primer `import('./run-agents')` del archivo es en frío: `./lib/evaluator` trae el SDK de IA (≈7,5 s medidos solo
// con la máquina libre) y el resto de los módulos suma otros segundos; con carga (agentes, el servidor de desarrollo)
// pasaba los 15 s por defecto. Es espera real de importación, no una espera fija: el resto de los tests la tienen en caché.
describe('modo completo sin clave de Claude', { timeout: 60_000 }, () => {
  it('termina en [BLOQUEADO] con código 2 sin tocar red, base ni disco', async () => {
    const dir = carpeta()
    const r = await correr('--env=staging', `--salida=${dir}`)
    expect(r.codigo).toBe(2)
    expect(r.texto).toContain('[BLOQUEADO]')
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(resolveDbTarget).not.toHaveBeenCalled()
    expect(readdirSync(dir)).toEqual([])
    expect(r.texto).not.toMatch(/Calibración|Personas:/)
  })

  it('una clave vacía o con espacios cuenta como ausente', async () => {
    process.env.ANTHROPIC_API_KEY = ''
    process.env.AI_GATEWAY_API_KEY = ''
    const r = await correr('--env=staging')
    expect(r.codigo).toBe(2)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(resolveDbTarget).not.toHaveBeenCalled()
  })

  it('tener sólo la clave de Gemini no habilita el evaluador (nunca cae a Gemini)', async () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'no-es-una-clave'
    const r = await correr('--env=staging')
    expect(r.codigo).toBe(2)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(resolveDbTarget).not.toHaveBeenCalled()
  })

  it('el mensaje no imprime ningún valor de clave', async () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'SECRETO-12345'
    const r = await correr('--env=staging')
    expect(r.texto).not.toContain('SECRETO-12345')
  })
})

describe('validación de argumentos', () => {
  it.each([['--max-usd=0'], ['--max-usd=-1'], ['--max-usd=abc'], ['--cuestionarios=0'], ['--preguntas=1.5']])('%s se rechaza con código 1 antes de gastar', async (arg) => {
    const r = await correr('--simulado', arg)
    expect(r.codigo).toBe(1)
    expect(r.texto).toContain('❌')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('MAESTRIA_QA_MAX_USD inválida se rechaza igual', async () => {
    process.env.MAESTRIA_QA_MAX_USD = 'mucho'
    const r = await correr('--simulado')
    expect(r.codigo).toBe(1)
  })

  it('sin --env=staging y sin --simulado no corre contra la base de producción', async () => {
    const r = await correr('--sin-evaluador')
    expect(r.codigo).toBe(1)
    expect(r.texto).toMatch(/staging/)
    expect(resolveDbTarget).not.toHaveBeenCalled()
  })

  it('una persona inexistente falla con la lista de disponibles', async () => {
    const r = await correr('--simulado', '--persona=no-existe')
    expect(r.codigo).toBe(1)
    expect(r.texto).toMatch(/Persona desconocida/)
  })
})

describe('simulado: la calibración va antes que la evaluación', () => {
  it('imprime la calibración antes de la primera persona y gasta USD 0 sin red', async () => {
    const dir = carpeta()
    const r = await correr('--simulado', '--cuestionarios=1', '--preguntas=2', '--persona=primario-inicial-matematica', `--salida=${dir}`)
    expect(fetchSpy).not.toHaveBeenCalled()
    const iCal = r.texto.indexOf('Calibración (')
    const iPersona = r.texto.indexOf('Alumno de 1')
    expect(iCal).toBeGreaterThan(-1)
    expect(iPersona).toBeGreaterThan(iCal)
    expect(r.texto).toMatch(/USD 0\.0000 gastados/)
    expect(readdirSync(dir).some((f) => f.endsWith('-simulado.md'))).toBe(true)
  })

  it('--sin-evaluador no corre calibración ni pide clave de Claude', async () => {
    resolveDbTarget.mockRejectedValue(new Error('corte para el test: no hay base'))
    const r = await correr('--env=staging', '--sin-evaluador')
    expect(r.texto).not.toContain('[BLOQUEADO]')
    expect(r.texto).not.toContain('Calibración (')
  })
})

describe('exportar a ciegas y volver con hallazgos', () => {
  it('el export no trae defectos esperados, notas ni hallazgos del lint; la vuelta rotula externo y suma el lint', async () => {
    const exportDir = carpeta()
    const exp = await correr('--simulado', `--exportar=${exportDir}`, '--cuestionarios=1', '--preguntas=3', '--persona=primario-inicial-matematica')
    expect(exp.codigo).toBe(0)
    const archivos = readdirSync(exportDir).filter((f) => f.endsWith('.ciego.json'))
    expect(archivos).toEqual(['primario-inicial-matematica.ciego.json'])
    const ruta = join(exportDir, archivos[0])
    const crudo = readFileSync(ruta, 'utf8')
    const json = JSON.parse(crudo)
    // Lo que NO puede estar: la respuesta de la calibración ni lo que ya vio el lint.
    for (const prohibido of ['mustNotFlag', 'expected', 'minSeverity', 'provenance', 'lintFindings', '"source"', 'Hallazgo simulado']) {
      expect(crudo).not.toContain(prohibido)
    }
    expect(json.findings).toEqual([])
    expect(json.summary).toBe('')
    expect(json.preguntas).toHaveLength(3)
    expect(json.materiaDeCadaPregunta).toHaveLength(3)
    expect(fetchSpy).not.toHaveBeenCalled()

    // Ida: el evaluador externo completa una copia.
    json.findings = [
      { dimension: 'adecuacion_nivel', severity: 'major', questionIndex: 1, justification: 'Vocabulario fuera de nivel.' },
      { dimension: 'adecuacion_nivel', severity: 'major', questionIndex: 99, justification: 'Pregunta inexistente.' },
    ]
    json.summary = 'Resumen del externo.'
    writeFileSync(ruta, JSON.stringify(json), 'utf8')

    vi.resetModules()
    log.mockClear()
    err.mockClear()
    const salidaDir = carpeta()
    const imp = await correr(`--importar-hallazgos=${exportDir}`, '--evaluador-externo=revisor-x', `--salida=${salidaDir}`)
    expect(imp.codigo).toBe(0)
    const md = readdirSync(salidaDir).find((f) => f.endsWith('-externo.md'))
    expect(md).toBeDefined()
    const texto = readFileSync(join(salidaDir, md!), 'utf8')
    expect(texto).toContain('externo:revisor-x')
    expect(texto).toContain('Vocabulario fuera de nivel.')
    expect(texto).not.toContain('Pregunta inexistente.')
    const j = JSON.parse(readFileSync(join(salidaDir, md!.replace('.md', '.json')), 'utf8'))
    expect(j).toHaveLength(1)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(existsSync(join(salidaDir, md!))).toBe(true)
  })

  it('importar un archivo roto falla con código 1 y mensaje, sin informe', async () => {
    const dir = carpeta()
    writeFileSync(join(dir, 'roto.json'), JSON.stringify({ persona: 'primario-inicial-matematica', findings: [{ dimension: 'inventada', severity: 'grave', questionIndex: 'x', justification: 1 }] }))
    const salidaDir = carpeta()
    const r = await correr(`--importar-hallazgos=${dir}`, `--salida=${salidaDir}`)
    expect(r.codigo).toBe(1)
    expect(readdirSync(salidaDir)).toEqual([])
  })
})

describe('freno de gasto', () => {
  it('cortar exactamente en el límite no corta; pasarse por un centavo sí, y dice dónde', () => {
    const b = new Budget(1)
    b.add(0.5, 'a')
    b.add(0.5, 'b')
    expect(() => b.add(0.01, 'tercera llamada')).toThrow(BudgetExceededError)
    try {
      new Budget(0.1).add(0.2, 'evaluación de X')
    } catch (e) {
      expect((e as BudgetExceededError).message).toContain('evaluación de X')
      expect((e as BudgetExceededError).spentUsd).toBeCloseTo(0.2)
    }
  })

  it('el total no se pierde por redondeo de punto flotante', () => {
    const b = new Budget(1)
    for (let i = 0; i < 10; i++) b.add(0.1, 'x')
    expect(b.totalUsd).toBe(1)
    expect(() => b.add(0.000001, 'y')).toThrow(BudgetExceededError)
  })
})
