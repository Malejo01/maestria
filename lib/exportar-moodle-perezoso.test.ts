import { describe, expect, it, vi } from 'vitest'

const cargas = vi.hoisted(() => ({ n: 0 }))
const exportar = vi.hoisted(() => vi.fn((_q: unknown, f: string) => `archivo.${f}`))

vi.mock('@/lib/moodle-xml', () => {
  cargas.n += 1
  return { exportarParaMoodle: exportar }
})

describe('exportarParaMoodleAlPedirlo (LS346)', () => {
  it('no carga el exportador hasta que se lo pide, y después delega con los mismos argumentos', async () => {
    const { exportarParaMoodleAlPedirlo } = await import('./exportar-moodle-perezoso')
    expect(cargas.n).toBe(0)
    const quiz = { id: 'q' } as never
    await expect(exportarParaMoodleAlPedirlo(quiz, 'gift')).resolves.toBe('archivo.gift')
    expect(exportar).toHaveBeenCalledWith(quiz, 'gift')
    expect(cargas.n).toBe(1)
  })

  it('si el exportador falla, el error le llega a quien lo pidió', async () => {
    const { exportarParaMoodleAlPedirlo } = await import('./exportar-moodle-perezoso')
    exportar.mockImplementationOnce(() => {
      throw new Error('Moodle no lo importaría: x')
    })
    await expect(exportarParaMoodleAlPedirlo({} as never, 'xml')).rejects.toThrow('Moodle no lo importaría')
  })
})
