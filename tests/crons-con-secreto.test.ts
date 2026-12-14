import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'

/**
 * LS375 · Cada cron de vercel.json existe, entra solo con el secreto (comparación de largo fijo, `pedidoAutorizado`) y
 * ninguna ruta de cron compara el encabezado con `===` o `!==`. Un cron nuevo que no cumpla rompe acá.
 */
const RAIZ = join(__dirname, '..')
const crons = (JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8')) as { crons: { path: string; schedule: string }[] }).crons

describe('LS375 · los cron de vercel.json', () => {
  it.each(crons.map((c) => [c.path] as const))('%s existe, es GET y autoriza con pedidoAutorizado', (ruta) => {
    const archivo = join(RAIZ, 'app', ...ruta.split('/').filter(Boolean), 'route.ts')
    expect(existsSync(archivo), archivo).toBe(true)
    const fuente = leerFuente(archivo)
    expect(fuente).toMatch(/export async function GET\b/)
    expect(fuente).toMatch(/pedidoAutorizado\(/)
    expect(fuente).toMatch(/export const maxDuration\s*=\s*\d+/)
  })

  it('ninguna ruta compara el secreto a mano (`authorization` con === o !==)', () => {
    const malas: string[] = []
    const rutas = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? rutas(join(dir, e.name)) : e.name === 'route.ts' ? [join(dir, e.name)] : []))
    for (const f of rutas(join(RAIZ, 'app', 'api'))) {
      const fuente = leerFuente(f)
      if (/CRON_SECRET|RESPALDO_SECRETO/.test(fuente) && /(authHeader|authorization)[^\n]*[!=]==/.test(fuente.replace(/\/\/.*$/gm, ''))) malas.push(f)
    }
    expect(malas).toEqual([])
  })
})
