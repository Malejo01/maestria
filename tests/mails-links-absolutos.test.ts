import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * LS374 · Los links de un mail tienen que ser absolutos (un mail no tiene «el sitio» de fondo: `/teacher` solo no abre nada).
 * Todo `urlDelBoton` que arma una ruta de lib/ sale de `urlDelSitio()` (o de `sitio`, que es eso mismo) o de un link de WhatsApp.
 */
const LIB = join(__dirname, '..', 'lib')

function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(join(dir, e.name)) : e.name.endsWith('.ts') && !e.name.includes('.test.') ? [join(dir, e.name)] : []))
}

describe('LS374 · los links de los mails son absolutos', () => {
  const usos = archivos(LIB).flatMap((f) =>
    readFileSync(f, 'utf8')
      .split(/\r?\n/)
      .flatMap((linea, i) => [...linea.matchAll(/urlDelBoton:\s*(.+)$/g)].map((m) => ({ f, n: i + 1, valor: m[1].trim() }))),
  )

  it('hay al menos un uso (la prueba no pasa en vacío)', () => {
    expect(usos.length).toBeGreaterThan(5)
  })

  it.each(usos.filter((u) => !/^string\b/.test(u.valor)).map((u) => [`${u.f.split(/[\\/]lib[\\/]/)[1]}:${u.n}`, u.valor] as const))('%s: «%s» parte del sitio', (_donde, valor) => {
    expect(valor).toMatch(/^(?:`\$\{(?:sitio|urlDelSitio\(\))\}|mensaje \? linkDeWhatsApp\(mensaje\) : `\$\{sitio\}|linkDeWhatsApp\()/)
  })

  it('los de las plantillas sin ruta propia (parámetro de armarMailDeAlerta) se los pasa quien llama con el sitio', () => {
    const llamador = readFileSync(join(LIB, 'gasto-ia-alerta-server.ts'), 'utf8')
    expect(llamador).toMatch(/armarMailDeAlerta\([^)]*(urlDelSitio|sitio)/)
  })
})
