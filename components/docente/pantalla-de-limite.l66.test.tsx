// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PantallaDeLimite } from './pantalla-de-limite'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cuerpoDeBloqueo } from '@/lib/planes'
import { PLAN } from '@/lib/textos'

/** L66 · El muro del tope de tareas dice cuándo vuelve a poder y qué sigue pudiendo hacer. Datos ficticios. */
const pintar = (vuelveEl: string | null, extra: Partial<Parameters<typeof PantallaDeLimite>[0]> = {}) =>
  render(
    <Dialog open>
      <DialogContent>
        <PantallaDeLimite bloqueo={cuerpoDeBloqueo({ estado: 'gratis', tipo: 'particular', nivel: 0, alumnos: 2, cupo: 2, cupoGratis: 2, cuestionarios: 10, topeCuestionarios: 10, vuelveEl } as never, 'tope_cuestionarios', {})} onVolver={() => {}} {...extra} />
      </DialogContent>
    </Dialog>,
  )

afterEach(cleanup)

describe('PantallaDeLimite · tope de tareas', () => {
  it('con la fecha, la dice en hora de Argentina, y dice qué puede seguir haciendo', () => {
    pintar('2027-01-12T11:07:00.000Z')
    expect(screen.getByText('Desde el 12 de enero a las 08:07, MaestrIA vuelve a armarte una tarea.')).toBeTruthy()
    expect(screen.getByText(PLAN.limite.mientrasTanto)).toBeTruthy()
  })

  it('sin la fecha no promete ninguna', () => {
    pintar(null)
    expect(screen.queryByText(/vuelve a armarte/)).toBeNull()
    expect(screen.getByText(PLAN.limite.mientrasTanto)).toBeTruthy()
  })
})

describe('PantallaDeLimite · el camino del banco con el tope', () => {
  const botonDelBanco = () => screen.queryByRole('link', { name: PLAN.limite.armarConMiBanco })

  it('sin saber que hay preguntas en su banco, ni lo promete ni lo ofrece', () => {
    pintar(null)
    expect(screen.getByText(PLAN.limite.mientrasTanto).textContent).not.toMatch(/banco/)
    expect(botonDelBanco()).toBeNull()
  })

  it('con banco: la frase lo dice, el botón principal lleva a él y «Volver» queda', () => {
    pintar(null, { conBanco: true })
    expect(screen.getByText(PLAN.limite.mientrasTantoConBanco)).toBeTruthy()
    expect(botonDelBanco()?.getAttribute('href')).toBe('/teacher/banco')
    expect(screen.getByRole('button', { name: PLAN.limite.volver })).toBeTruthy()
  })

  it('con las suficientes elegidas, arma con ellas en lugar de mandar al banco', () => {
    const onArmar = vi.fn()
    pintar(null, { conBanco: true, armarConElegidas: { n: 7, onArmar } })
    fireEvent.click(screen.getByRole('button', { name: 'Armar con las 7 que elegiste' }))
    expect(onArmar).toHaveBeenCalled()
    expect(botonDelBanco()).toBeNull()
  })
})

describe('PantallaDeLimite · cuál es el botón principal', () => {
  const conPago = (formas: object) => {
    const bloqueo = cuerpoDeBloqueo({ estado: 'gratis', tipo: 'particular', nivel: 0, alumnos: 2, cupo: 2, cupoGratis: 2, cuestionarios: 10, topeCuestionarios: 10 } as never, 'tope_cuestionarios', {})
    bloqueo.plan.siguiente = { nivel: 1, cupo: 5, mensual: null, pase: null, ...formas } as never
    return bloqueo
  }
  const clase = (el: Element) => el.getAttribute('class') ?? ''
  const mensual = { nivel: 1, monto: 6000, link: 'https://pagos.example/mes' }

  it.each([
    ['el del banco', { conBanco: true }, () => screen.getByRole('link', { name: PLAN.limite.armarConMiBanco })],
    ['el de las elegidas', { armarConElegidas: { n: 5, onArmar: () => {} } }, () => screen.getByRole('button', { name: 'Armar con las 5 que elegiste' })],
  ])('con cómo pagar, %s es secundario y el pago es el principal', (_caso, extra, boton) => {
    pintar(null, { bloqueo: conPago({ mensual }), ...extra })
    expect(clase(boton())).not.toContain('bg-accion ')
    expect(clase(screen.getByRole('link', { name: new RegExp(`^${PLAN.opciones.pagarMensual}`) }))).toContain('bg-accion ')
  })

  it('sin cómo pagar, el del banco es el principal', () => {
    pintar(null, { bloqueo: conPago({}), conBanco: true })
    expect(clase(screen.getByRole('link', { name: PLAN.limite.armarConMiBanco }))).toContain('bg-accion ')
  })
})
