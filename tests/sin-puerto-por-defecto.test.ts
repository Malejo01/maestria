import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { baseExplicita, levantaServidor, MENSAJE_FALTA_BASE } from '../e2e/base-regla'

/**
 * CJ1 · Ningún e2e ni script apunta a :3000 si no se lo pide. :3000 puede tener IA real:
 * la dirección se pide siempre, explícita, y la lección escrita no alcanza; lo impide el código.
 */
const RAIZ = join(__dirname, '..')

// Archivos con una dirección por defecto a propósito (con el motivo).
const EXCEPCIONES: Record<string, string> = {}

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) {
      if (nombre === 'node_modules') continue
      salida.push(...archivos(ruta))
    } else if (/\.(ts|tsx|mjs|js)$/.test(nombre) && !/\.test\.(ts|tsx)$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Líneas de código (sin comentarios de línea ni de bloque), con su número. */
function codigo(texto: string): { n: number; linea: string }[] {
  const lineas = texto.split(/\r?\n/)
  const salida: { n: number; linea: string }[] = []
  let enBloque = false
  lineas.forEach((l, i) => {
    let resto = l
    let limpio = ''
    while (resto.length) {
      if (enBloque) {
        const fin = resto.indexOf('*/')
        if (fin < 0) { resto = ''; break }
        resto = resto.slice(fin + 2)
        enBloque = false
      } else {
        const ini = resto.indexOf('/*')
        const lin = resto.indexOf('//')
        if (lin >= 0 && (ini < 0 || lin < ini) && !/https?:$/.test(resto.slice(0, lin))) { limpio += resto.slice(0, lin); resto = ''; break }
        if (ini < 0) { limpio += resto; resto = ''; break }
        limpio += resto.slice(0, ini)
        resto = resto.slice(ini + 2)
        enBloque = true
      }
    }
    salida.push({ n: i + 1, linea: limpio })
  })
  return salida
}

const MALOS: [RegExp, string][] = [
  [/\?\?\s*['"`]https?:\/\/localhost:\d+/, 'valor por defecto con `?? \'http://localhost:…\'`'],
  [/\|\|\s*['"`]https?:\/\/localhost:\d+/, 'valor por defecto con `|| \'http://localhost:…\'`'],
  [/opcion\([^)]*,\s*['"`]https?:\/\/localhost:\d+/, 'opcion(…, \'http://localhost:…\') con dirección por defecto'],
  // Cualquier :3000 en código (comillas, backticks, con ruta, 127.0.0.1 o [::1]); los comentarios no cuentan.
  [/(localhost|127\.0\.0\.1|\[::1\]):3000(?!\d)/, 'la dirección :3000 escrita en código'],
]

describe('CJ1 · ninguna dirección por defecto en e2e/, scripts/ ni playwright.config.ts', () => {
  const todos = [
    ...archivos(join(RAIZ, 'e2e')),
    ...archivos(join(RAIZ, 'scripts')),
    join(RAIZ, 'playwright.config.ts'),
  ]

  it('revisa archivos (la guardia no está vacía)', () => {
    expect(todos.length).toBeGreaterThan(50)
  })

  it('no hay valor por defecto ni literal :3000 fuera de comentarios', () => {
    const hallazgos: string[] = []
    for (const ruta of todos) {
      const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
      if (EXCEPCIONES[rel]) continue
      for (const { n, linea } of codigo(readFileSync(ruta, 'utf8'))) {
        for (const [re, que] of MALOS) {
          if (!re.test(linea)) continue
          // Únicas excepciones, en base-regla.ts: la comparación del webServer (:3000 escrito a mano) y el mensaje que explica cómo pedirlo.
          if (rel === 'e2e/base-regla.ts' && (/BASE_QUE_LEVANTA_SERVIDOR\s*=/.test(linea) || /^\s*':3000 solo si lo escribís vos/.test(linea))) continue
          hallazgos.push(`${rel}:${n} ${que}: ${linea.trim()}`)
        }
      }
    }
    expect(hallazgos).toEqual([])
  })

  it('las excepciones existen y llevan motivo', () => {
    for (const [rel, motivo] of Object.entries(EXCEPCIONES)) {
      expect(motivo.length).toBeGreaterThan(10)
      expect(() => statSync(join(RAIZ, rel))).not.toThrow()
    }
  })

  it('ningún spec lee E2E_BASE por su cuenta: todos usan e2e/base.ts', () => {
    const sueltos = todos
      .map((r) => relative(RAIZ, r).replace(/\\/g, '/'))
      .filter((rel) => rel.startsWith('e2e/') && !EXCEPCIONES[rel] && rel !== 'e2e/base-regla.ts')
      .filter((rel) => codigo(readFileSync(join(RAIZ, rel), 'utf8')).some(({ linea }) => /process\.env\.E2E_BASE/.test(linea)))
    expect(sueltos).toEqual([])
  })
})

describe('CJ1 · regla de la dirección', () => {
  it('sin E2E_BASE corta con el mensaje claro', () => {
    expect(() => baseExplicita({})).toThrow(MENSAJE_FALTA_BASE)
    expect(() => baseExplicita({ E2E_BASE: '  ' })).toThrow(/Falta E2E_BASE/)
    expect(MENSAJE_FALTA_BASE).toContain(':3100')
    expect(MENSAJE_FALTA_BASE).toContain('loop6')
  })

  it('con una dirección, la devuelve sin barra final', () => {
    expect(baseExplicita({ E2E_BASE: 'http://localhost:3100/' })).toBe('http://localhost:3100')
  })

  it('solo :3000 escrito a mano levanta el servidor', () => {
    expect(levantaServidor('http://localhost:3000')).toBe(true)
    expect(levantaServidor('http://localhost:3000/')).toBe(true)
    expect(levantaServidor('http://localhost:3100')).toBe(false)
    expect(levantaServidor('https://staging.ejemplo.test')).toBe(false)
  })
})

describe('CJ1 · playwright.config.ts leído, sin contactar ningún servidor', () => {
  const original = process.env.E2E_BASE
  afterEach(() => {
    if (original === undefined) delete process.env.E2E_BASE
    else process.env.E2E_BASE = original
    vi.resetModules()
  })

  async function cargar(base?: string) {
    if (base === undefined) delete process.env.E2E_BASE
    else process.env.E2E_BASE = base
    vi.resetModules()
    return (await import('../playwright.config')).default
  }

  it('sin E2E_BASE lanza el mensaje y no define nada', async () => {
    await expect(cargar()).rejects.toThrow(/Falta E2E_BASE/)
  })

  it('con :3100 usa esa baseURL y no hay webServer', async () => {
    const c = await cargar('http://localhost:3100')
    expect(c.use?.baseURL).toBe('http://localhost:3100')
    expect(c.webServer).toBeUndefined()
  })

  it('con :3000 escrito a mano el webServer queda como siempre', async () => {
    const c = await cargar('http://localhost:3000')
    expect(c.use?.baseURL).toBe('http://localhost:3000')
    expect(c.webServer).toMatchObject({ command: 'npm run dev:staging', url: 'http://localhost:3000', reuseExistingServer: true })
  })
})
