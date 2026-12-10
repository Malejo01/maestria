// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { MENSAJES_WHATSAPP } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/1',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('./en-vivo', () => ({ EnVivo: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PlanillaDeTarea · «Contarle cómo le fue» (BM2b)', () => {
  it('abre el diálogo editable con los aciertos y la materia de la tarea, sin abrir WhatsApp', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tarea: { id: 5, titulo: 'Matemática · tarea del 10/12', materia: 'Matemática' },
            alumnos: [
              { memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: true, intentos: 1, mejor: 5, promedio: 5, ultimo: '2026-12-10T12:00:00.000Z', aciertos: { correctas: 5, total: 10 } },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Matemática · tarea del 10/12" mensaje={{ tarea: 'Matemática · tarea del 10/12', hasta: null, link: 'https://x/aula/ABC' }} />)
    const boton = await screen.findByRole('button', { name: new RegExp(MENSAJES_WHATSAPP.botones.contarComoLeFue) })
    expect(document.querySelector('a[href*="wa.me"]')).toBeNull()
    await userEvent.setup().click(boton)
    const campo = screen.getByLabelText(MENSAJES_WHATSAPP.dialogo.mensaje) as HTMLTextAreaElement
    expect(campo.value).toContain('acertaste 5 de 10')
    expect(campo.value).toContain('Matemática')
    expect(campo.value).toContain('Hola Lucía')
  })
})

describe('PlanillaDeTarea · LS95b · sesión vencida', () => {
  const responder = (estado: number, cuerpo: unknown) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado })))

  it('un 500 muestra «Reintentar» (control)', async () => {
    olvidarLecturas()
    responder(500, { error: 'Se cayó' })
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" mensaje={{ tarea: 'Tarea', hasta: null, link: 'https://x/aula/ABC' }} />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    olvidarLecturas()
    responder(401, { error: 'sesion_vencida' })
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" mensaje={{ tarea: 'Tarea', hasta: null, link: 'https://x/aula/ABC' }} />)
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
  })
})
