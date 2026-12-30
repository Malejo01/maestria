// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import { PantallaDeLimite, textosDelLimite } from './pantalla-de-limite'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cuerpoDeBloqueo, MENSAJE_CON_UN_PLAN, MENSAJE_SIN_CURSOS, type MotivoDeBloqueo } from '@/lib/planes'

/** C597 · Cada motivo del 402 dice lo suyo: solo el cupo de alumnos cuenta alumnos en el título. */
const cuerpo = (motivo: MotivoDeBloqueo) =>
  cuerpoDeBloqueo({ estado: 'activo', tipo: 'aula', nivel: 1, alumnos: 3, cupo: 35, cupoGratis: 2, cuestionarios: 10, topeCuestionarios: 10 } as never, motivo, {})

const TITULOS: Record<MotivoDeBloqueo, string> = {
  vencido: 'Tu plan venció',
  sin_cupo: 'Tenés 3 de 35 alumnos',
  tope_cuestionarios: textosDelLimite(cuerpo('tope_cuestionarios')).titulo,
  sin_cursos: 'Para abrir otro curso',
  solo_particular: 'No viene con el plan Aula',
  con_un_plan: 'Viene con un plan pago',
}

afterEach(cleanup)

describe('textosDelLimite, por motivo', () => {
  it.each(Object.entries(TITULOS))('%s', (motivo, titulo) => {
    const textos = textosDelLimite(cuerpo(motivo as MotivoDeBloqueo))
    expect(textos.titulo).toBe(titulo)
    if (motivo !== 'sin_cupo') expect(`${textos.titulo} ${textos.detalle}`).not.toMatch(/de 35 alumnos|Para sumar a uno más/)
  })

  it.each([['sin_cursos', MENSAJE_SIN_CURSOS], ['con_un_plan', MENSAJE_CON_UN_PLAN]] as const)('%s: el detalle es el texto del servidor', (motivo, texto) => {
    expect(textosDelLimite(cuerpo(motivo)).detalle).toBe(texto)
  })

  it.each(['sin_cursos', 'con_un_plan'] as const)('%s: sin barra de cupo', (motivo) => {
    render(<Dialog open><DialogContent><PantallaDeLimite bloqueo={cuerpo(motivo)} onVolver={() => {}} /></DialogContent></Dialog>)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('sin_cursos: no ofrece bloques de alumnos', () => {
    render(<Dialog open><DialogContent><PantallaDeLimite bloqueo={cuerpo('sin_cursos')} onVolver={() => {}} /></DialogContent></Dialog>)
    expect(document.body.textContent).not.toMatch(/bloque|alumnos|\$/)
    expect(screen.getByRole('button', { name: 'Volver' })).toBeTruthy()
  })
})
