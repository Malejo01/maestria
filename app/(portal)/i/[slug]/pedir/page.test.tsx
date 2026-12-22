import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

/** COM8c · La casilla «Avisame» solo se ofrece si el mail puede salir. La página usa la función real; la base es un espía. */
const m = vi.hoisted(() => ({ con083: true, acepta: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => [{ tabla: m.con083 ? 'avisos_de_pedido' : null }]) }))
vi.mock('@/lib/email/tipos-server', () => ({ elCheckAceptaElTipo: m.acepta }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/email/enviar-server', () => ({ produccionRealAhora: async () => false }))
vi.mock('@/lib/email/preferencias-server', () => ({ tieneLa054: vi.fn() }))
vi.mock('@/lib/email/registro-server', () => ({ reservarEnvio: vi.fn(), cerrarEnvio: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/programas-compartidos-lectura-server', () => ({ DEPENDENCIAS_REALES_DE_LECTURA: {}, leerArchivoDePrograma: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => null }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: async () => ({ slug: 'inst', nombre: 'Instituto Demo', carreras: [] }) }))
vi.mock('@/components/portal/pedir-materia', () => ({ PedirMateria: ({ conAviso }: { conAviso: boolean }) => <span data-con-aviso={String(conAviso)} /> }))

import { olvidarLa083 } from '@/lib/pedido-de-materia-server'
import PedirMateriaPage from './page'

const conAviso = async () =>
  renderToStaticMarkup(await PedirMateriaPage({ params: Promise.resolve({ slug: 'inst' }), searchParams: Promise.resolve({}) })).match(/data-con-aviso="(\w+)"/)?.[1]

beforeEach(() => {
  m.con083 = true
  m.acepta.mockReset().mockResolvedValue(true)
  olvidarLa083()
  vi.stubEnv('MAESTRIA_AVISO_MATERIA_PUBLICADA', '1')
  vi.stubEnv('MAESTRIA_MAILS_ACTIVOS', '1')
  vi.stubEnv('AUTH_RESEND_KEY', 'k')
  vi.stubEnv('AUTH_EMAIL_FROM', 'MaestrIA <a@b.co>')
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('COM8c · la casilla de «pedir»', () => {
  it('con las cinco guardas, hay casilla', async () => {
    expect(await conAviso()).toBe('true')
  })
  it.each([
    ['sin MAESTRIA_AVISO_MATERIA_PUBLICADA', () => vi.stubEnv('MAESTRIA_AVISO_MATERIA_PUBLICADA', '')],
    ['sin MAESTRIA_MAILS_ACTIVOS', () => vi.stubEnv('MAESTRIA_MAILS_ACTIVOS', '0')],
    ['sin Resend', () => vi.stubEnv('AUTH_RESEND_KEY', '')],
    ['sin la 083', () => void (m.con083 = false)],
    ['sin el tipo en el CHECK', () => void m.acepta.mockResolvedValue(false)],
  ])('%s, no hay casilla', async (_t, romper) => {
    romper()
    expect(await conAviso()).toBe('false')
  })
})
