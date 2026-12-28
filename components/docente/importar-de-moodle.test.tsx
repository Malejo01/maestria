// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ImportarDeMoodle } from './importar-de-moodle'
import { IMPORTAR_MOODLE as T } from '@/lib/textos'

const XML = `<?xml version="1.0"?><quiz><question type="truefalse"><name><text>Suma</text></name><questiontext format="html"><text>&lt;p&gt;2 + 2 es 4.&lt;/p&gt;</text></questiontext><answer fraction="100"><text>true</text></answer><answer fraction="0"><text>false</text></answer></question></quiz>`

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url === '/api/teacher/programs') return json({ programs: [{ id: 7, subjectName: 'A' }, { id: 8, subjectName: 'B' }] })
      if (url === '/api/teacher/banco/guardadas') return json({ disponible: true })
      if (url === '/api/teacher/banco/importar') {
        const cuerpo = JSON.parse(String(init?.body)) as { preguntas: { numero: number; nombre: string; tipo: string }[] }
        return json({ items: cuerpo.preguntas.map((p) => ({ numero: p.numero, nombre: p.nombre, tipo: p.tipo, estado: 'nueva' })), guardadas: 0 })
      }
      return json({})
    }),
  )
})
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

describe('ImportarDeMoodle al banco (BB5)', () => {
  it('sin materia elegida, «Guardar» queda apagado con la nota; con materia, se prende', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    const boton = (await screen.findByRole('button', { name: T.banco.guardar(1) })) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(screen.getByText(T.banco.elegirLaMateria)).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
    await waitFor(() => expect((screen.getByRole('button', { name: T.banco.guardar(1) }) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText(T.banco.elegirLaMateria)).toBeNull()
  })
})

describe('ImportarDeMoodle · LS124c · «Revisando…» y el resumen del banco son una sola región', () => {
  it('el resumen entra en el mismo nodo que mostraba «Revisando…»', async () => {
    let soltar: () => void = () => {}
    const compuerta = new Promise<void>((r) => { soltar = r })
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
      if (u === '/api/teacher/banco/importar') await compuerta
      return base(u, i)
    }))
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    const revisando = await screen.findByText(T.banco.revisando)
    expect(revisando.getAttribute('role')).toBe('status')
    soltar()
    await waitFor(() => expect(screen.queryByText(T.banco.revisando)).toBeNull())
    const resumen = container.querySelector('[data-vista-banco] > [role="status"]')
    expect(resumen).toBe(revisando)
    expect(resumen?.textContent).toBe(T.banco.resumen(1, 0, 0))
  })
})

describe('ImportarDeMoodle · LS118b2 · la región de «leyendo» no mueve el espaciado', () => {
  it('vive en un contenedor flex con gap, no en uno con space-y', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    const region = screen.getAllByRole('status').find((r) => r.parentElement?.className && r.parentElement.contains(container.querySelector('select'))) as HTMLElement
    expect(region).toBeTruthy()
    expect(region!.className).toContain('empty:sr-only')
    expect(region!.parentElement?.className).not.toMatch(/space-y/)
    expect(region!.parentElement?.className).toMatch(/flex-col/)
  })
})

describe('ImportarDeMoodle · LS118b · la región viva existe antes del «listo»', () => {
  it('la región de «listo» está desde el primer render, vacía, y el resultado entra en ese mismo nodo', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    const regiones = () => screen.getAllByRole('status').filter((r) => r.className.includes('empty:sr-only'))
    const region = regiones()[0]
    expect(region.textContent).toBe('')
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    await screen.findByRole('button', { name: T.banco.guardar(1) })
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
    await waitFor(() => expect((screen.getByRole('button', { name: T.banco.guardar(1) }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: T.banco.guardar(1) }))
    await waitFor(() => expect(container.querySelector('[data-importado-banco]')).toBeTruthy())
    // EQD7.2 (revisión) · El paso que sigue hacia mandar.
    expect(screen.getByRole('link', { name: T.banco.armar }).getAttribute('href')).toBe('/teacher/banco')
    expect(regiones()[0]).toBe(region)
    expect(region.contains(container.querySelector('[data-importado-banco]'))).toBe(true)
  })
})

describe('ImportarDeMoodle · LS273b · el tope de preguntas por tarea', () => {
  const pregunta = XML.match(/<question[\s\S]*?<\/question>/)![0]
  const archivoCon = (n: number) =>
    new File([`<?xml version="1.0"?><quiz>${pregunta.repeat(n)}</quiz>`], 'q.xml', { type: 'application/xml' })
  const posts = () => (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit?][] } }).mock.calls.filter(([u, i]) => u === '/api/teacher/quizzes' && i?.method === 'POST')

  async function elegir(n: number) {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [archivoCon(n)] } })
    await screen.findByRole('combobox', { name: T.materia })
    fireEvent.click(await screen.findByRole('radio', { name: new RegExp(T.destino.cuestionario) }))
    await screen.findByRole('button', { name: T.guardar(n) })
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
  }

  it('más de 100 preguntas: avisa cuántas trae y no manda nada', async () => {
    await elegir(101)
    fireEvent.click(screen.getByRole('button', { name: T.guardar(101) }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.demasiadas(101, 100))
    expect(posts()).toHaveLength(0)
  })

  it('un 400 de tope del servidor muestra su texto, no el genérico', async () => {
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
      if (u === '/api/teacher/quizzes' && i?.method === 'POST') {
        return new Response(JSON.stringify({ error: 'Un cuestionario lleva hasta 100 preguntas.', codigo: 'tope' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
      }
      return base(u, i)
    }))
    await elegir(2)
    fireEvent.click(screen.getByRole('button', { name: T.guardar(2) }))
    expect((await screen.findByRole('alert')).textContent).toBe('Un cuestionario lleva hasta 100 preguntas.')
  })
})

describe('ImportarDeMoodle · LS452 · Enter en el título de la tarea guarda', () => {
  it('con la materia elegida, Enter en el título manda la tarea una sola vez; sin materia no manda nada', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    fireEvent.click(await screen.findByRole('radio', { name: new RegExp(T.destino.cuestionario) }))
    const titulo = (await screen.findByLabelText(T.tituloDelCuestionario)) as HTMLInputElement
    const llamadas = () => (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls.filter(([u]) => u === '/api/teacher/quizzes').length
    // Sin materia: Enter no hace nada.
    fireEvent.submit(titulo.closest('form') as HTMLFormElement)
    expect(llamadas()).toBe(0)
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
    fireEvent.submit(titulo.closest('form') as HTMLFormElement)
    await waitFor(() => expect(llamadas()).toBe(1))
  })
})

describe('EQD7.2 · importar sin materias y mandar al terminar', () => {
  const contestar = (programs: unknown[]) => {
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (u === '/api/teacher/programs') return json({ programs })
      if (u === '/api/teacher/quizzes' && i?.method === 'POST') return json({ quiz: { id: 42 } })
      return base(u, i)
    }))
  }

  it('sin ninguna materia lo dice y lleva a crearla', async () => {
    contestar([])
    render(<ImportarDeMoodle />)
    expect(await screen.findByText(T.sinMaterias)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.crearMateria }).getAttribute('href')).toBe('/teacher?seccion=materias&crear=materia&despues=importar')
    // Sin materia no se elige un archivo que se va a perder.
    expect(document.querySelector('input[type=file]')).toBeNull()
  })

  it('al terminar ofrece «Mandar la tarea» con la que se creó', async () => {
    contestar([{ id: 7, subjectName: 'A' }])
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'A' })
    expect(screen.queryByText(T.sinMaterias)).toBeNull()
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    fireEvent.click(await screen.findByRole('radio', { name: new RegExp(T.destino.cuestionario) }))
    fireEvent.click(await screen.findByRole('button', { name: T.guardar(1) }))
    expect((await screen.findByRole('link', { name: T.mandarLaTarea })).getAttribute('href')).toBe('/teacher?seccion=tareas&mandar=42')
  })
})

describe('ImportarDeMoodle · L17-d · el nombre por defecto lleva la materia y la fecha argentina', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  const abrir = async () => {
    // 2/3 a las 01:30 UTC: en Argentina todavía es 1/3.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-02T01:30:00Z'))
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    fireEvent.click(await screen.findByRole('radio', { name: new RegExp(T.destino.cuestionario) }))
    return (await screen.findByLabelText(T.tituloDelCuestionario)) as HTMLInputElement
  }
  const elegir = (id: string) => fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: id } })
  const tituloMandado = () => {
    const llamadas = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    return (JSON.parse(String(llamadas.find(([u]) => u === '/api/teacher/quizzes')?.[1].body)) as { title: string }).title
  }

  it('sigue a la materia elegida y se manda así', async () => {
    const titulo = await abrir()
    expect(titulo.value).toBe('Importadas de Moodle · 1/3')
    elegir('8')
    expect(titulo.value).toBe('Importadas de Moodle · B · 1/3')
    elegir('7')
    expect(titulo.value).toBe('Importadas de Moodle · A · 1/3')
    fireEvent.submit(titulo.closest('form') as HTMLFormElement)
    await waitFor(() => expect(tituloMandado()).toBe('Importadas de Moodle · A · 1/3'))
  })

  it('lo que escribió la docente no se pisa al cambiar de materia', async () => {
    const titulo = await abrir()
    fireEvent.change(titulo, { target: { value: 'Repaso de marzo' } })
    elegir('8')
    expect(titulo.value).toBe('Repaso de marzo')
  })

  it('si lo borra, se manda el de por defecto', async () => {
    const titulo = await abrir()
    elegir('8')
    fireEvent.change(titulo, { target: { value: '' } })
    expect(titulo.value).toBe('')
    fireEvent.submit(titulo.closest('form') as HTMLFormElement)
    await waitFor(() => expect(tituloMandado()).toBe('Importadas de Moodle · B · 1/3'))
  })
})
