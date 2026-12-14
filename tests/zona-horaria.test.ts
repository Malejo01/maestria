import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS350 · Vercel corre en UTC y quien usa la app está en Argentina (UTC-3): de las 21 a las 24 el día
 * del servidor es el siguiente. Las fechas que se muestran o deciden «hoy» van con la zona de Argentina
 * (`lib/fecha-ar`), no con la del servidor ni la del navegador (que además rompe la hidratación).
 */
const RAIZ = path.resolve(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

/** Fechas de solo día armadas a mediodía local (`T12:00:00`): dan el mismo día en cualquier zona. */
const A_MEDIODIA = /new Date\(`\$\{[\w.]+\}T12:00:00`\)\.toLocaleDateString\('es-AR'\)/

/** Revisados a mano: el primero es un mediodía local (`T12:00:00`); el segundo lleva `timeZone` en las líneas siguientes. */
const REVISADOS: Record<string, RegExp> = {
  'lib/autodidacta.ts': /weekday: 'short'/,
  'lib/avisos-de-reporte.ts': /new Intl\.DateTimeFormat\('es-AR', \{$/,
}

function llamadasSinZona(codigo: string): string[] {
  const malas: string[] = []
  for (const linea of codigo.split('\n')) {
    if (!/\.toLocale(?:Date|Time)?String\(|Intl\.DateTimeFormat\(/.test(linea)) continue
    if (/timeZone/.test(linea) || A_MEDIODIA.test(linea)) continue
    // Números y moneda: `toLocaleString` con opciones numéricas o sin fecha no es una fecha.
    if (/\.toLocaleString\(/.test(linea) && !/dateStyle|timeStyle|hour|day|month/.test(linea)) continue
    malas.push(linea.trim())
  }
  return malas
}

describe('zona horaria (LS350)', () => {
  it('ninguna fecha de la app se formatea sin zona', () => {
    const culpables: string[] = []
    for (const dir of ['app', 'components', 'lib', 'hooks']) {
      for (const f of archivos(path.join(RAIZ, dir))) {
        const rel = path.relative(RAIZ, f).replace(/\\/g, '/')
        for (const l of llamadasSinZona(readFileSync(f, 'utf8'))) {
          if (REVISADOS[rel]?.test(l)) continue
          culpables.push(`${rel}: ${l.slice(0, 110)}`)
        }
      }
    }
    expect(culpables).toEqual([])
  })

  it('el chequeo distingue una fecha sin zona de una con zona, un número y un mediodía local', () => {
    expect(llamadasSinZona("new Date(x).toLocaleDateString('es-AR')")).toHaveLength(1)
    expect(llamadasSinZona("new Date(x).toLocaleDateString('es-AR', { timeZone: ZONA_AR })")).toHaveLength(0)
    expect(llamadasSinZona("(1234.5).toLocaleString('es-AR', { maximumFractionDigits: 0 })")).toHaveLength(0)
    expect(llamadasSinZona("new Date(`${m.fecha}T12:00:00`).toLocaleDateString('es-AR')")).toHaveLength(0)
    expect(llamadasSinZona("d.toLocaleString('es-AR', { dateStyle: 'short' })")).toHaveLength(1)
  })
})
