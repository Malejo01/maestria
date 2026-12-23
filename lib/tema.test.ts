import { describe, expect, it } from 'vitest'
import { instalarImpresionEnClaro } from './impresion-en-claro'
import { CLAVE_TEMA, reaplicarTemaGuardado } from './tema'

function ventanaFalsa(guardado: string | null, tema: string, imprimiendo = false) {
  const escuchas = new Map<string, Set<() => void>>()
  const html = { dataset: { theme: tema } as { theme?: string } }
  const ventana = {
    document: { documentElement: html },
    localStorage: { getItem: (k: string) => (k === CLAVE_TEMA ? guardado : null) },
    matchMedia: () => ({ matches: imprimiendo }),
    addEventListener: (n: string, f: () => void) => escuchas.set(n, (escuchas.get(n) ?? new Set()).add(f)),
    removeEventListener: (n: string, f: () => void) => void escuchas.get(n)?.delete(f),
  }
  const emitir = (n: string) => escuchas.get(n)?.forEach((f) => f())
  return { ventana: ventana as unknown as Window, html, emitir }
}

describe('reaplicarTemaGuardado', () => {
  it('con oscuro guardado y <html> en claro, queda en oscuro', () => {
    const { ventana, html } = ventanaFalsa('oscuro', 'claro')
    reaplicarTemaGuardado(ventana)
    expect(html.dataset.theme).toBe('oscuro')
  })

  it('sin nada guardado no toca nada', () => {
    const { ventana, html } = ventanaFalsa(null, 'claro')
    reaplicarTemaGuardado(ventana)
    expect(html.dataset.theme).toBe('claro')
  })

  it('si ya coincide no escribe', () => {
    const { ventana, html } = ventanaFalsa('oscuro', 'oscuro')
    let escrituras = 0
    let valor = 'oscuro'
    Object.defineProperty(html.dataset, 'theme', { get: () => valor, set: (v) => { escrituras++; valor = v } })
    reaplicarTemaGuardado(ventana)
    expect(escrituras).toBe(0)
  })

  it('no pelea con la impresión: mientras se imprime queda en claro y al terminar vuelve a oscuro', () => {
    const { ventana, html, emitir } = ventanaFalsa('oscuro', 'oscuro')
    instalarImpresionEnClaro(ventana)
    emitir('beforeprint')
    expect(html.dataset.theme).toBe('claro')
    const imprimiendo = ventanaFalsa('oscuro', 'claro', true)
    reaplicarTemaGuardado(imprimiendo.ventana)
    expect(imprimiendo.html.dataset.theme).toBe('claro')
    emitir('afterprint')
    expect(html.dataset.theme).toBe('oscuro')
  })
})
