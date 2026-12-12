// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { focoPerdido, recuperarFoco } from '@/lib/foco-al-navegar'

afterEach(() => {
  document.body.innerHTML = ''
})

function montar() {
  document.body.innerHTML = '<nav><a id="barra" href="/a">Barra</a></nav><main id="contenido" tabindex="-1"><a id="en-contenido" href="/b">Ir</a></main>'
  return {
    barra: document.getElementById('barra') as HTMLElement,
    contenido: document.getElementById('contenido') as HTMLElement,
    enContenido: document.getElementById('en-contenido') as HTMLElement,
  }
}

describe('LS403 · foco después de navegar', () => {
  it('sin nada enfocado (body) el foco está perdido', () => {
    montar()
    expect(focoPerdido(document)).toBe(true)
  })

  it('con el foco en un enlace que sigue ahí no está perdido, y no se lo mueve', () => {
    const { barra } = montar()
    barra.focus()
    expect(focoPerdido(document)).toBe(false)
    expect(recuperarFoco(document)).toBe(false)
    expect(document.activeElement).toBe(barra)
  })

  it('el enlace del contenido anterior desaparece: el foco pasa a #contenido', () => {
    const { contenido, enContenido } = montar()
    enContenido.focus()
    enContenido.remove()
    expect(recuperarFoco(document)).toBe(true)
    expect(document.activeElement).toBe(contenido)
  })

  it('un elemento enfocado que ya no está conectado cuenta como perdido', () => {
    const doc = { activeElement: { isConnected: false }, body: document.body } as unknown as Document
    expect(focoPerdido(doc)).toBe(true)
  })

  it('sin #contenido en la página no hace nada', () => {
    document.body.innerHTML = '<p>nada</p>'
    expect(recuperarFoco(document)).toBe(false)
  })
})
