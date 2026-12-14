import { describe, expect, it } from 'vitest'
import { instalarImpresionEnClaro } from './impresion-en-claro'

/** Un `window` mínimo: eventos y el `<html>` con su `data-theme`. */
function ventanaFalsa(tema: string | undefined) {
  const escuchas = new Map<string, Set<() => void>>()
  const html = { dataset: { theme: tema } as { theme?: string } }
  const ventana = {
    document: { documentElement: html },
    addEventListener: (n: string, f: () => void) => escuchas.set(n, (escuchas.get(n) ?? new Set()).add(f)),
    removeEventListener: (n: string, f: () => void) => void escuchas.get(n)?.delete(f),
  }
  const emitir = (n: string) => escuchas.get(n)?.forEach((f) => f())
  return { ventana: ventana as unknown as Window, html, emitir, cuantas: () => [...escuchas.values()].reduce((s, e) => s + e.size, 0) }
}

/**
 * LS376 · El navegador no imprime el fondo: en modo oscuro (texto claro sobre un fondo que no sale) la hoja saldría
 * en blanco. Al imprimir, la app pasa al modo claro y después vuelve al que tenía.
 */
describe('instalarImpresionEnClaro', () => {
  it('en modo oscuro, al imprimir pasa a claro y al terminar vuelve a oscuro', () => {
    const { ventana, html, emitir } = ventanaFalsa('oscuro')
    instalarImpresionEnClaro(ventana)
    emitir('beforeprint')
    expect(html.dataset.theme).toBe('claro')
    emitir('afterprint')
    expect(html.dataset.theme).toBe('oscuro')
  })

  it('en modo claro no cambia nada', () => {
    const { ventana, html, emitir } = ventanaFalsa('claro')
    instalarImpresionEnClaro(ventana)
    emitir('beforeprint')
    expect(html.dataset.theme).toBe('claro')
    emitir('afterprint')
    expect(html.dataset.theme).toBe('claro')
  })

  it('un afterprint sin beforeprint no toca nada', () => {
    const { ventana, html, emitir } = ventanaFalsa('oscuro')
    instalarImpresionEnClaro(ventana)
    emitir('afterprint')
    expect(html.dataset.theme).toBe('oscuro')
  })

  it('la función devuelta saca los escuchas', () => {
    const { ventana, cuantas } = ventanaFalsa('oscuro')
    const quitar = instalarImpresionEnClaro(ventana)
    expect(cuantas()).toBe(2)
    quitar()
    expect(cuantas()).toBe(0)
  })
})
