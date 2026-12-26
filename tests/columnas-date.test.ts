import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS361 · Una columna DATE (`fecha_examen`, `pase_hasta`, `semana`…) se lee con `fechaDeColumna`
 * (`lib/fecha-de-columna`), no con `new Date(...)` ni `toISOString().slice(0, 10)`: pasan por la zona
 * del proceso y en una zona con signo contrario al del driver corren un día.
 */
const RAIZ = path.resolve(__dirname, '..')
const COLUMNAS = /\b(fecha_examen|pase_hasta|fechaExamen)\b/

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

function lecturasPorLaZona(codigo: string): string[] {
  return codigo
    .split('\n')
    .filter((l) => COLUMNAS.test(l) && (/new Date\([^)]*(fecha_examen|pase_hasta)/.test(l) || /(fecha_examen|pase_hasta)[^\n]*toISOString\(\)/.test(l)))
    .map((l) => l.trim())
}

// EQB5.1b · Recorren el repo entero: con la máquina cargada el global de 15 s no alcanza.
const TIEMPO = 120_000

describe('columnas DATE (LS361)', () => {
  it('ninguna columna DATE se lee con new Date(...) ni toISOString()', () => {
    const culpables: string[] = []
    for (const dir of ['app', 'lib', 'components']) {
      for (const f of archivos(path.join(RAIZ, dir))) {
        for (const l of lecturasPorLaZona(readFileSync(f, 'utf8'))) culpables.push(`${path.relative(RAIZ, f).replace(/\\/g, '/')}: ${l.slice(0, 110)}`)
      }
    }
    expect(culpables).toEqual([])
  }, TIEMPO)

  it('el chequeo detecta la lectura por la zona y deja pasar la del helper', () => {
    expect(lecturasPorLaZona('const d = new Date(String(f.fecha_examen)).toISOString().slice(0, 10)')).toHaveLength(1)
    expect(lecturasPorLaZona('const d = f.fecha_examen.toISOString().slice(0, 10)')).toHaveLength(1)
    expect(lecturasPorLaZona('const d = fechaDeColumna(f.fecha_examen)')).toHaveLength(0)
  })
})
