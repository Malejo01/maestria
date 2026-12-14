// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { contenedorDeLaLista, destinoTrasQuitar, enfocar, estaEnUnaCapa, primerEnfocable } from './foco-tras-quitar'

afterEach(() => {
  document.body.innerHTML = ''
})

function lista(n: number) {
  document.body.innerHTML = `<main id="contenido"><section aria-labelledby="t"><h2 id="t">Alumnos</h2><ul>${Array.from(
    { length: n },
    (_, i) => `<li id="i${i}"><span>Alumno ${i}</span><button>Quitar ${i}</button></li>`,
  ).join('')}</ul></section></main>`
  return document.querySelector('ul') as HTMLElement
}

function sacar(id: string) {
  const el = document.getElementById(id)!
  const salida = { quitado: el, padre: el.parentElement, siguiente: el.nextSibling, anterior: el.previousSibling }
  el.remove()
  return salida
}

describe('destinoTrasQuitar', () => {
  it('quita uno del medio: el foco va al siguiente de la lista', () => {
    lista(3)
    expect(destinoTrasQuitar(sacar('i1'))?.textContent).toBe('Quitar 2')
  })
  it('quita el último: va al anterior', () => {
    lista(3)
    expect(destinoTrasQuitar(sacar('i2'))?.textContent).toBe('Quitar 1')
  })
  it('quita el primero: va al que pasa a ser el primero', () => {
    lista(2)
    expect(destinoTrasQuitar(sacar('i0'))?.textContent).toBe('Quitar 1')
  })
  it('quita el único: va al encabezado de la sección', () => {
    lista(1)
    expect(destinoTrasQuitar(sacar('i0'))?.id).toBe('t')
  })
  it('sin sección con título, va al contenedor de la lista', () => {
    document.body.innerHTML = '<main id="contenido"><div id="caja"><ul><li id="x"><button>Cerrar</button></li></ul></div></main>'
    expect(destinoTrasQuitar(sacar('x'))?.tagName).toBe('UL')
  })
  it('si el padre también se fue, cae en el contenido y nunca en body', () => {
    document.body.innerHTML = '<main id="contenido"><p>Hola</p></main>'
    const huerfano = document.createElement('li')
    const destino = destinoTrasQuitar({ quitado: huerfano, padre: null, siguiente: null, anterior: null })
    expect(destino?.id).toBe('contenido')
  })
  it('LS502 · si lo que se va es el bloque entero de la lista, un hermano de otra cosa (mismo tag, otra clase) no cuenta: va al encabezado que lo reemplaza', () => {
    document.body.innerHTML =
      '<main id="contenido"><div class="pagina"><div id="bloque" class="lista"><ul><li><button>Quitar</button></li></ul></div><div class="ayuda"><a href="/x">¿Cómo funciona esto?</a></div></div></main>'
    const salida = sacar('bloque')
    const vacio = document.createElement('h2')
    vacio.id = 'vacio'
    vacio.textContent = 'Todavía no tenés alumnos'
    salida.padre!.insertBefore(vacio, salida.siguiente)
    expect(destinoTrasQuitar(salida)?.id).toBe('vacio')
  })
  it('LS502 · sin nada que lo reemplace, un bloque sin hermanos parecidos va al encabezado más cercano de su padre', () => {
    document.body.innerHTML =
      '<main id="contenido"><div class="pagina"><h2 id="h">Mis alumnos</h2><div id="bloque" class="lista"><button>Quitar</button></div><div class="ayuda"><a href="/x">Ayuda</a></div></div></main>'
    expect(destinoTrasQuitar(sacar('bloque'))?.id).toBe('h')
  })
  it('un hermano que no tiene nada enfocable se salta', () => {
    document.body.innerHTML = '<ul><li id="a"><button>A</button></li><li>sin botón</li><li><a href="/x">C</a></li></ul>'
    expect(destinoTrasQuitar(sacar('a'))?.textContent).toBe('C')
  })
})

describe('apoyos', () => {
  it('primerEnfocable salta lo oculto y lo inerte', () => {
    document.body.innerHTML = '<div id="d"><div inert><button>no</button></div><button hidden>no</button><button>sí</button></div>'
    expect(primerEnfocable(document.getElementById('d'))?.textContent).toBe('sí')
  })
  it('estaEnUnaCapa reconoce diálogos y menús', () => {
    document.body.innerHTML = '<div role="alertdialog"><button id="a">a</button></div><button id="b">b</button>'
    expect(estaEnUnaCapa(document.getElementById('a')!)).toBe(true)
    expect(estaEnUnaCapa(document.getElementById('b')!)).toBe(false)
  })
  it('enfocar le pone tabindex -1 a un contenedor y le da el foco', () => {
    lista(1)
    const ul = document.querySelector('ul') as HTMLElement
    enfocar(ul)
    expect(document.activeElement).toBe(ul)
    expect(ul.getAttribute('tabindex')).toBe('-1')
  })
  it('contenedorDeLaLista nunca devuelve body', () => {
    document.body.innerHTML = '<p>x</p>'
    expect(contenedorDeLaLista(document.body)).toBeNull()
  })
})

describe('reemplazoDe (LS468c)', () => {
  const armar = (html: string) => {
    document.body.innerHTML = html
    return document.querySelector('ul') as HTMLElement
  }

  it('el agregado con el mismo data-* gana sobre el que ocupa el lugar', async () => {
    const { reemplazoDe } = await import('./foco-tras-quitar')
    const ul = armar('<ul><li><button data-tarea="7">Aprobar</button></li></ul>')
    const quitado = ul.firstElementChild as HTMLElement
    const foco = quitado.querySelector('button') as HTMLElement
    ul.removeChild(quitado)
    const a = document.createElement('li')
    a.innerHTML = '<button data-tarea="9">Otra</button>'
    const b = document.createElement('li')
    b.innerHTML = '<button data-tarea="7">Deshacer</button>'
    ul.append(a, b)
    expect(reemplazoDe(foco, quitado, [a, b], null, null)?.textContent).toBe('Deshacer')
  })

  it('data-slot y data-state no cuentan como identidad', async () => {
    const { reemplazoDe } = await import('./foco-tras-quitar')
    const ul = armar('<ul><li><button data-slot="button">Uno</button></li><li id="x"></li></ul>')
    const quitado = ul.firstElementChild as HTMLElement
    const foco = quitado.querySelector('button') as HTMLElement
    ul.removeChild(quitado)
    const nuevo = document.createElement('li')
    nuevo.innerHTML = '<button data-slot="button">Cualquiera</button>'
    ul.append(nuevo)
    // No hay vecinos que coincidan con la posición original (antes era el primero y ahora es el segundo): sin reemplazo claro.
    expect(reemplazoDe(foco, quitado, [nuevo], null, document.getElementById('x'))).toBeNull()
  })

  it('sin agregados no hay reemplazo', async () => {
    const { reemplazoDe } = await import('./foco-tras-quitar')
    const ul = armar('<ul><li><button>Uno</button></li></ul>')
    const quitado = ul.firstElementChild as HTMLElement
    expect(reemplazoDe(quitado.querySelector('button') as HTMLElement, quitado, [], null, null)).toBeNull()
  })
})
