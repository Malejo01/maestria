import { afterEach, describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { firmarCobroConSecreto, secretoDeStaging } from '@/e2e/cobro-firmado'
import { firmarCobro, cobroEsValido } from '@/lib/cobro-del-diagnostico-server'

// L53-r2: con una firma que no es de quien pregunta, el servidor mira además sus invitados reclamados (acá, ninguno).
vi.mock('@/lib/db', () => ({ sql: async () => [] }))

/**
 * CS2 (C146) · Los e2e del diagnóstico recorren el camino real de CQ1 (cobro firmado), no la compatibilidad que vence el 1/1/2027.
 * Y el secreto con que se firma no sale de la función que firma.
 */
const E2E = join(process.cwd(), 'e2e')
const archivos = readdirSync(E2E).filter((f) => f.endsWith('.ts'))
const texto = (f: string) => readFileSync(join(E2E, f), 'utf8')

afterEach(() => vi.unstubAllEnvs())

describe('el cobro firmado del e2e', () => {
  const SECRETO = 'secreto-de-prueba-que-no-debe-salir-9f3a'

  it('es el mismo que firma el servidor y el servidor lo da por válido', async () => {
    vi.stubEnv('AUTH_SECRET', SECRETO)
    const hecho = firmarCobroConSecreto(SECRETO, 'stg-alumna', 42, 1_700_000_000_000)
    expect(hecho).toEqual(await firmarCobro('stg-alumna', 42, 1_700_000_000_000))
    expect(await cobroEsValido('stg-alumna', 42, { ...hecho, emitidoEn: Date.now() })).toBe(false) // la hora va firmada
    const ahora = Date.now()
    expect(await cobroEsValido('stg-alumna', 42, firmarCobroConSecreto(SECRETO, 'stg-alumna', 42, ahora), ahora)).toBe(true)
    expect(await cobroEsValido('otra', 42, firmarCobroConSecreto(SECRETO, 'stg-alumna', 42, ahora), ahora)).toBe(false)
  })

  it('devuelve solo { emitidoEn, firma }: el secreto no viaja en el cuerpo simulado', () => {
    const cuerpo = JSON.stringify({ questions: [], cobro: firmarCobroConSecreto(SECRETO, 'u', 1) })
    expect(Object.keys(firmarCobroConSecreto(SECRETO, 'u', 1)).sort()).toEqual(['emitidoEn', 'firma'])
    expect(cuerpo).not.toContain(SECRETO)
    expect(cuerpo).not.toContain(Buffer.from(SECRETO).toString('base64'))
  })

  it('lee el secreto del texto del .env sin devolver nada más, y el error no copia el archivo', () => {
    expect(secretoDeStaging(`DATABASE_URL=postgres://x\nAUTH_SECRET="${SECRETO}"\n`)).toBe(SECRETO)
    expect(secretoDeStaging(`NEXTAUTH_SECRET=${SECRETO}`)).toBe(SECRETO)
    vi.stubEnv('NODE_ENV', 'production') // no cambia nada: la lectura fija NODE_ENV del servidor de desarrollo de staging
    expect(secretoDeStaging(`export AUTH_SECRET=${SECRETO} # nota`)).toBe(SECRETO)
    expect(secretoDeStaging(`AUTH_SECRET="${SECRETO}" # nota`)).toBe(SECRETO)
    expect(secretoDeStaging(`AUTH_SECRET=${SECRETO}\r\nOTRA=1`)).toBe(SECRETO)
    // Sin ninguno de los dos falla (no cae al de respaldo), y el mensaje no copia el archivo.
    expect(() => secretoDeStaging('DATABASE_URL=postgres://muy-secreta')).toThrow(/Falta AUTH_SECRET/)
    try { secretoDeStaging('DATABASE_URL=postgres://muy-secreta') } catch (e) { expect(String(e)).not.toContain('muy-secreta') }
  })

  it('cobro-firmado.ts no tiene por dónde sacar nada, y el secreto solo se lee desde ayudas.ts', () => {
    const fuente = readFileSync('e2e/cobro-firmado.ts', 'utf8')
    for (const prohibido of [/console\./, /process\.std(out|err)/, /\battach\(/, /writeFile/, /JSON\.stringify/, /throw new Error\(`/]) expect(fuente).not.toMatch(prohibido)
    const importadores = readdirSync('e2e').filter((f) => /\.ts$/.test(f) && f !== 'cobro-firmado.ts' && /secretoDeStaging[\s\S]*from '\.\/cobro-firmado'|from '\.\/cobro-firmado'[\s\S]*secretoDeStaging|import\('\.\/cobro-firmado'\)/.test(readFileSync(join('e2e', f), 'utf8')))
    expect(importadores).toEqual(['ayudas.ts'])
  })
})

describe('guardia: los e2e no vuelven a la compatibilidad de CQ1', () => {
  it('ningún archivo de e2e/ usa cobrarDiagnosticoComoAntes ni anota un cobro viejo a mano', () => {
    for (const f of archivos) {
      const t = texto(f)
      expect(t, f).not.toMatch(/cobrarDiagnosticoComoAntes/)
      expect(t, `${f}: INSERT de un cobro 'diagnostico' en autodidacta_usos`).not.toMatch(/INSERT INTO autodidacta_usos[^`]*'diagnostico'/)
    }
  })

  it('el secreto solo se nombra donde se lee y nada lo imprime ni lo escribe', () => {
    // Los cinco specs del diagnóstico no tocan el secreto: solo piden el cobro por `simularGeneracion` / `cobroDelPedido`.
    for (const f of ['autodidacta.spec.ts', 'autodidacta-pase.spec.ts', 'bi6-agus.spec.ts', 'bn1-sofi.spec.ts', 'ls25-alumno.spec.ts']) {
      expect(texto(f), f).not.toMatch(/AUTH_SECRET|NEXTAUTH_SECRET|firmarCobroConSecreto|secretoDeStaging/)
    }
    for (const f of ['ayudas.ts', 'cobro-firmado.ts']) {
      const t = texto(f)
      expect(t, f).not.toMatch(/console\.\w+\([^)]*(secreto|SECRET)/i)
      expect(t, f).not.toMatch(/writeFile|appendFile|testInfo\.attach|process\.env\.(AUTH|NEXTAUTH)_SECRET\s*=/)
    }
    // `secreto` solo entra a la firma: nunca a un fulfill ni a un throw.
    expect(texto('cobro-firmado.ts')).not.toMatch(/throw new Error\([^)]*\$\{/)
    expect(texto('ayudas.ts')).not.toMatch(/fulfill\([^)]*secreto/i)
  })

  it('los cuatro specs que simulan el diagnóstico ponen el cobro en la respuesta', () => {
    for (const f of ['autodidacta.spec.ts', 'autodidacta-pase.spec.ts']) expect(texto(f), f).toMatch(/simularGeneracion\(page, \{ diagnostico: \{ userId:/)
    for (const f of ['bi6-agus.spec.ts', 'bn1-sofi.spec.ts', 'ls25-alumno.spec.ts']) expect(texto(f), f).toMatch(/cobroDelPedido\(pedido, \{ userId:/)
  })
})
