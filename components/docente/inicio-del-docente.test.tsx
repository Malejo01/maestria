// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { abrirAvisos, publicarSinLeer, reiniciarAlmacenDeAvisos, usePedidosDeApertura } from '@/lib/avisos/almacen'
import { InicioDelDocente } from './inicio-del-docente'
import { INICIO_DOCENTE as T, RESUMEN_LUNES as R } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
// AY1: la tarjeta del lunes depende del día; salvo en su propio test, es un miércoles.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-09T15:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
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
  it('muestra lo urgente en filas con su botón (los accesos pasaron a la primera pantalla, AN3)', async () => {
    avisos(2)
    render(
      <InicioDelDocente
        tareas={[tarea('pending_share'), tarea('saved')]}
        lectura={lectura({ total: 2, filas: [fila('Ana Pérez', false), fila('Luis', true)] }, [{ clave: 'x', frase: 'A Luis le quedan 3 días para la mesa de Física', dias: 3 }])}
        arranque={null}
      />,
    )
    expect(screen.getByText(T.avisos.texto(2))).toBeTruthy()
    expect(screen.getByText('A Luis le quedan 3 días para la mesa de Física')).toBeTruthy()
    expect(screen.getByText(T.sinAprobar.texto(1))).toBeTruthy()
    expect(screen.getByText(T.sinPracticar.uno('Ana'))).toBeTruthy()
  })

  it('con el arranque a la vista no repite sus pasos ni muestra los accesos', async () => {
    avisos(0)
    render(
      <InicioDelDocente tareas={[tarea('pending_share')]} lectura={lectura({ total: 1, filas: [fila('Ana', false)] })} arranque="lista" />,
    )
    expect(screen.queryByText(T.sinAprobar.texto(1))).toBeNull()
  })

  it('BD4 · EQB4.1 · hasta saber qué hay, un esqueleto de alto fijo de «Para hoy» (anunciado), y lo suelta cuando llegan los datos', () => {
    avisos(0)
    const pendiente = { datos: null, fallo: false, leer: async () => {} } as never
    const { container, rerender } = render(<InicioDelDocente tareas={[]} lectura={pendiente} arranque={null} />)
    const reserva = container.querySelector('[data-reserva="para-hoy"]')
    expect(reserva?.className).toContain('h-40')
    expect(screen.getByRole('status').textContent).toContain('Cargando lo de hoy…')
    rerender(<InicioDelDocente tareas={[]} lectura={lectura({ total: 0, filas: [] })} arranque={null} />)
    expect(container.querySelector('[data-reserva="para-hoy"]')).toBeNull()
  })

  it('hasta saber qué muestra el arranque dibuja sólo el esqueleto de «Para hoy»', () => {
    avisos(0)
    const { container } = render(<InicioDelDocente tareas={[]} lectura={lectura({ total: 0, filas: [] })} arranque={undefined} />)
    expect(container.querySelector('[data-reserva="para-hoy"]')).toBeTruthy()
    expect(container.querySelector('[data-urgente]')).toBeNull()
  })
  it('las tareas de la materia de ejemplo (guardadas, no «por aprobar») no cuentan en «sin aprobar»', () => {
    avisos(0)
    // lib/materia-de-ejemplo-server.ts las crea con status 'saved'.
    render(<InicioDelDocente tareas={[tarea('saved'), tarea('saved')]} lectura={lectura({ total: 0, filas: [] })} arranque={null} />)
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
        <InicioDelDocente tareas={[]} lectura={lectura({ total: 0, filas: [] })} arranque={null} />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: T.avisos.etiqueta(3) }))
    expect(pedidos[pedidos.length - 1]).toBe(1)
    expect(fetchMock).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    act(() => abrirAvisos()) // LS136b: avisa a quien escucha (el espía) dentro de act
  })

  it('cada botón dice a qué lleva y «Revisar» va directo a la tarea sin aprobar', () => {
    avisos(0)
    const tareas = [{ id: 7, status: 'pending_share' }, { id: 9, status: 'pending_share' }] as unknown as TeacherQuiz[]
    render(
      <InicioDelDocente
        tareas={tareas}
        lectura={lectura({ total: 0, filas: [] }, [{ clave: 'x', frase: 'A Bruno le quedan 3 días', dias: 3, nombre: 'Bruno' }])}
        arranque={null}
      />,
    )
    const revisar = screen.getByRole('link', { name: T.sinAprobar.etiqueta(2) })
    expect(revisar.textContent).toBe(T.sinAprobar.boton)
    expect(revisar.getAttribute('href')).toBe('/teacher?seccion=tareas&revisar=7')
    expect(screen.getByRole('link', { name: T.examen.etiqueta('Bruno') }).textContent).toBe(T.examen.boton)
  })
})

describe('la tarjeta del lunes (AY1)', () => {
  const filas = [
    { nombre: 'Ana Pérez', alumnoClave: 'alumno-ana', practico: true, activo: true, temaMasFlojo: 'Fracciones: suma', intentos: 1, ejercicios: 5 },
    { nombre: 'Luis', practico: false, activo: false, intentos: 0, ejercicios: 0 },
    { nombre: 'Camila', practico: false, activo: false, todaviaNoEntro: true, intentos: 0, ejercicios: 0 },
  ]
  const datos = (resumen: unknown, examenesDeLaSemana: unknown[] = []) =>
    ({ datos: { resumen, examenes: [], examenesDeLaSemana, ultimaTarea: null, programaPendiente: null }, fallo: false, leer: async () => {} }) as never

  it('el lunes muestra el resumen con un solo botón', () => {
    vi.setSystemTime(new Date('2026-12-07T15:00:00Z'))
    avisos(0)
    render(<InicioDelDocente tareas={[]} lectura={datos({ total: 3, filas }, [{ alumnoClave: 'alumno-ana', dias: 3 }])} arranque={null} />)
    expect(screen.getByText(R.tarjeta.titulo)).toBeTruthy()
    expect(screen.getByText('Ana: le falta fracciones. Rinde en 3 días.')).toBeTruthy()
    expect(screen.getByText('Todavía no entraron: Camila.')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: R.tarjeta.etiqueta })).toHaveLength(1)
  })

  it('cualquier otro día no aparece', () => {
    avisos(0)
    render(<InicioDelDocente tareas={[]} lectura={datos({ total: 3, filas })} arranque={null} />)
    expect(screen.queryByText(R.tarjeta.titulo)).toBeNull()
  })

  it('LS5 · con alguien rindiendo, la primera fila lleva «Ver en vivo» a su tarea', () => {
    avisos(0)
    const l = { datos: { resumen: { total: 1, filas: [fila('Ana', true)] }, examenes: [], ultimaTarea: null, programaPendiente: null, rindiendoAhora: { alumnos: 1, href: '/teacher/grupos/4?pesta%C3%B1a=tareas&tarea=9' } }, fallo: false, leer: async () => {} } as never
    render(<InicioDelDocente tareas={[]} lectura={l} arranque={null} />)
    expect(screen.getByText(T.rindiendo.texto(1))).toBeTruthy()
    expect(screen.getByRole('link', { name: T.rindiendo.etiqueta(1) }).getAttribute('href')).toBe('/teacher/grupos/4?pesta%C3%B1a=tareas&tarea=9')
  })
})

describe('«Para hoy» en el HTML del servidor (EQB8.5)', () => {
  const entregaron = (n: number) => Array.from({ length: n }, (_, i) => ({ nombre: `Alumno ${i}`, practico: false, activo: true, tareasEntregadas: 1, intentos: 1, ejercicios: 0 }))
  const conEntregas = (n: number) =>
    ({ datos: { resumen: { total: 24, filas: entregaron(n) }, examenes: [], ultimaTarea: null, programaPendiente: null, entregasPorTarea: [{ tareaId: 5, titulo: 'EQB Tarea 1', entregaron: n, total: 24 }] }, fallo: false, leer: async () => {} }) as never

  it('EQB9.5 · el botón va debajo del texto a 390 (columna) y al lado desde sm, igual en el servidor', async () => {
    const { renderToString } = await import('react-dom/server')
    const html = renderToString(<InicioDelDocente tareas={[]} lectura={conEntregas(3)} arranque={undefined} />)
    expect(html).toMatch(/class="[^"]*flex-col[^"]*sm:flex-row[^"]*"[^>]*data-urgente="entregaron"/)
  })

  it('con la semana leída y dos o más entregas, el HTML del servidor trae la tarjeta aunque el arranque no haya informado', async () => {
    const { renderToString } = await import('react-dom/server')
    const html = renderToString(<InicioDelDocente tareas={[]} lectura={conEntregas(3)} arranque={undefined} />)
    expect(html).toContain('data-inicio-docente')
    expect(html).toContain('data-urgente="entregaron"')
    expect(html).not.toContain('data-reserva="para-hoy"')
  })

  it('con una sola entrega sigue esperando al arranque (no dibuja una fila que después podría desaparecer)', async () => {
    const { renderToString } = await import('react-dom/server')
    const html = renderToString(<InicioDelDocente tareas={[]} lectura={conEntregas(1)} arranque={undefined} />)
    expect(html).toContain('data-reserva="para-hoy"')
    expect(html).not.toContain('data-urgente="entregaron"')
  })

  it('hidrata sobre ese HTML sin avisos de desajuste', async () => {
    const { renderToString } = await import('react-dom/server')
    const { hydrateRoot } = await import('react-dom/client')
    const aviso = vi.spyOn(console, 'error').mockImplementation(() => {})
    const contenedor = document.createElement('div')
    contenedor.innerHTML = renderToString(<InicioDelDocente tareas={[]} lectura={conEntregas(3)} arranque={undefined} />)
    document.body.appendChild(contenedor)
    await act(async () => {
      hydrateRoot(contenedor, <InicioDelDocente tareas={[]} lectura={conEntregas(3)} arranque={undefined} />)
    })
    const avisos = aviso.mock.calls.map((c) => String(c[0]))
    aviso.mockRestore()
    contenedor.remove()
    expect(avisos.filter((m) => /hydrat|did not match/i.test(m))).toEqual([])
  })
})

describe('InicioDelDocente · EQC8.2', () => {
  it('la tarea vencida sin entregar llega a «Para hoy»', () => {
    avisos(0)
    const vencidas = [{ id: 7, grupoId: 4, titulo: 'Fracciones', venceEl: '2026-12-07T23:00:00.000Z', faltan: 2 }]
    const datos = { datos: { resumen: { total: 2, filas: [] }, examenes: [], ultimaTarea: null, programaPendiente: null, vencidas }, fallo: false, leer: async () => {} } as never
    render(<InicioDelDocente tareas={[]} lectura={datos} arranque={null} />)
    expect(screen.getByText('2 no entregaron «Fracciones», que venció el lunes.')).toBeTruthy()
  })
})

describe('C494 · un lunes, las entregas aparecen una sola vez', () => {
  const curso = { grupoId: 4, nombre: '3.º B', materia: 'Matemática', tarea: { id: 7, titulo: 'Fracciones', materia: 'Matemática', temas: [], codigo: 'ABC', hasta: null }, entregaron: 1, noEntregaron: 2 }
  const datos = {
    datos: {
      resumen: { total: 3, filas: [{ nombre: 'Ana', practico: true, activo: true, intentos: 1, ejercicios: 5, tareasEntregadas: 1 }] },
      cursos: [curso],
      entregasPorTarea: [{ id: 7, titulo: 'Fracciones', entregaron: 1, de: 3, grupoId: 4 }],
      examenes: [],
      ultimaTarea: null,
      programaPendiente: null,
    },
    fallo: false,
    leer: async () => {},
  } as never

  it('el lunes las dice el resumen y «Para hoy» no', () => {
    vi.setSystemTime(new Date('2026-12-07T15:00:00Z'))
    avisos(0)
    render(<InicioDelDocente tareas={[]} lectura={datos} arranque={null} />)
    expect(screen.getByText(R.curso('3.º B', 1, 2))).toBeTruthy()
    expect(document.querySelector('[data-urgente="entregaron"]')).toBeNull()
  })

  it('otro día la dice «Para hoy»', () => {
    avisos(0)
    render(<InicioDelDocente tareas={[]} lectura={datos} arranque={null} />)
    expect(document.querySelector('[data-urgente="entregaron"]')).toBeTruthy()
  })
})

describe('InicioDelDocente · C502', () => {
  const cerradas = [{ id: 7, grupoId: 4, titulo: 'Fracciones', grupo: '3.º B', modalidad: null, venceEl: '2026-12-06T23:00:00.000Z', porLaMitad: 3, repaso: { materiaId: 3, claves: ['12:0'], temas: [] } }]
  const datos = (cursos: unknown[] = []) =>
    ({ datos: { resumen: { total: 2, filas: [] }, examenes: [], ultimaTarea: null, programaPendiente: null, cerradas, cursos }, fallo: false, leer: async () => {} }) as never

  it('la tarea cerrada llega a «Para hoy» con su botón', () => {
    avisos(0)
    render(<InicioDelDocente tareas={[]} lectura={datos()} arranque={null} />)
    expect(screen.getByText(T.cerro.texto(3, 'Fracciones'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T.cerro.etiqueta('Fracciones') }).getAttribute('href')).toContain('origen=repaso')
  })

  it('un lunes, con la tarea en el resumen, no se repite', () => {
    vi.setSystemTime(new Date('2026-12-07T15:00:00Z'))
    avisos(0)
    const curso = { grupoId: 4, nombre: '3.º B', materia: 'Matemática', tarea: { id: 7, titulo: 'Fracciones', materia: 'Matemática', temas: [], codigo: 'ABC234', hasta: null }, entregaron: 1, noEntregaron: 1, faltan: ['Beto'] }
    render(<InicioDelDocente tareas={[]} lectura={datos([curso])} arranque={null} />)
    expect(screen.getByText(R.tarjeta.titulo)).toBeTruthy()
    expect(screen.queryByText(T.cerro.texto(3, 'Fracciones'))).toBeNull()
  })
})
