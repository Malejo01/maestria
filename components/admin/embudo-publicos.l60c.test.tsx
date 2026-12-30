// @vitest-environment jsdom
/** L60-4 · Las tablas de cohortes de los dos públicos: solo conteos. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PASOS_AUTODIDACTA } from '@/lib/embudo-publicos'
import { EMBUDO_PUBLICOS as T } from '@/lib/textos'
import { EmbudoDePublico } from './embudo-publicos'

afterEach(cleanup)

const persona = { id: 'id-secreto', registro: '2026-12-08T15:00:00Z', canal: null, pasos: { registro: true, diagnostico: true, dosPracticas: false, pase: false } }

describe('EmbudoDePublico', () => {
  it('muestra el total y la cohorte, con el % sobre los registrados, sin ids', () => {
    const { container } = render(<EmbudoDePublico publico="autodidacta" pasos={PASOS_AUTODIDACTA} personas={[persona, { ...persona, id: 'otro', pasos: { ...persona.pasos, diagnostico: false } }]} />)
    expect(container.querySelector('[data-total] [data-paso="registro"]')!.textContent).toBe('2')
    expect(container.querySelector('[data-cohorte] [data-paso="diagnostico"]')!.textContent).toBe('1 (50 %)')
    expect(container.textContent).toContain(T.publicos.autodidacta.titulo)
    expect(container.textContent).not.toContain('id-secreto')
  })

  it('sin nadie, lo dice', () => {
    const { container } = render(<EmbudoDePublico publico="curso" pasos={['registro', 'curso']} personas={[]} />)
    expect(container.textContent).toContain(T.vacio)
  })
})
