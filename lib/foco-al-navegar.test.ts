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

import { vi } from 'vitest'
import { focoAlEncabezado, focoDejadoPorElRescate, instalarRescateDeFoco } from '@/lib/foco-al-navegar'

describe('LS444 · rescate del foco', () => {
  it('focoAlEncabezado va al h1 del contenido, y si no hay, al contenido', () => {
    document.body.innerHTML = '<main id="contenido" tabindex="-1"><h1>Título</h1><button>x</button></main>'
    expect(focoAlEncabezado(document)).toBe(true)
    expect(document.activeElement?.tagName).toBe('H1')
    document.body.innerHTML = '<main id="contenido" tabindex="-1"><p>sin título</p></main>'
    focoAlEncabezado(document)
    expect(document.activeElement?.id).toBe('contenido')
    document.body.innerHTML = '<p>sin contenido</p>'
    expect(focoAlEncabezado(document)).toBe(false)
  })

  describe('con el rescate instalado', () => {
    afterEach(() => vi.useRealTimers())

    function armar() {
      vi.useFakeTimers()
      document.body.innerHTML = '<main id="contenido" tabindex="-1"><h1>Grupos</h1><ul><li><button id="a">A</button></li><li><button id="b">B</button></li></ul></main>'
      return instalarRescateDeFoco(window as unknown as Window & typeof globalThis)
    }

    it('el ítem enfocado se quita: el foco pasa al encabezado, no a <body>', async () => {
      const desinstalar = armar()
      document.getElementById('a')!.focus()
      document.getElementById('a')!.closest('li')!.remove()
      await vi.advanceTimersByTimeAsync(300)
      expect(document.activeElement?.tagName).toBe('H1')
      desinstalar()
    })

    it('C520 · el encabezado al que lo llevó el rescate queda marcado; un control que ella eligió, no', async () => {
      const desinstalar = armar()
      document.getElementById('a')!.focus()
      document.getElementById('a')!.closest('li')!.remove()
      await vi.advanceTimersByTimeAsync(300)
      expect(focoDejadoPorElRescate(document.activeElement)).toBe(true)
      document.getElementById('b')!.focus()
      expect(focoDejadoPorElRescate(document.activeElement)).toBe(false)
      expect(focoDejadoPorElRescate(null)).toBe(false)
      desinstalar()
    })

    it('si el foco sigue en un elemento que existe, no lo toca', async () => {
      const desinstalar = armar()
      document.getElementById('b')!.focus()
      document.getElementById('a')!.closest('li')!.remove()
      await vi.advanceTimersByTimeAsync(300)
      expect(document.activeElement?.id).toBe('b')
      desinstalar()
    })

    it('si otro elemento recibió el foco entre medio (Radix lo devolvió), no lo pisa', async () => {
      const desinstalar = armar()
      document.getElementById('a')!.focus()
      document.getElementById('a')!.closest('li')!.remove()
      document.getElementById('b')!.focus()
      await vi.advanceTimersByTimeAsync(300)
      expect(document.activeElement?.id).toBe('b')
      desinstalar()
    })

    it('LS444b · con una capa modal propia abierta no se lleva el foco al encabezado de atrás', async () => {
      const desinstalar = armar()
      const capa = document.createElement('div')
      capa.setAttribute('role', 'dialog')
      capa.setAttribute('aria-modal', 'true')
      document.body.appendChild(capa)
      document.getElementById('a')!.focus()
      document.getElementById('a')!.closest('li')!.remove()
      await vi.advanceTimersByTimeAsync(300)
      expect(document.activeElement?.tagName).not.toBe('H1')
      desinstalar()
    })

    it('desinstalado, no hace nada', async () => {
      const desinstalar = armar()
      document.getElementById('a')!.focus()
      desinstalar()
      document.getElementById('a')!.closest('li')!.remove()
      await vi.advanceTimersByTimeAsync(300)
      expect(document.activeElement).toBe(document.body)
    })
  })
})
