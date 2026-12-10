import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Ninguna clave real en archivos versionados: las de Neon (napi_), las
// contraseñas de Postgres de Neon (npg_), Anthropic (sk-ant-), Google (AIza)
// y Resend (re_). Las claves viven en .env*.local, en Vercel o en variables
// del sistema (NEON_API_KEY para .mcp.json).
const PATRONES: Array<[string, RegExp]> = [
  ['Neon API', /napi_[a-z0-9]{20,}/],
  ['contraseña de Neon', /npg_[A-Za-z0-9]{4,}/],
  ['Anthropic', /sk-ant-[A-Za-z0-9_-]{16,}/],
  ['Google', /AIza[0-9A-Za-z_-]{30,}/],
  ['Resend', /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}/],
  ['connection string con contraseña', /postgres(?:ql)?:\/\/[^:/@\s'"]+:(?!clave-ficticia@|p@|pass@|password@|secreto@)[^@\s'"]{8,}@[^\s'"]*neon\.tech/],
]

function archivosVersionados(): string[] {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && !/\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|zip)$/i.test(f))
}

describe('el repo no tiene secretos', () => {
  it('ningún archivo versionado tiene una clave o una contraseña real', () => {
    const hallazgos: string[] = []
    for (const archivo of archivosVersionados()) {
      let texto: string
      try {
        texto = readFileSync(archivo, 'utf8')
      } catch {
        continue // borrado en el árbol de trabajo
      }
      for (const [nombre, patron] of PATRONES) {
        if (patron.test(texto)) hallazgos.push(`${archivo}: ${nombre}`)
      }
    }
    // Solo el archivo y el tipo: el valor nunca se imprime.
    expect(hallazgos).toEqual([])
    // Recorre todos los archivos versionados: con la máquina cargada (agentes + dev server) pasa los 5 s por defecto.
  }, 30_000)
})
