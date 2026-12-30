import { describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

/** L60-7c · El marco de la app le pasa a todo lo de adentro (también al cuestionario de encima) desde dónde la abrieron. */
vi.mock('@/lib/app-de-meta-server', () => ({ ingresoEnAppDelPedido: async () => 'con-email' }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => null, getSession: async () => null }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => null }))
vi.mock('@/components/app-guards', () => ({ AppGuards: () => null }))
vi.mock('@/components/caparazon/caparazon', () => ({ Caparazon: () => null }))
vi.mock('@/components/caparazon/sincroniza-contexto', () => ({ SincronizaContexto: () => null }))
vi.mock('@/components/sistema/aviso-sesion-vencida', () => ({ AvisoSesionVencida: () => null }))

import Layout from './layout'
import { IngresoEnAppProvider } from '@/components/entrada/ingreso-en-app'
import { AppGuards } from '@/components/app-guards'

describe('(app)/layout', () => {
  it('el proveedor envuelve a las guardas', async () => {
    const raiz = (await Layout({ children: null })) as ReactElement<{ children: ReactElement<{ valor?: string; children: ReactElement }> }>
    const proveedor = raiz.props.children
    expect(proveedor.type).toBe(IngresoEnAppProvider)
    expect(proveedor.props.valor).toBe('con-email')
    expect(proveedor.props.children.type).toBe(AppGuards)
  })
})
