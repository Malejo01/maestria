import { describe, expect, it, vi } from 'vitest'
import { vistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { generateMetadata } from './page'

vi.mock('@/lib/vista-del-grupo-server', () => ({ vistaDelGrupo: vi.fn() }))
vi.mock('@/components/entrada/link-de-grupo', () => ({ LinkDeGrupo: () => null }))

describe('EQB31.1 · el título de la pestaña del link', () => {
  it.each([
    ['curso', 'Unirte a un curso'],
    [null, 'Unirte a un grupo'],
  ])('%s', async (modalidad, titulo) => {
    vi.mocked(vistaDelGrupo).mockResolvedValue({ ok: true, vista: { classroom: { modalidad }, viewer: null, pendientes: [] } } as never)
    expect(await generateMetadata({ params: Promise.resolve({ codigo: 'ABC234' }) })).toMatchObject({ title: titulo, robots: { index: false, follow: false }, referrer: 'no-referrer' })
  })
})
