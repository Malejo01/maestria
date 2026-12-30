// @vitest-environment jsdom
/** L59 (K9) · En un grupo de un curso del instituto no se ofrece `/aula/<código>`: se pide mandar el link del curso. */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { AccionesDelLink } from './acciones-del-link'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CURSO_DEL_INSTITUTO, ONBOARDING_DOCENTE } from '@/lib/textos'

afterEach(() => {
  cleanup()
  olvidarLecturas()
  vi.unstubAllGlobals()
})

const conCodigos = (codigos: string[]) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ codigos }))))

describe('el link de un grupo del curso', () => {
  it('en lugar de copiar o mandar /aula/<código>, dice que manden el link del curso', async () => {
    conCodigos(['ABC234'])
    render(<AccionesDelLink nombre="Ana Paz" codigo="ABC234" />)
    expect(await screen.findByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('en cualquier otro grupo, como siempre', async () => {
    conCodigos(['ZZZ999'])
    render(<AccionesDelLink nombre="Ana Paz" codigo="ABC234" />)
    await waitFor(() => expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe('/api/teacher/grupos-del-curso'))
    expect(screen.getByRole('button', { name: new RegExp(ONBOARDING_DOCENTE.link.copiar) })).toBeTruthy()
    expect(screen.queryByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeNull()
  })

  it.each(['agregar-alumno', 'grupo/pagina-del-grupo', 'tarjeta-de-grupo', 'grupo/planilla-del-grupo'])('%s también', (archivo) => {
    const codigo = readFileSync(`components/docente/${archivo}.tsx`, 'utf8')
    expect(codigo).toContain('useEsGrupoDelCurso(')
    expect(codigo).toContain('<MandarElLinkDelCurso />')
  })
})
