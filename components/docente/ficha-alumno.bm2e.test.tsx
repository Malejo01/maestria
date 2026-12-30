// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { FICHA_ALUMNO } from '@/lib/textos'
import { FichaAlumno } from './ficha-alumno'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
// LS136 · Las lecturas del montaje (GET) quedan colgadas: contestar `{}` después de la última aserción movía el estado fuera de act
// (33 avisos) y además no es la forma de lo que devuelve el servidor. Lo que escribe (PATCH/POST) sí contesta.
vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => (init?.method && init.method !== 'GET' ? Promise.resolve(new Response('{}', { status: 200 })) : new Promise<Response>(() => {}))))
afterEach(cleanup)

const tema = (nombre: string, correctas: number, calificadas: number, estado: 'flojo' | 'dominado' | 'sin_datos') => ({ tema: nombre, correctas, calificadas, estado })
const intento = (id: number, tarea: string | null, dia: number) => ({
  id, tarea, tareaId: tarea ? 1 : null, materia: 'Física', temas: ['Fuerza'], correctas: 1, calificadas: 2, sinCalificar: 0,
  completadoEl: `2026-12-0${dia}T10:00:00.000Z`, deTarea: Boolean(tarea), diagnostico: false, asignacionId: tarea ? 5 : null, pistas: null, erradasALaVista: 1,
})

const inicial = {
  ficha: {
    userId: 'alu-1', nombre: 'Alumna de Prueba', contexto: '', sinCuenta: false, materias: [{ id: 31, nombre: 'Física' }],
    ultimaVez: '2026-12-07T10:00:00.000Z',
    temas: [tema('Fuerza', 1, 6, 'flojo'), tema('Energía', 2, 2, 'sin_datos'), tema('Calor', 6, 6, 'sin_datos'), tema('Óptica', 0, 0, 'sin_datos')],
    intentos: [intento(3, 'Tarea de Física', 5), intento(2, 'Tarea de Física', 4), intento(1, 'Tarea de Física', 3)],
    errores: [], grupoParaMarcar: 3, tareaPendiente: null,
    poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
    temaQueMejoro: null,
  },
  hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z',
} as unknown as FichaInicial

describe('BM2e · la ficha sin muro', () => {
  it('los temas sin datos van plegados y se abren con «Ver los 3 temas sin datos»', () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect(screen.queryByText('Energía')).toBeNull()
    expect(within(document.querySelector('[data-temas-de-la-ficha]') as HTMLElement).getByText('Fuerza')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver los 3 temas sin datos' }))
    expect(screen.getByText('Energía')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ocultar los 3 temas sin datos' })).toBeTruthy()
  })

  it('EQH3 · si ninguno tiene datos suficientes, la lista arranca abierta y se puede plegar', () => {
    const pocos = { ...inicial, ficha: { ...inicial.ficha, temas: [tema('Energía', 2, 4, 'sin_datos'), tema('Calor', 3, 4, 'sin_datos')] } } as unknown as FichaInicial
    render(<FichaAlumno userId="alu-1" inicial={pocos} />)
    expect(document.querySelectorAll('[data-temas-sin-datos] > li')).toHaveLength(2)
    // EQI5: respondieron algo: «Pocos datos», no «Sin datos».
    expect(screen.getAllByText(FICHA_ALUMNO.temas.pocosDatos).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar los 2 temas sin datos' }))
    expect(document.querySelector('[data-temas-sin-datos]')).toBeNull()
  })

  it('LS171 · «Ver los 3 temas sin datos» va antes de la lista de temas con datos, pegado al título', () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    const boton = screen.getByRole('button', { name: 'Ver los 3 temas sin datos' })
    const lista = document.querySelector('[data-temas-de-la-ficha]') as HTMLElement
    expect(boton.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('con menos respuestas que el mínimo se lee «Sin datos» y ningún porcentaje', () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver los 3 temas sin datos' }))
    const fila = screen.getByText('Energía').closest('li') as HTMLElement
    expect(fila.textContent).not.toMatch(/0 %|de 2 bien/)
    // Con datos suficientes para opinar (6 de 6, aunque falten para dominado) el número sí se muestra.
    expect((screen.getByText('Calor').closest('li') as HTMLElement).textContent).toContain('6 de 6 bien')
  })

  it('«Lo que hizo» es una fila por tarea, con «3 intentos», y «Ver todo» abre cada intento', () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    const tabla = screen.getByRole('table')
    expect(within(tabla).getAllByRole('row')).toHaveLength(2) // encabezado + 1
    expect(within(tabla).getByText('3 intentos')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver todo (3 intentos)' }))
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Ver una fila por tarea' })).toBeTruthy()
  })
})

describe('LS170 · «Lo que hizo» a 390 px', () => {
  it('la columna Temas se oculta en el celular y la tarea dice «N temas»; en escritorio la columna sigue', () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    const tabla = screen.getByRole('table')
    const encabezado = within(tabla).getByRole('columnheader', { name: 'Temas' })
    expect(encabezado.className).toContain('hidden')
    expect(encabezado.className).toContain('sm:table-cell')
    const enCelular = tabla.querySelector('[data-temas-en-celular]')
    expect(enCelular?.textContent).toBe('1 tema')
    expect(enCelular?.className).toContain('sm:hidden')
  })
})

describe('LS122 · «Guardado» del contexto se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del texto y el texto entra en el mismo nodo', async () => {
    render(<FichaAlumno userId="alu-1" inicial={{ ...inicial, pedagogica: { disponible: false, materias: [] } } as unknown as FichaInicial} />)
    const campo = screen.getByLabelText(FICHA_ALUMNO.contexto.etiqueta)
    const region = campo.closest('form')!.querySelector('[role="status"]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // jsdom no aplica CSS: la clase es lo único que distingue «se oculta sin salir del árbol» de `empty:hidden`.
    expect(region.className).toContain('empty:sr-only')
    expect(region.className).not.toContain('empty:hidden')
    expect(region.textContent).toBe('')
    fireEvent.change(campo, { target: { value: 'Análisis I' } })
    fireEvent.click(screen.getByRole('button', { name: FICHA_ALUMNO.contexto.guardar }))
    await waitFor(() => expect(region.textContent).toBe(FICHA_ALUMNO.contexto.guardado))
    expect(campo.closest('form')!.querySelector('[role="status"]')).toBe(region)
  })
})

describe('LS412 · si no se pudo guardar el contexto, el campo lo dice', () => {
  it('aria-invalid + aria-describedby al mensaje, que sigue en la región viva', async () => {
    const original = fetch
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    try {
      render(<FichaAlumno userId="alu-1" inicial={{ ...inicial, pedagogica: { disponible: false, materias: [] } } as unknown as FichaInicial} />)
      const campo = screen.getByLabelText(FICHA_ALUMNO.contexto.etiqueta)
      expect(campo.getAttribute('aria-invalid')).toBeNull()
      fireEvent.change(campo, { target: { value: 'Análisis I' } })
      fireEvent.click(screen.getByRole('button', { name: FICHA_ALUMNO.contexto.guardar }))
      await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
      const mensaje = document.getElementById(campo.getAttribute('aria-describedby') ?? '')
      expect(mensaje?.textContent).toBe(FICHA_ALUMNO.contexto.fallo)
      expect(mensaje?.getAttribute('role')).toBe('status')
      fireEvent.change(campo, { target: { value: 'Análisis II' } })
      expect(campo.getAttribute('aria-invalid')).toBeNull()
    } finally {
      vi.stubGlobal('fetch', original)
    }
  })
})

describe('CE2 · «Empieza flojo» y el enlace a armar con contexto', () => {
  const conEmpieza = {
    ...inicial,
    ficha: {
      ...inicial.ficha,
      userId: 'alu-9',
      temas: [tema('Fuerza', 1, 6, 'flojo'), tema('Energía', 0, 2, 'sin_datos'), tema('Calor', 6, 6, 'sin_datos'), tema('Óptica', 0, 0, 'sin_datos')],
    },
  } as unknown as FichaInicial

  it('un tema con 0 de 2 sale en la lista (no plegado en «sin datos») con «Empieza flojo · 0 de 2 bien»', () => {
    render(<FichaAlumno userId="alu-9" inicial={conEmpieza} />)
    const lista = document.querySelector('[data-temas-de-la-ficha]') as HTMLElement
    const fila = within(lista).getByText('Energía').closest('li') as HTMLElement
    expect(fila.textContent).toContain('Empieza flojo · 0 de 2 bien')
    // Quedan 2 temas realmente sin datos.
    expect(screen.getByRole('button', { name: 'Ver los 2 temas sin datos' })).toBeTruthy()
  })

  it('«Armarle una tarea nueva» lleva el alumno y los temas flojos y los que empiezan flojo', () => {
    render(<FichaAlumno userId="alu-9" inicial={conEmpieza} />)
    const href = screen.getAllByRole('link', { name: 'Armarle una tarea nueva' })[0].getAttribute('href') as string
    const url = new URL(href, 'http://x')
    expect(url.searchParams.get('materia')).toBe('31')
    expect(url.searchParams.get('alumno')).toBe('alu-9')
    expect(url.searchParams.getAll('temas')).toEqual(['Fuerza', 'Energía'])
  })
})

describe('CE5 · las filas de «Lo que hizo» abren las respuestas', () => {
  it('la tarea es un enlace a la revisión filtrada por este alumno y esa tarea; la práctica libre no', () => {
    const conPractica = {
      ...inicial,
      ficha: { ...inicial.ficha, intentos: [intento(4, null, 6), intento(3, 'Tarea de Física', 5)] },
    } as unknown as FichaInicial
    render(<FichaAlumno userId="alu-1" inicial={conPractica} />)
    const enlaces = document.querySelectorAll('a[data-ver-respuestas]')
    expect(enlaces).toHaveLength(1)
    expect(enlaces[0].getAttribute('href')).toBe('/teacher/correcciones?alumno=alu-1&tarea=5')
    expect(enlaces[0].getAttribute('aria-label')).toBe('Ver las respuestas en Tarea de Física')
    // C561: 44 px de alto para tocarlo.
    expect(enlaces[0].className.split(' ')).toContain('min-h-11')
  })
})

describe('L27 · C444 · «Ver lo que erró» en «Lo que hizo»', () => {
  const con = (cambios: Record<string, unknown>) => ({ ...inicial, ficha: { ...inicial.ficha, intentos: [{ ...intento(3, 'Tarea de Física', 5), ...cambios }] } }) as unknown as FichaInicial
  const link = () => screen.queryByRole('link', { name: FICHA_ALUMNO.planilla.verLoQueErro.etiqueta('Tarea de Física') })

  it('si el único error es de un tipo que la sección no muestra (corta, larga, de Moodle), no hay link', () => {
    // 1 de 2 bien, pero la consulta no contó ninguna errada a la vista.
    render(<FichaAlumno userId="alu-1" inicial={con({ erradasALaVista: 0 })} />)
    expect(link()).toBeNull()
  })

  it('con erradas y asignación, va a la revisión de este alumno en esa tarea, a «Lo que erró»', () => {
    render(<FichaAlumno userId="alu-1" inicial={con({})} />)
    const enlace = link() as HTMLElement
    expect(enlace.textContent).toBe('Ver lo que erró')
    expect(enlace.getAttribute('href')).toBe(`${urlDeRevisionDelAlumno('alu-1', 5)}#lo-que-erro`)
    expect(enlace.className).toContain('min-h-11')
  })

  it.each([
    ['sin erradas', { correctas: 2, erradasALaVista: 0 }],
    ['sin asignación', { asignacionId: null }],
    ['diagnóstico', { diagnostico: true }],
  ])('%s: no aparece', (_caso, cambios) => {
    render(<FichaAlumno userId="alu-1" inicial={con(cambios)} />)
    expect(link()).toBeNull()
    expect(screen.queryByText('Ver lo que erró')).toBeNull()
  })
})
