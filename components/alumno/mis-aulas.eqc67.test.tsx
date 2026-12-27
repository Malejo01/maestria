// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { MisAulas } from './mis-aulas'

/** EQC6.7 · «Sumarme a otro grupo» dice de quién es la lista; si ya es de otra persona, se recarga en vez de sumar. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('MisAulas · EQC6.7', () => {
  it('manda el dueño de la lista y con el 409 recarga', async () => {
    const recargar = vi.fn()
    let cuerpo: unknown
    vi.stubGlobal('location', { ...window.location, reload: recargar })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/classrooms/join') {
        cuerpo = JSON.parse(String(init?.body))
        return new Response('{"error":"otra","codigo":"resultado_de_otra_cuenta"}', { status: 409 })
      }
      return new Response(JSON.stringify({ classrooms: [], viewer: { id: 'u-ana', isGuest: false, displayName: 'Ana' } }))
    }))
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    const campo = document.getElementById('join-code') as HTMLInputElement
    fireEvent.change(campo, { target: { value: 'ABC234' } })
    fireEvent.submit(campo.closest('form')!)
    await waitFor(() => expect(recargar).toHaveBeenCalled())
    expect(cuerpo).toEqual({ code: 'ABC234', duenio: 'u-ana' })
  })
})
