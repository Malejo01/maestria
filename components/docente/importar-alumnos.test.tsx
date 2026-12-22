// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ImportarAlumnos } from './importar-alumnos'
import { IMPORTAR_ALUMNOS, vocabularioDe } from '@/lib/textos'

const pedidos: { url: string; init?: RequestInit }[] = []
let lectura: Record<string, unknown>
let respuestaPost: Record<string, unknown> | null = null

beforeEach(() => {
  pedidos.length = 0
  lectura = { existentes: ['Cami Paz'], libres: null, limite: null }
  respuestaPost = null
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    pedidos.push({ url, init })
    const cuerpo = init?.method === 'POST' ? respuestaPost ?? { creados: 2, saltados: [{ nombre: 'Cami Paz', motivo: 'ya_esta' }], limite: null } : lectura
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function abrir(props: Partial<Parameters<typeof ImportarAlumnos>[0]> = {}) {
  const alImportar = vi.fn()
  render(<ImportarAlumnos grupoId={4} nombreDelGrupo="Matemática 1" alImportar={alImportar} {...props} />)
  await userEvent.click(screen.getByRole('button', { name: 'Importar una lista' }))
  await screen.findByRole('textbox', { name: /Pegá la lista/ })
  return alImportar
}

describe('ImportarAlumnos', () => {
  it('muestra la vista previa con duplicados y filas vacías, e importa solo los nuevos', async () => {
    const alImportar = await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), {
      target: { value: 'Ana Gómez\n\nGómez, Ana\nCami Paz\nBeto Ruiz\n' },
    })
    await screen.findByRole('table')
    expect(screen.getByText('Se crean 2 alumnos.')).toBeTruthy()
    expect(screen.getByText('1 repetido en la lista.')).toBeTruthy()
    expect(screen.getByText('1 ya está en el grupo.')).toBeTruthy()
    expect(screen.getByText('1 fila vacía descartada.')).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Nombre', 'Qué pasa'])

    await userEvent.click(screen.getByRole('button', { name: 'Importar 2 alumnos' }))
    await screen.findByText('Se crearon 2 alumnos.')
    const post = pedidos.find((p) => p.init?.method === 'POST')!
    expect(post.url).toBe('/api/teacher/grupos/4/importar')
    expect(JSON.parse(String(post.init!.body))).toEqual({ nombres: ['Ana Gómez', 'Beto Ruiz'] })
    expect(alImportar).toHaveBeenCalledWith({ creados: 2 })
  })

  it('avisa antes de importar cuando la lista pasa el cupo', async () => {
    lectura = { existentes: [], libres: 1, limite: { error: 'x', plan: { motivo: 'sin_cupo', estado: 'gratis' } } }
    await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana\nBeto\nCami' } })
    await screen.findByText(/Tu plan tiene lugar para 1 más: entran los primeros 1 de 3/)
    expect(screen.getByRole('button', { name: 'Ver cómo sumar más lugares' })).toBeTruthy()
    expect(screen.getByText('Para sumar los 3 te faltan 2 lugares.')).toBeTruthy()
    expect(screen.getByText('2 no entran por el cupo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Importar 1 alumno' })).toBeTruthy()
  })

  it('si frena el tope del curso, lo dice con su número y sin el muro del plan', async () => {
    lectura = { existentes: [], libres: 0, limite: null, frena: 'curso', topeCurso: 35 }
    await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana\nBeto' } })
    await screen.findByText('Este curso llegó a 35 alumnos, el máximo del plan Aula.')
    expect(screen.queryByRole('button', { name: 'Ver cómo sumar más lugares' })).toBeNull()
  })

  it('si al importar frena el curso (una carrera), el resultado lo dice con su número', async () => {
    respuestaPost = { creados: 0, saltados: [{ nombre: 'Ana', motivo: 'sin_cupo' }], limite: null, frena: 'curso', topeCurso: 35 }
    await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar 1 alumno' }))
    expect((await screen.findByText('Este curso llegó a 35 alumnos, el máximo del plan Aula.')).closest('[data-curso-lleno]')).toBeTruthy()
  })

  it('el botón de archivo está en castellano y abre el selector', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    const alAbrir = vi.fn((e: Event) => e.preventDefault())
    entrada.addEventListener('click', alAbrir)
    await userEvent.click(screen.getByText('Elegir un archivo CSV'))
    expect(alAbrir).toHaveBeenCalled()
    expect(screen.getByLabelText('Elegir un archivo CSV')).toBe(entrada)
  })

  it('el rótulo «O subí un CSV» describe al botón de archivo', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(entrada.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(entrada.getAttribute('aria-describedby')!)?.textContent).toBe('O subí un CSV')
    expect(screen.getByLabelText('Elegir un archivo CSV')).toBe(entrada)
  })

  it('la etiqueta de archivo tiene hover y se apaga mientras se importa', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    const etiqueta = screen.getByText('Elegir un archivo CSV')
    expect(etiqueta.className).toContain('hover:border-texto')
    expect(etiqueta.className).toContain('peer-disabled:opacity-50')
    expect(entrada.disabled).toBe(false)
    // Mientras se importa (el POST no vuelve), el selector queda deshabilitado.
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) =>
      init?.method === 'POST' ? new Promise<Response>(() => {}) : new Response(JSON.stringify(lectura), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana Gómez' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar 1 alumno' }))
    await waitFor(() => expect(entrada.disabled).toBe(true))
  })

  it('un archivo de Excel da el texto de «Guardalo como CSV»', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'curso.xlsx')] } })
    await waitFor(() => expect(document.querySelector('[data-aviso-archivo]')?.textContent).toMatch(/Guardalo como CSV desde Excel/))
  })

  it('LS412 · el aviso del archivo queda unido al campo (aria-invalid + aria-describedby, que conserva «Subir») y el foco va a él', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(entrada.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'curso.xlsx')] } })
    await waitFor(() => expect(entrada.getAttribute('aria-invalid')).toBe('true'))
    const aviso = document.querySelector('[data-aviso-archivo]') as HTMLElement
    expect(entrada.getAttribute('aria-describedby')?.split(' ')).toContain(aviso.id)
    expect(entrada.getAttribute('aria-describedby')?.split(' ').length).toBe(2)
    expect(document.activeElement).toBe(entrada)
  })

  it('un CSV subido llena la lista', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(entrada, { target: { files: [new File(['nombre,curso\nAna Gómez,4A\nBeto Ruiz,4B'], 'curso.csv')] } })
    await screen.findByText('Se crean 2 alumnos.')
  })

  it('con varios grupos deja elegir a cuál van', async () => {
    await abrir({ otrosGrupos: [{ id: 9, name: 'Matemática 2' }] })
    await userEvent.selectOptions(screen.getByRole('combobox'), '9')
    await waitFor(() => expect(pedidos.some((p) => p.url === '/api/teacher/grupos/9/importar')).toBe(true))
  })
})

describe('ImportarAlumnos · LS118b · la región viva existe antes del resultado', () => {
  it('la región está desde que abre el diálogo, vacía, y «Se crearon…» entra en ese mismo nodo', async () => {
    await abrir()
    const regiones = () => screen.getAllByRole('status').filter((r) => r.className.includes('empty:sr-only'))
    expect(regiones()).toHaveLength(1)
    const region = regiones()[0]
    expect(region.textContent).toBe('')
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana Gómez\nBeto Ruiz\n' } })
    await screen.findByRole('table')
    await userEvent.click(screen.getByRole('button', { name: /^Importar \d+ alumnos?$/ }))
    await screen.findByText('Se crearon 2 alumnos.')
    expect(regiones()[0]).toBe(region)
    expect(region.textContent).toContain('Se crearon 2 alumnos.')
  })
})

describe('EQB20.1 · el 404 de la ruta se dice según la modalidad', () => {
  it.each([
    ['sin', {}, 'Ese grupo no es tuyo o ya está cerrado.'],
    ['curso', { vocabulario: vocabularioDe('curso') }, 'Ese curso no es tuyo o ya está cerrado.'],
    ['particular', { particular: true }, 'Esa materia no es tuya o ya está cerrada.'],
  ])('%s', async (_modo, props, esperado) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: IMPORTAR_ALUMNOS.errores.noEsTuyo }), { status: 404 })))
    await abrir(props)
    expect((await screen.findByRole('alert')).textContent).toBe(esperado)
  })
})
