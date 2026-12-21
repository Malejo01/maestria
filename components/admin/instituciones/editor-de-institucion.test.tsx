// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

import type React from 'react'
import { EditorDeInstitucion } from './editor-de-institucion'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'

const INST: React.ComponentProps<typeof EditorDeInstitucion>['institucion'] = { id: 4, nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: '', portalActivo: false, carreras: ['Tecnicatura A', 'Tecnicatura B'], programaIds: [11] }
const PROGRAMAS = [
  { id: 11, nombre: 'Matemática I', carrera: 'Tecnicatura A', nivel: 'Superior' as const, estado: 'publicado' as const, enOtro: null },
  { id: 12, nombre: 'Física I', carrera: '', nivel: 'Secundario' as const, estado: 'borrador' as const, enOtro: null },
]
const fetchSim = vi.fn()

beforeEach(() => {
  refresh.mockClear()
  fetchSim.mockReset()
  fetchSim.mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
  vi.stubGlobal('fetch', fetchSim)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (inst = INST) => render(<EditorDeInstitucion institucion={inst} programas={PROGRAMAS} base="https://staging.ejemplo.test/" />)
const ultimoCuerpo = () => JSON.parse(fetchSim.mock.calls.at(-1)![1].body as string)

describe('EditorDeInstitucion', () => {
  it('lista los programas con casillas y avisa que el borrador no se ve', () => {
    montar()
    expect((screen.getByRole('checkbox', { name: /Matemática I/ }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: /Física I/ }) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('No se ve hasta que lo publiques')).toBeTruthy()
  })

  it('CZ3b · cada programa muestra su nivel junto a la carrera', () => {
    montar()
    const niveles = [...document.querySelectorAll('[data-nivel-del-programa]')].map((e) => [e.getAttribute('data-nivel-del-programa'), e.textContent])
    expect(niveles).toEqual([['Superior', 'Tecnicatura A · Superior'], ['Secundario', 'Sin carrera · Secundario']])
  })

  it('guarda los programas tildados', async () => {
    montar()
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(fetchSim.mock.calls[0][0]).toBe('/api/admin/instituciones/portal/4/programas')
    expect(ultimoCuerpo()).toEqual({ programaIds: [11, 12] })
  })

  it('las carreras se suben, bajan, quitan y agregan; se guardan en ese orden', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Subir Tecnicatura B' }))
    fireEvent.change(screen.getByLabelText('Nueva carrera'), { target: { value: 'Tecnicatura C' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar carrera' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Tecnicatura A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toMatchObject({ slug: 'instituto-demo', carreras: ['Tecnicatura B', 'Tecnicatura C'] })
  })

  it('el primero no sube y el último no baja', () => {
    montar()
    expect((screen.getByRole('button', { name: 'Subir Tecnicatura A' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Bajar Tecnicatura B' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('un slug repetido se muestra en el campo del link', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ error: 'Ese link ya lo usa otro instituto. Probá con otro.', campo: 'slug' }), { status: 409 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    const campo = await screen.findByLabelText('Link del instituto')
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    expect(screen.getByText('Ese link ya lo usa otro instituto. Probá con otro.')).toBeTruthy()
  })

  it('un slug inválido no se manda', () => {
    montar()
    fireEvent.change(screen.getByLabelText('Link del instituto'), { target: { value: 'Mal Link' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(fetchSim).not.toHaveBeenCalled()
  })

  it('prende el portal y el link usa el origen del pedido', async () => {
    montar()
    expect(screen.getByText('https://staging.ejemplo.test/i/instituto-demo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Prender el portal' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(fetchSim.mock.calls[0][0]).toBe('/api/admin/instituciones/portal/4/llave')
    expect(ultimoCuerpo()).toEqual({ activo: true })
    expect(await screen.findByRole('button', { name: 'Apagar el portal' })).toBeTruthy()
  })

  it('sin link guardado no se puede prender ni copiar', () => {
    montar({ ...INST, slug: null })
    expect((screen.getByRole('button', { name: 'Prender el portal' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Copiar link' })).toBeNull()
  })

  it('copia el link', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText: escribir } })
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    await waitFor(() => expect(escribir).toHaveBeenCalledWith('https://staging.ejemplo.test/i/instituto-demo'))
    expect(await screen.findByText('Link copiado.')).toBeTruthy()
  })

  it('BV10: «Portal» va arriba de «Datos» y «Link copiado.» queda junto al botón', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    montar()
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titulos.indexOf(T.llave.titulo)).toBeLessThan(titulos.indexOf(T.datos.titulo))
    const boton = screen.getByRole('button', { name: 'Copiar link' })
    fireEvent.click(boton)
    const aviso = await screen.findByText('Link copiado.')
    expect(boton.parentElement?.contains(aviso)).toBe(true)
  })

  it('apagar el portal pide confirmación y no manda nada hasta confirmar', async () => {
    montar({ ...INST, portalActivo: true })
    fireEvent.click(screen.getByRole('button', { name: 'Apagar el portal' }))
    expect(await screen.findByText(/¿Apagar el portal de «Instituto Demo»\?/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, apagar el portal' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toEqual({ activo: false })
  })

  it('destildar un programa asignado pide confirmación; tildar uno nuevo no', async () => {
    montar()
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalledTimes(1))
    fetchSim.mockClear()
    fireEvent.click(screen.getByRole('checkbox', { name: /Matemática I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    expect(await screen.findByText(/Vas a sacar 1 programa/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, guardar' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toEqual({ programaIds: [12] })
  })

  it('un programa de otro instituto lo dice y pide confirmación si se tilda', async () => {
    render(<EditorDeInstitucion institucion={INST} base="https://x.test" programas={[...PROGRAMAS, { id: 13, nombre: 'Química I', carrera: '', nivel: 'Superior', estado: 'publicado', enOtro: 'Instituto Otro' }]} />)
    expect(screen.getByText('Está en Instituto Otro; si lo tildás, sale de ahí')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: /Química I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    expect(await screen.findByText(/Vas a pasar 1 programa desde otro instituto/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
  })

  it('cambiar el link con el portal prendido avisa y pide confirmación', async () => {
    montar({ ...INST, portalActivo: true })
    expect(screen.getByText(/el viejo deja de funcionar/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Link del instituto'), { target: { value: 'otro-link' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByText(/El link viejo deja de funcionar/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, cambiar el link' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toMatchObject({ slug: 'otro-link' })
  })

  it('subir una carrera anuncia el lugar y deja el foco en el mismo botón; en el extremo pasa al otro', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Subir Tecnicatura B' }))
    expect(await screen.findByText('Tecnicatura B quedó en el lugar 1')).toBeTruthy()
    // Ahora B es la primera: «Subir» quedó deshabilitado, el foco va a «Bajar».
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bajar Tecnicatura B' })))
  })
})
