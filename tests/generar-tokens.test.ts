/** BS3 · `app/tokens.css` y su copia en design-reference salen de `tokens.json`: lo mismo que `npm run tokens:check`. */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('generador de tokens', () => {
  it('node scripts/generar-tokens.mjs --check: los dos CSS están al día con tokens.json', () => {
    const r = spawnSync(process.execPath, [join(__dirname, '..', 'scripts', 'generar-tokens.mjs'), '--check'], { encoding: 'utf8' })
    expect(r.stderr + r.stdout).toContain('tokens.css al día')
    expect(r.status).toBe(0)
  })
})
