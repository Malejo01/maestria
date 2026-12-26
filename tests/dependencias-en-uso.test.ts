import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * CK6 · Toda dependencia de `package.json` se importa en algún lado.
 *
 * Una dependencia está en uso si algún archivo de código la trae con `from '…'`, `import('…')`, `require('…')`, un
 * `import '…'` a secas, o si un CSS la pide con `@import` / `@plugin`. Sin esta guardia, el próximo `npx shadcn add`
 * vuelve a dejar paquetes que nadie usa (pesan en cada `npm ci` y en `npm audit`).
 */
const RAIZ = join(__dirname, '..')
const CARPETAS = ['app', 'components', 'lib', 'hooks', 'scripts', 'tests', 'e2e', 'content']
const EXTENSIONES = /\.(?:[cm]?[jt]sx?|css)$/
const IGNORADAS = new Set(['node_modules', '.next', '.git'])

/** Dependencias que nadie importa y aun así hacen falta. Cada una con su motivo. */
const EXCEPCIONES: Record<string, string> = {
  typescript: 'lo usan `tsc`, Next y eslint; no se importa desde el código de la app',
  jsdom: 'entorno de los tests con `@vitest-environment jsdom`; vitest lo carga por nombre',
  'eslint-config-next': 'lo pide la configuración de eslint (`eslint.config.mjs`) por nombre de subruta',
  eslint: 'se corre como programa (`npm run lint`); `eslint.config.mjs` solo trae sus configuraciones',
  '@tailwindcss/postcss': 'postcss.config.mjs lo registra por nombre, como clave de `plugins`, sin importarlo',
  postcss: 'par de `@tailwindcss/postcss`, que `postcss.config.mjs` registra',
  tailwindcss: 'lo pide `@tailwindcss/postcss` y `@import "tailwindcss"` en el CSS',
}

function recorrer(dir: string, salida: string[] = []): string[] {
  let nombres: string[]
  try {
    nombres = readdirSync(dir)
  } catch {
    return salida
  }
  for (const nombre of nombres) {
    if (IGNORADAS.has(nombre)) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) recorrer(ruta, salida)
    else if (EXTENSIONES.test(nombre)) salida.push(ruta)
  }
  return salida
}

function archivosAExaminar(): string[] {
  const sueltos = readdirSync(RAIZ)
    .filter((n) => /\.(?:config|setup)\.[cm]?[jt]s$|^proxy\.ts$|^instrumentation.*\.ts$/.test(n))
    .map((n) => join(RAIZ, n))
  return [...CARPETAS.flatMap((c) => recorrer(join(RAIZ, c))), ...sueltos]
}

function escapar(texto: string) {
  return texto.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
}

/** Nombres de paquete sin uso entre `nombres`, dado el texto de todas las fuentes. */
export function sinUso(nombres: string[], fuentes: string): string[] {
  return nombres.filter((nombre) => {
    if (nombre in EXCEPCIONES) return false
    if (nombre.startsWith('@types/')) return false
    const n = escapar(nombre)
    const importa = new RegExp(
      `(?:from\\s*|import\\s*\\(\\s*|require\\s*\\(\\s*|import\\s+|@import\\s+|@plugin\\s+|\\bmock\\s*\\(\\s*)['"]${n}(?:/[^'"]*)?['"]`,
    )
    return !importa.test(fuentes)
  })
}

function paquetes(): string[] {
  const pkg = JSON.parse(leerFuente(join(RAIZ, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  return [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]
}

function todasLasFuentes(): string {
  const propio = join(RAIZ, 'tests', 'dependencias-en-uso.test.ts')
  return archivosAExaminar()
    .filter((f) => f !== propio)
    .map((f) => leerFuente(f, 'utf8'))
    .join('\n')
}

// EQB5.1b · Recorren el repo entero: con la máquina cargada el global de 15 s no alcanza.
const TIEMPO = 120_000

describe('CK6 · dependencias en uso', () => {
  it('cada dependencia de package.json se importa o está en la lista de excepciones', () => {
    const fuera = sinUso(paquetes(), todasLasFuentes())
    expect(fuera, `Sin uso (sacalas con npm uninstall --package-lock-only o sumalas a EXCEPCIONES con motivo): ${fuera.join(', ')}`).toEqual([])
  }, TIEMPO)

  it('las excepciones siguen existiendo en package.json y tienen motivo', () => {
    const todos = new Set(paquetes())
    for (const [nombre, motivo] of Object.entries(EXCEPCIONES)) {
      expect(todos.has(nombre), `${nombre} ya no está en package.json: sacala de EXCEPCIONES`).toBe(true)
      expect(motivo.length).toBeGreaterThan(10)
    }
  })

  it('MUTACIÓN: una dependencia sembrada que nadie importa la pone en rojo', () => {
    // Anotada: si esta prueba pasara con `sinUso` devolviendo [], la guardia no detectaría nada.
    const fuentes = todasLasFuentes()
    expect(sinUso(['recharts', 'sonner'], fuentes)).toEqual(['recharts', 'sonner'])
    expect(sinUso(['react'], fuentes)).toEqual([])
    expect(sinUso(['paquete-inventado-sin-uso'], fuentes)).toEqual(['paquete-inventado-sin-uso'])
  })

  it('MUTACIÓN: reconoce los cuatro modos de importar', () => {
    const muestra = [
      "import x from 'a-uno'",
      "const y = await import('a-dos/sub')",
      "const z = require('a-tres')",
      "@plugin 'a-cuatro';",
      "import 'a-cinco'",
    ].join('\n')
    expect(sinUso(['a-uno', 'a-dos', 'a-tres', 'a-cuatro', 'a-cinco', 'a-seis'], muestra)).toEqual(['a-seis'])
  })
})
