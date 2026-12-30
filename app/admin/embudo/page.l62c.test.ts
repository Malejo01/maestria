/** ux69 · El link «Docentes por paso» del índice lleva a un cuadro con ese título. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const pagina = readFileSync('app/admin/embudo/page.tsx', 'utf8')

describe('cuadro de pasos', () => {
  it('el ancla es su h2, con el texto del índice, y la sección se llama así', () => {
    expect(pagina).toMatch(/<h2 id="embudo-pasos"[^>]*>\{T\.indice\.pasos\}<\/h2>/)
    expect(pagina).toContain('<section aria-labelledby="embudo-pasos"')
    expect(pagina).not.toContain('<ol id="embudo-pasos"')
  })
})
