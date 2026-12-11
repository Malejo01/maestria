/**
 * LS111 · Un `<button>` sin `type` dentro de un `<form>` hace submit: es el tipo por defecto del HTML. `Boton` (del
 * sistema) ya pone `type="button"` solo, pero `<button>` y el `Button` de shadcn (`components/ui/button.tsx`) no.
 *
 * Chequeo léxico, mismo enfoque que tests/sistema-de-diseno.test.ts: lee `app/` y `components/` (menos los primitivos
 * vendored de `components/ui/` y los tests) y falla si un `<button>` o `<Button>` sin `type` cae entre `<form` y
 * `</form>` del MISMO archivo. Un botón que otro componente dibuja adentro de un form no se ve desde acá.
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

export type BotonSuelto = { linea: number; etiqueta: string }

/**
 * Saca los comentarios sin mover los saltos de línea, para que los números de línea sigan valiendo. Respeta los strings:
 * un `//` o un `/*` adentro de `'//cdn'` no es un comentario. Los strings con ' o " terminan en el fin de línea, así un
 * apóstrofe suelto en el texto de un JSX no se come el resto del archivo. Un `//` pegado a un `:` (`https://`) no cuenta.
 */
function sinComentarios(fuente: string): string {
  let salida = ''
  let comilla: string | null = null
  for (let i = 0; i < fuente.length; i++) {
    const c = fuente[i]
    const sig = fuente[i + 1]
    if (comilla) {
      salida += c
      if (c === '\\' && sig !== undefined) {
        salida += sig
        i++
      } else if (c === comilla || (c === '\n' && comilla !== '`')) comilla = null
    } else if (c === '"' || c === "'" || c === '`') {
      comilla = c
      salida += c
    } else if (c === '/' && sig === '*') {
      const fin = fuente.indexOf('*/', i + 2)
      const hasta = fin < 0 ? fuente.length : fin + 2
      salida += fuente.slice(i, hasta).replace(/[^\n]/g, ' ')
      i = hasta - 1
    } else if (c === '/' && sig === '/' && fuente[i - 1] !== ':') {
      let hasta = fuente.indexOf('\n', i)
      if (hasta < 0) hasta = fuente.length
      salida += ' '.repeat(hasta - i)
      i = hasta - 1
    } else salida += c
  }
  return salida
}

/**
 * Lee la etiqueta que arranca en `desde` hasta su `>` (el primero fuera de llaves y de comillas, no el de `=>`).
 * Devuelve `plano`: la etiqueta con lo de adentro de las llaves y de las comillas en blanco, para buscar `type=` sólo
 * entre los atributos directos; y si hay un `{...x}` directo (un spread como atributo, no `style={{ ...x }}`).
 */
function leerEtiqueta(s: string, desde: number): { fin: number; plano: string; spread: boolean } {
  let llaves = 0
  let comilla: string | null = null
  let plano = ''
  let spread = false
  for (let i = desde; i < s.length; i++) {
    const c = s[i]
    if (comilla) {
      if (c === comilla && s[i - 1] !== '\\') {
        comilla = null
        plano += c
      } else plano += c === '\n' ? c : ' '
    } else if (c === '"' || c === "'" || c === '`') {
      comilla = c
      plano += c
    } else if (c === '{') {
      if (llaves === 0 && /^\{\s*\.\.\./.test(s.slice(i, i + 12))) spread = true
      llaves++
      plano += c
    } else if (c === '}') {
      llaves--
      plano += c
    } else if (c === '>' && llaves === 0 && s[i - 1] !== '=') return { fin: i, plano, spread }
    else plano += llaves > 0 && c !== '\n' ? ' ' : c
  }
  return { fin: s.length, plano, spread }
}

/**
 * Los `<button>` y `<Button>` sin `type` que caen dentro de un `<form>` del texto. Una etiqueta con un `{...props}` como
 * atributo directo no se marca: el `type` puede venir en el spread y desde acá no se sabe. (`style={{ ...x }}` no cuenta.)
 */
export function botonesSinTypeEnForms(fuente: string): BotonSuelto[] {
  const s = sinComentarios(fuente)
  const forms: Array<[number, number]> = []
  for (const m of s.matchAll(/<form\b/g)) {
    const cierre = s.indexOf('</form>', m.index)
    forms.push([m.index, cierre < 0 ? s.length : cierre])
  }
  if (forms.length === 0) return []
  const sueltos: BotonSuelto[] = []
  for (const m of s.matchAll(/<(button|Button)\b/g)) {
    const inicio = m.index
    if (!forms.some(([a, b]) => inicio > a && inicio < b)) continue
    const { fin, plano, spread } = leerEtiqueta(s, inicio + m[0].length)
    if (spread || /\btype\s*=/.test(plano)) continue
    const etiqueta = s.slice(inicio, fin)
    sueltos.push({ linea: s.slice(0, inicio).split('\n').length, etiqueta: etiqueta.replace(/\s+/g, ' ').slice(0, 100) })
  }
  return sueltos
}

describe('el detector de botones sin type dentro de un form', () => {
  it('marca un <button> sin type dentro de un form', () => {
    const r = botonesSinTypeEnForms('<form onSubmit={x}>\n  <button onClick={y}>Mandar</button>\n</form>')
    expect(r).toEqual([{ linea: 2, etiqueta: '<button onClick={y}' }])
  })

  it('marca también el <Button> de shadcn', () => {
    expect(botonesSinTypeEnForms('<form><Button variant="outline">Hola</Button></form>')).toHaveLength(1)
  })

  it('deja pasar un botón con type (button, submit o reset)', () => {
    expect(botonesSinTypeEnForms('<form><button type="button">a</button><button type="submit">b</button><Button type="reset">c</Button></form>')).toEqual([])
  })

  it('deja pasar el <Boton> del sistema: pone type="button" solo', () => {
    expect(botonesSinTypeEnForms('<form><Boton onClick={x}>a</Boton></form>')).toEqual([])
  })

  it('no mira lo que está fuera del form (antes ni después)', () => {
    const fuente = '<button onClick={a}>antes</button>\n<form><input /></form>\n<button onClick={b}>después</button>'
    expect(botonesSinTypeEnForms(fuente)).toEqual([])
  })

  it('con dos forms mira los dos, y no cuenta el hueco entre ellos', () => {
    const fuente = '<form><button>uno</button></form>\n<div><button>hueco</button></div>\n<form><button>dos</button></form>'
    expect(botonesSinTypeEnForms(fuente).map((b) => b.linea)).toEqual([1, 3])
  })

  it('una etiqueta en varias líneas, con una flecha `=>` adentro, se lee entera y encuentra el type al final', () => {
    const fuente = '<form>\n  <button\n    onClick={() => hacer()}\n    className="a"\n    type="button"\n  >x</button>\n</form>'
    expect(botonesSinTypeEnForms(fuente)).toEqual([])
  })

  it('una etiqueta en varias líneas sin type se marca en la línea donde arranca', () => {
    const fuente = '<form>\n  <button\n    onClick={() => hacer()}\n    className="a"\n  >x</button>\n</form>'
    expect(botonesSinTypeEnForms(fuente).map((b) => b.linea)).toEqual([2])
  })

  it('un `type` que sólo aparece en el texto del botón no cuenta', () => {
    expect(botonesSinTypeEnForms('<form><button onClick={x}>type="submit"</button></form>')).toHaveLength(1)
  })

  it('no mira lo comentado', () => {
    const fuente = '<form>\n  {/* <button>viejo</button> */}\n  // <button>otro</button>\n</form>'
    expect(botonesSinTypeEnForms(fuente)).toEqual([])
  })

  it('con {...props} no se sabe si trae el type: no se marca', () => {
    expect(botonesSinTypeEnForms('<form><button {...props}>x</button></form>')).toEqual([])
  })

  it('un spread que no es un atributo directo (style={{ ...x }}) no cuenta: el botón sin type se marca', () => {
    expect(botonesSinTypeEnForms('<form><button style={{ ...a }} onClick={x}>x</button></form>')).toHaveLength(1)
    expect(botonesSinTypeEnForms('<form><button className={cn({ ...a })}>x</button></form>')).toHaveLength(1)
  })

  it('un spread directo, antes o después de otros atributos, sí se saltea', () => {
    expect(botonesSinTypeEnForms('<form><button className="a" {...props} onClick={x}>x</button></form>')).toEqual([])
  })

  it('un `type=` adentro de un valor (un string o una expresión) no es el atributo type', () => {
    expect(botonesSinTypeEnForms('<form><button className="a type=b" data-x={f(\'type=1\')}>x</button></form>')).toHaveLength(1)
  })

  it('un `//` o un `/*` adentro de un string no es un comentario: no se come el type que sigue', () => {
    expect(botonesSinTypeEnForms("<form><button onClick={() => ir('//cdn')} type=\"button\">x</button></form>")).toEqual([])
    expect(botonesSinTypeEnForms("<form><button onClick={() => ir('/*')} type=\"button\">x</button></form>")).toEqual([])
  })

  it('un comentario de verdad sigue sin contar, y un apóstrofe suelto en el texto no se come el resto', () => {
    const fuente = "<form>\n  <p>No hay nada, don't worry</p>\n  {/* <button>viejo</button> */}\n  <button onClick={x}>nuevo</button>\n</form>"
    expect(botonesSinTypeEnForms(fuente).map((b) => b.linea)).toEqual([4])
  })

  it('sin ningún form no hay nada que mirar', () => {
    expect(botonesSinTypeEnForms('<div><button>x</button></div>')).toEqual([])
  })
})

const RAIZ = join(__dirname, '..')

function archivosTsx(carpeta: string, salida: string[] = []): string[] {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    if (entrada.name === 'node_modules' || entrada.name === '.next') continue
    const ruta = join(carpeta, entrada.name)
    if (entrada.isDirectory()) archivosTsx(ruta, salida)
    else if (entrada.name.endsWith('.tsx') && !/\.(test|spec)\./.test(entrada.name)) salida.push(ruta)
  }
  return salida
}

describe('LS111 · botones sin type dentro de un form', () => {
  const archivos = ['app', 'components']
    .flatMap((carpeta) => archivosTsx(join(RAIZ, carpeta)))
    .filter((ruta) => !relative(RAIZ, ruta).replace(/\\/g, '/').startsWith('components/ui/'))

  it('se están leyendo los archivos (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(100)
    expect(archivos.some((f) => f.replace(/\\/g, '/').endsWith('components/docente/ficha-alumno.tsx'))).toBe(true)
  })

  it('ningún <button> ni <Button> sin type cae dentro de un <form> del mismo archivo', () => {
    const hallazgos = archivos.flatMap((ruta) =>
      botonesSinTypeEnForms(leerFuente(ruta, 'utf8')).map((b) => `${relative(RAIZ, ruta).replace(/\\/g, '/')}:${b.linea}  ${b.etiqueta}`),
    )
    expect(hallazgos, `Un botón sin type dentro de un form hace submit. Ponele type="button" (o "submit" si es el envío):\n${hallazgos.join('\n')}`).toEqual([])
  })
})
