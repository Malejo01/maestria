import { describe, expect, it } from 'vitest'
import nextConfig from '../next.config.mjs'

describe('BE2 · la vieja «Mi progreso» del invitado', () => {
  it('redirige de forma permanente a /history', async () => {
    const config = (nextConfig as unknown as { redirects?: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>> })
    const reglas = (await config.redirects?.()) ?? []
    expect(reglas).toContainEqual({ source: '/aulas/progreso', destination: '/history', permanent: true })
  })
})
