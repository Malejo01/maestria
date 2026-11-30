// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { abrirAvisos, publicarSinLeer, reiniciarAlmacenDeAvisos, usePedidosDeApertura } from '@/lib/avisos/almacen'
import { InicioDelDocente } from './inicio-del-docente'
import { INICIO_DOCENTE as T } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
afterEach(() => {
  cleanup()
  reiniciarAlmacenDeAvisos()
})

const tarea = (status: string) => ({ id: 1, status }) as unknown as TeacherQuiz
const fila = (nombre: string, practico: boolean) => ({ nombre, practico })
const lectura = (resumen: unknown, examenes: unknown[] = []) =>
  ({ datos: { resumen, examenes, ultimaTarea: null, programaPendiente: null }, fallo: false, leer: async () => {} }) as never

/** La campanita publica el conteo; acá se simula (el inicio no pide avisos por su cuenta). */
function avisos(n: number) {
  act(() => publicarSinLeer(n))
}

describe('InicioDelDocente (AG3)', () => {
  it('muestra lo urgente en filas con su botón y los accesos', async () => {
    avisos(2)
    render(
      <InicioDelDocente
        tareas={[tarea('pending_share'), tarea('saved')]}
        lectura={lectura({ total: 2, filas: [fila('Ana Pérez', false), fila('Luis', true)] }, [{ clave: 'x', frase: 'A Luis le quedan 3 días para la mesa de Física', dias: 3 }])}
        arranque={null}
        alAgregarAlumno={() => {}}
      />,
    )
    expect(screen.getByText(T.avisos.texto(2))).toBeTruthy()
    expect(screen.getByText('A Luis le quedan 3 días para la mesa de Física')).toBeTruthy()
    expect(screen.getByText(T.sinAprobar.texto(1))).toBeTruthy()
    expect(screen.getByText(T.sinPracticar.uno('Ana'))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.accesos.agregarAlumno })).toBeTruthy()
    expect(screen.getByRole('link', { name: T.accesos.misMaterias }).getAttribute('href')).toBe('/teacher?seccion=materias')
  })

  it('con el arranque a la vista no repite sus pasos ni muestra los accesos', async () => {
    avisos(0)
    render(
      <InicioDelDocente tareas={[tarea('pending_share')]} lectura={lectura({ total: 1, filas: [fila('Ana', false)] })} arranque="lista" alAgregarAlumno={() => {}} />,
    )
    expect(screen.queryByText(T.sinAprobar.texto(1))).toBeNull()
    expect(screen.queryByRole('button', { name: T.accesos.agregarAlumno })).toBeNull()
  })

  it('hasta saber qué muestra el arranque no dibuja nada', () => {
    avisos(0)
    const { container } = render(<InicioDelDocente tareas={[]} lectura={lectura({ total: 0, filas: [] })} arranque={undefined} alAgregarAlumno={() => {}} />)
    expect(container.textContent).toBe('')
  })
  it('las tareas de la materia de ejemplo (guardadas, no «por aprobar») no cuentan en «sin aprobar»', () => {
    avisos(0)
    // lib/materia-de-ejemplo-server.ts las crea con status 'saved'.
    render(<InicioDelDocente tareas={[tarea('saved'), tarea('saved')]} lectura={lectura({ total: 0, filas: [] })} arranque={null} alAgregarAlumno={() => {}} />)
    expect(screen.queryByText(/sin aprobar/)).toBeNull()
  })

  it('«Ver avisos» le pide a la campanita que se abra, sin pedir avisos por su cuenta', () => {
    avisos(3)
    const pedidos: number[] = []
    function Espia() {
      pedidos.push(usePedidosDeApertura())
      return null
    }
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(
      <>
        <Espia />
        <InicioDelDocente tareas={[]} lectura={lectura({ total: 0, filas: [] })} arranque={null} alAgregarAlumno={() => {}} />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: T.avisos.etiqueta(3) }))
    expect(pedidos[pedidos.length - 1]).toBe(1)
    expect(fetchMock).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    abrirAvisos()
  })

  it('cada botón dice a qué lleva y «Revisar» va directo a la tarea sin aprobar', () => {
    avisos(0)
    const tareas = [{ id: 7, status: 'pending_share' }, { id: 9, status: 'pending_share' }] as unknown as TeacherQuiz[]
    render(
      <InicioDelDocente
        tareas={tareas}
        lectura={lectura({ total: 0, filas: [] }, [{ clave: 'x', frase: 'A Bruno le quedan 3 días', dias: 3, nombre: 'Bruno' }])}
        arranque={null}
        alAgregarAlumno={() => {}}
      />,
    )
    const revisar = screen.getByRole('link', { name: T.sinAprobar.etiqueta(2) })
    expect(revisar.textContent).toBe(T.sinAprobar.boton)
    expect(revisar.getAttribute('href')).toBe('/teacher?seccion=tareas&revisar=7')
    expect(screen.getByRole('link', { name: T.examen.etiqueta('Bruno') }).textContent).toBe(T.examen.boton)
  })
})
