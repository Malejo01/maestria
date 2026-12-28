// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }))

import { EditorDePrograma, type ProgramaParaEditar } from './editor-de-programa'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const PROGRAMA: ProgramaParaEditar = {
  id: 1,
  slug: 'abcdefg',
  estado: 'publicado',
  nombre: 'Materia ficticia',
  carrera: 'Carrera ficticia',
  anio: 2,
  nivel: 'Superior',
  archivoNombre: null,
  version: 'v1',
  temario: [{ id: 'u-1', name: 'Unidad uno', topics: [{ id: 'u-1-t-1', name: 'Tema' }] }],
}

const posicion = (a: Node, b: Node) => a.compareDocumentPosition(b)

function respuestaOk(estado: string) {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ programa: { slug: 'abcdefg', estado, nombre: 'Materia ficticia', version: 'v2' } }),
    text: async () => '',
  }))
}

describe('BR9 · el editor de un programa publicado', () => {
  it('el link para compartir va antes de los datos y del temario', () => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const link = screen.getByRole('heading', { name: T.compartir.titulo })
    const datos = screen.getByRole('heading', { name: T.editor.datos })
    const temario = screen.getByRole('heading', { name: T.editor.temario })
    expect(posicion(link, datos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(posicion(link, temario) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: T.compartir.copiarMensaje })).toBeTruthy()
  })

  it('un borrador mantiene el orden de siempre: sin link arriba, con la nota de que aparece al publicar', () => {
    render(<EditorDePrograma programa={{ ...PROGRAMA, estado: 'borrador', slug: null }} base="https://ejemplo.test" />)
    expect(screen.queryByRole('heading', { name: T.compartir.titulo })).toBeNull()
    expect(screen.getByText(T.compartir.sinPublicar)).toBeTruthy()
  })

  it('«Guardar cambios» queda fuera de la tarjeta «Estado» y viene antes', () => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const guardar = screen.getByRole('button', { name: T.editor.guardar })
    const archivar = screen.getByRole('button', { name: T.estado.archivar })
    const estado = screen.getByRole('region', { name: new RegExp(T.estado.titulo) })
    expect(estado.contains(guardar)).toBe(false)
    expect(estado.contains(archivar)).toBe(true)
    expect(posicion(guardar, archivar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('publicado: bajo «Guardar cambios» dice que quienes ya entraron conservan su copia; un borrador no lo dice', () => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    expect(screen.getByText(T.estado.guardarPublicado)).toBeTruthy()
    cleanup()
    render(<EditorDePrograma programa={{ ...PROGRAMA, estado: 'borrador', slug: null }} base="https://ejemplo.test" />)
    expect(screen.queryByText(T.estado.guardarPublicado)).toBeNull()
  })

  it('«Archivar» abre un diálogo del sistema y no manda nada hasta confirmar', async () => {
    const fetchMock = respuestaOk('archivado')
    vi.stubGlobal('fetch', fetchMock)
    const confirmar = vi.spyOn(window, 'confirm')
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)

    fireEvent.click(screen.getByRole('button', { name: T.estado.archivar }))
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText(T.estado.archivarTitulo('Materia ficticia'))).toBeTruthy()
    // Dice lo que pasa con quien ya entró (la materia es una copia) y con el link.
    expect(dialogo.textContent).toContain('Quienes ya entraron siguen con su materia')
    expect(dialogo.textContent).toContain('Este link ya no está activo')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(confirmar).not.toHaveBeenCalled()

    fireEvent.click(within(dialogo).getByRole('button', { name: T.estado.archivarCancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('confirmar archiva mandando solo el estado, y el aviso queda en la tarjeta «Estado»', async () => {
    const fetchMock = respuestaOk('archivado')
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.estado.archivar }))
    const dialogo = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: T.estado.archivarConfirmar }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const cuerpo = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    expect(cuerpo).toEqual({ estado: 'archivado', version: 'v1' })
    await waitFor(() => expect(container.querySelector('[data-aviso-de-estado]')?.textContent).toBe(T.estado.archivado))
    expect(container.querySelector('[data-aviso-de-guardar]')?.textContent).toBe('')
  })

  it('«Guardar cambios» avisa «Guardado.» bajo el botón de guardar', async () => {
    vi.stubGlobal('fetch', respuestaOk('publicado'))
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.editor.guardar }))
    await waitFor(() => expect(container.querySelector('[data-aviso-de-guardar]')?.textContent).toBe(T.editor.guardado))
    expect(container.querySelector('[data-aviso-de-estado]')?.textContent).toBe('')
  })

  describe('lo escrito y no guardado, al archivar', () => {
    const abrirElDialogo = async () => {
      fireEvent.click(screen.getByRole('button', { name: T.estado.archivar }))
      return screen.findByRole('alertdialog')
    }

    it('sin cambios, el diálogo no dice nada de cambios sin guardar', async () => {
      render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
      const dialogo = await abrirElDialogo()
      expect(within(dialogo).queryByText(T.estado.archivarSinGuardar)).toBeNull()
    })

    it('con un tema editado y sin guardar, el diálogo avisa que se pierde', async () => {
      render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
      fireEvent.change(screen.getByLabelText('Tema 1 de la unidad 1'), { target: { value: 'Tema corregido' } })
      const dialogo = await abrirElDialogo()
      expect(within(dialogo).getByText(T.estado.archivarSinGuardar)).toBeTruthy()
    })

    it('tocar y volver a dejar igual no cuenta como cambio', async () => {
      render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
      const campo = screen.getByLabelText('Tema 1 de la unidad 1')
      fireEvent.change(campo, { target: { value: 'Otro' } })
      fireEvent.change(campo, { target: { value: 'Tema' } })
      const dialogo = await abrirElDialogo()
      expect(within(dialogo).queryByText(T.estado.archivarSinGuardar)).toBeNull()
    })

    it('después de guardar, ya no avisa', async () => {
      vi.stubGlobal('fetch', respuestaOk('publicado'))
      render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
      fireEvent.change(screen.getByLabelText('Nombre de la unidad 1'), { target: { value: 'Unidad corregida' } })
      fireEvent.click(screen.getByRole('button', { name: T.editor.guardar }))
      await waitFor(() => expect(screen.getByText(T.editor.guardado)).toBeTruthy())
      const dialogo = await abrirElDialogo()
      expect(within(dialogo).queryByText(T.estado.archivarSinGuardar)).toBeNull()
    })
  })

  it('BR11d · la flecha deshabilitada del borde (subir la primera unidad) se ve como deshabilitada, no a media opacidad', () => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const subir = screen.getByRole('button', { name: T.editor.subirUnidad(1) }) as HTMLButtonElement
    expect(subir.disabled).toBe(true)
    for (const clase of ['disabled:opacity-100', 'disabled:border-borde', 'disabled:text-texto-suave']) expect(subir.className).toContain(clase)
    expect(subir.className).not.toContain('disabled:opacity-50')
  })
})

describe('L37-a · C509: archivar avisa qué cursos cierra', () => {
  const abrir = (cursosAbiertos?: number | null) => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" cursosAbiertos={cursosAbiertos} />)
    fireEvent.click(screen.getByRole('button', { name: T.estado.archivar }))
    return screen.getByRole('alertdialog').textContent ?? ''
  }

  it('con cursos abiertos lo dice, con la cuenta', () => {
    expect(abrir(3)).toContain('Los 3 cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Publicarlo de nuevo no los reabre.')
  })

  it('con uno, en singular', () => {
    expect(abrir(1)).toContain('El curso del instituto armado sobre este programa se cierra para siempre: sus alumnos salen y dejan de compartir. Publicarlo de nuevo no lo reabre.')
  })

  it('L37-d (C519): si la cuenta falló (null), lo avisa sin número', () => {
    expect(abrir(null)).toContain('Si hay cursos del instituto sobre este programa, se cierran para siempre.')
  })

  it.each([0, undefined])('con %s no suma nada', (n) => {
    expect(abrir(n)).not.toContain('se cierra')
  })
})

describe('L38-a · C521: cambiar el nivel avisa antes de cerrar los cursos', () => {
  const montar = (cursosAbiertos?: number | null, programa: Partial<ProgramaParaEditar> = {}) => {
    const fetchMock = respuestaOk(programa.estado ?? 'publicado')
    vi.stubGlobal('fetch', fetchMock)
    const vista = render(<EditorDePrograma programa={{ ...PROGRAMA, ...programa }} base="https://ejemplo.test" cursosAbiertos={cursosAbiertos} />)
    return { fetchMock, ...vista }
  }
  const nivel = (valor: string) => fireEvent.change(screen.getByLabelText(T.editor.nivel), { target: { value: valor } })
  const guardar = () => screen.getByRole('button', { name: T.editor.guardar })

  it('de Superior a Secundario con cursos abiertos pide confirmar, con la cuenta; al cancelar no guarda y el foco vuelve a «Guardar»', async () => {
    const { fetchMock } = montar(3)
    nivel('Secundario')
    fireEvent.click(guardar())
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText('¿Guardar «Materia ficticia» con nivel Secundario?')).toBeTruthy()
    expect(dialogo.textContent).toContain('Los 3 cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no los reabre.')
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(within(dialogo).getByRole('button', { name: T.estado.cambiarNivelCancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(guardar()))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('al confirmar guarda con el nivel nuevo, el foco no queda en el body y guardar otra vez no vuelve a preguntar', async () => {
    const { fetchMock, container } = montar(3)
    nivel('Secundario')
    fireEvent.click(guardar())
    const dialogo = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: T.estado.cambiarNivelConfirmar }))
    await waitFor(() => expect(container.querySelector('[data-aviso-de-guardar]')?.textContent).toBe(T.editor.guardado))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const cuerpo = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    expect(cuerpo).toMatchObject({ nivel: 'Secundario', version: 'v1' })
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))

    fireEvent.click(guardar())
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await vaciarPromesas()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('con uno, en singular', async () => {
    montar(1)
    nivel('Secundario')
    fireEvent.click(guardar())
    expect((await screen.findByRole('alertdialog')).textContent).toContain('El curso del instituto armado sobre este programa se cierra para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no lo reabre.')
  })

  it('si la cuenta falló (null), pregunta sin número', async () => {
    montar(null)
    nivel('Secundario')
    fireEvent.click(guardar())
    expect((await screen.findByRole('alertdialog')).textContent).toContain('Si hay cursos del instituto armados sobre este programa, se cierran para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no los reabre.')
  })

  it.each([
    ['sin cursos abiertos', 0, {}, 'Secundario'],
    ['sin cambio de nivel', 3, {}, 'Superior'],
    ['sin cambio de nivel y la cuenta fallida', null, {}, 'Superior'],
    ['si no está publicado', 3, { estado: 'borrador', slug: null }, 'Secundario'],
    ['si el nivel guardado no era Superior', 3, { nivel: 'Secundario' }, 'Primario'],
  ] as const)('%s, guarda sin preguntar', async (_caso, n, programa, valor) => {
    const { fetchMock } = montar(n, programa)
    nivel(valor)
    fireEvent.click(guardar())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })
})

describe('L38-a · el foco al cerrar el diálogo de «Archivar»', () => {
  const abrir = async () => {
    fireEvent.click(screen.getByRole('button', { name: T.estado.archivar }))
    return screen.findByRole('alertdialog')
  }

  it('al cancelar vuelve a «Archivar»', async () => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const dialogo = await abrir()
    fireEvent.click(within(dialogo).getByRole('button', { name: T.estado.archivarCancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.estado.archivar })))
  })

  it('al confirmar, como «Archivar» desaparece, va al título del estado', async () => {
    vi.stubGlobal('fetch', respuestaOk('archivado'))
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const dialogo = await abrir()
    fireEvent.click(within(dialogo).getByRole('button', { name: T.estado.archivarConfirmar }))
    await waitFor(() => expect(screen.queryByRole('button', { name: T.estado.archivar })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: new RegExp(T.estado.titulo) })))
  })
})
