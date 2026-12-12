import { describe, expect, it } from 'vitest'
import { leerXml } from './moodle-xml-validar'
import { importarDeMoodle } from './importar-moodle'

/** LS381 · El Moodle XML que sube el docente lo lee un lector propio: sin DTD ni entidades externas, y sin colgarse con un archivo roto. */
describe('LS381 · leerXml con archivos hostiles o rotos', () => {
  it('un archivo cortado en medio de una etiqueta de cierre termina con un problema (no se cuelga)', () => {
    for (const roto of ['<a></ab', '<quiz><question></questio', '<a></', '<a></a', '<quiz></quiz']) {
      const r = leerXml(roto)
      expect(r.raiz, roto).toBeNull()
      expect(r.problemas.length, roto).toBeGreaterThan(0)
    }
  })

  it('un DOCTYPE con entidades (XXE y «billion laughs») se rechaza: no se declara ni se expande nada', () => {
    const xxe = '<?xml version="1.0"?><!DOCTYPE quiz [<!ENTITY x SYSTEM "file:///etc/passwd">]><quiz><question type="essay"><name><text>&x;</text></name></question></quiz>'
    const r = leerXml(xxe)
    expect(r.raiz).toBeNull()
    expect(r.problemas.join(' ')).toMatch(/Etiqueta inválida/)
    const laughs = `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">]><lolz>&lol2;</lolz>`
    expect(leerXml(laughs).raiz).toBeNull()
  })

  it('una entidad que no es de las cinco de XML ni numérica no se expande: queda como problema', () => {
    const r = leerXml('<quiz><question type="essay"><name><text>&lol9;</text></name></question></quiz>')
    expect(r.raiz).toBeNull()
    expect(r.problemas.join(' ')).toMatch(/suelto|desconocida/)
  })

  it('un anidado profundísimo se lee sin desbordar la pila (la lectura no es recursiva)', () => {
    const profundo = `${'<a>'.repeat(50_000)}${'</a>'.repeat(50_000)}`
    expect(leerXml(profundo).raiz?.nombre).toBe('a')
  })

  it('importar un XML hostil o cortado devuelve un aviso y ninguna pregunta, sin lanzar', () => {
    for (const contenido of ['<quiz><question type="essay"></questio', '<!DOCTYPE x [<!ENTITY a "b">]><quiz/>', '<', '<<<<>>>>']) {
      const r = importarDeMoodle(contenido)
      expect(r.preguntas).toEqual([])
      expect(r.salteadas.length).toBeGreaterThan(0)
    }
  })
})
