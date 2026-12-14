import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS468 · El foco no cae en `<body>` cuando se va el control tocado (WCAG 2.4.3). Lo resuelve un solo mecanismo montado una vez en
 * `AppGuards` (que envuelve los dos grupos de rutas); esta guardia falla si alguien lo saca. Una guardia que mirara cada
 * botón de «quitar» daría falsos positivos (hay botones que se quedan, otros que cierran capas que ya manejan el foco).
 */
describe('LS468 · FocoTrasQuitar', () => {
  it('AppGuards lo monta', () => {
    const fuente = leerFuente('components/app-guards.tsx')
    expect(fuente).toMatch(/import \{ FocoTrasQuitar \} from '@\/components\/sistema\/foco-tras-quitar'/)
    expect(fuente).toMatch(/<FocoTrasQuitar \/>/)
  })
  it('el componente conecta y desconecta el mecanismo', () => {
    const fuente = leerFuente('components/sistema/foco-tras-quitar.tsx')
    expect(fuente).toMatch(/useEffect\(\(\) => conectarFocoTrasQuitar\(document\), \[\]\)/)
  })
})
