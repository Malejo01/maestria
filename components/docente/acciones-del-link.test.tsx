// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AccionesDelLink } from './acciones-del-link'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { ONBOARDING_DOCENTE } from '@/lib/textos'

const L = ONBOARDING_DOCENTE.link
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const enviar = () => screen.getByRole('link', { name: new RegExp(L.whatsApp) }).getAttribute('href')
const link = () => `${window.location.origin}/aula/ABC123`

describe('AccionesDelLink — mensaje opcional (EQB25.1)', () => {
  it('sin `mensaje`, el de siempre', () => {
    render(<AccionesDelLink nombre="Julia Prueba" codigo="ABC123" />)
    expect(enviar()).toBe(linkDeWhatsAppA(L.mensajeWhatsApp('Julia', link()), null))
  })

  it('con `mensaje`, se manda ése y «Copiar el link» sigue copiando solo el link', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    render(<AccionesDelLink nombre="Julia Prueba" codigo="ABC123" mensaje="Hola Julia, te recuerdo la tarea" />)
    expect(enviar()).toBe(linkDeWhatsAppA('Hola Julia, te recuerdo la tarea', null))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(L.copiar) }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(link()))
  })
})
