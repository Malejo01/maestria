// @vitest-environment jsdom
/**
 * L67-6 · Las landings son `force-static`: el HTML se arma sin la URL del anuncio. Al hidratar, React no corrige atributos, así
 * que el `href` del botón tiene que cambiar DESPUÉS de hidratar o las UTM no llegan al link (copiarlo, abrirlo en otra pestaña).
 */
import { act, cleanup } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

let parametros = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(parametros) }))

import { EmpezarAlumnos } from '@/components/alumnos/empezar-alumnos'
import { EmpezarCursos } from '@/components/cursos/empezar-cursos'
import { EmpezarProfes } from '@/components/entrada/empezar-profes'
import { EmpezarInstitutos } from '@/components/institutos/empezar-institutos'

const UTM = 'utm_source=instagram&utm_medium=paid&utm_campaign=eqa&utm_content=c1'

let raiz: Root | null = null
afterEach(() => {
  act(() => raiz?.unmount())
  raiz = null
  document.body.innerHTML = ''
  parametros = ''
  cleanup()
})

describe('L67-6 · el botón de la landing estática lleva las UTM en el href', () => {
  it.each([
    ['/profes y /profes/a1–a3', EmpezarProfes],
    ['/alumnos', EmpezarAlumnos],
    ['/cursos', EmpezarCursos],
    ['/institutos', EmpezarInstitutos],
  ])('%s', async (_ruta, Boton) => {
    const contenedor = document.body.appendChild(document.createElement('div'))
    parametros = '' // el build: sin la URL
    contenedor.innerHTML = renderToString(<Boton texto="Empezar" />)
    const href = () => new URL(contenedor.querySelector('a')!.getAttribute('href')!, 'http://base.invalid').searchParams
    expect(href().get('utm_source')).toBeNull()

    parametros = UTM // el navegador: la URL del anuncio
    await act(async () => {
      raiz = hydrateRoot(contenedor, <Boton texto="Empezar" />, { onRecoverableError: () => {} })
    })
    expect(Object.fromEntries(href())).toMatchObject(Object.fromEntries(new URLSearchParams(UTM)))
  })
})
