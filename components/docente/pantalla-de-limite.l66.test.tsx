// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PantallaDeLimite } from './pantalla-de-limite'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cuerpoDeBloqueo } from '@/lib/planes'
import { PLAN } from '@/lib/textos'

/** L66 · El muro del tope de tareas dice cuándo vuelve a poder y qué sigue pudiendo hacer. Datos ficticios. */
const pintar = (vuelveEl: string | null) =>
  render(
    <Dialog open>
      <DialogContent>
        <PantallaDeLimite bloqueo={cuerpoDeBloqueo({ estado: 'gratis', tipo: 'particular', nivel: 0, alumnos: 2, cupo: 2, cupoGratis: 2, cuestionarios: 10, topeCuestionarios: 10, vuelveEl } as never, 'tope_cuestionarios', {})} onVolver={() => {}} />
      </DialogContent>
    </Dialog>,
  )

afterEach(cleanup)

describe('PantallaDeLimite · tope de tareas', () => {
  it('con la fecha, la dice en hora de Argentina, y dice qué puede seguir haciendo', () => {
    pintar('2027-01-12T11:07:00.000Z')
    expect(screen.getByText(PLAN.limite.vuelveEl('12 de enero', '08:07'))).toBeTruthy()
    expect(screen.getByText(PLAN.limite.mientrasTanto)).toBeTruthy()
  })

  it('sin la fecha no promete ninguna', () => {
    pintar(null)
    expect(screen.queryByText(/Podés armar otra desde/)).toBeNull()
    expect(screen.getByText(PLAN.limite.mientrasTanto)).toBeTruthy()
  })
})
