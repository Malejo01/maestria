import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * LS455 · El teclado correcto en el celular, con el compilador de TypeScript sobre el JSX real (complementa
 * `teclado-movil.test.ts`, que lee a mano los campos que ya conocía).
 *
 *  - un `type="number"` declara `inputMode` (los enteros llevan `numeric`);
 *  - un mail es `type="email"` con `inputMode="email"`;
 *  - todo campo de código (`autoCapitalize="characters"`) apaga el autocompletar y el corrector;
 *  - un campo con nombre propio (`autoComplete="name"` o de lista) declara `autoCapitalize="words"`;
 *  - un campo que manda con Enter declara su `enterKeyHint`, y el valor es uno de los válidos;
 *  - un campo cuyo nombre dice código, mail, edad, cantidad, nota, monto o cupo declara su teclado, o está en la lista con motivo.
 */
const RAIZ = path.resolve(__dirname, '..')
function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) salida.push(ruta)
  }
  return salida
}
const rel = (r: string) => path.relative(RAIZ, r).split(path.sep).join('/')

interface Campo {
  donde: string
  tag: string
  a: Record<string, string>
  enter: boolean
}
const TAGS = new Set(['input', 'Input', 'Campo', 'textarea', 'Textarea'])

function campos(fuente: string, nombre = 'x.tsx'): Campo[] {
  const sf = ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Campo[] = []
  const visitar = (n: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && TAGS.has(n.tagName.getText(sf))) {
      const a: Record<string, string> = {}
      let enter = false
      for (const p of n.attributes.properties) {
        if (!ts.isJsxAttribute(p)) continue
        const k = p.name.getText(sf)
        a[k] = !p.initializer ? 'true' : ts.isStringLiteral(p.initializer) ? p.initializer.text : `{${p.initializer.getText(sf)}}`
        if (k === 'onKeyDown' && /['"]Enter['"]/.test(p.initializer?.getText(sf) ?? '')) enter = true
      }
      salida.push({ donde: `${nombre}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, tag: n.tagName.getText(sf), a, enter })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}

const TODOS = [...archivos(path.join(RAIZ, 'components')), ...archivos(path.join(RAIZ, 'app'))].flatMap((f) =>
  campos(readFileSync(f, 'utf8'), rel(f)),
)
// Los envoltorios (`ui/input`, `sistema/campo`) pasan los atributos: no son un campo de la pantalla.
const DE_PANTALLA = TODOS.filter((c) => !/^components\/(ui\/(input|textarea)|sistema\/campo)\.tsx/.test(c.donde))
const sinLinea = (c: Campo) => c.donde.replace(/:\d+$/, '')

const ENTER_VALIDOS = new Set(['enter', 'done', 'go', 'next', 'previous', 'search', 'send'])

describe('LS455 · teclado del celular', () => {
  it('autotest: el lector ve los atributos', () => {
    const [c] = campos('export const a = <input type="number" inputMode="numeric" onKeyDown={(e) => { if (e.key === \'Enter\') x() }} />')
    expect(c.a.type).toBe('number')
    expect(c.a.inputMode).toBe('numeric')
    expect(c.enter).toBe(true)
    expect(campos('export const a = <input type="checkbox" />')[0].enter).toBe(false)
  })

  it('el inventario ve los campos de la aplicación', () => {
    expect(DE_PANTALLA.length).toBeGreaterThan(100)
  })

  it('un campo type="number" declara su inputMode', () => {
    const sin = DE_PANTALLA.filter((c) => c.a.type === 'number' && !c.a.inputMode).map((c) => c.donde)
    expect(sin, `type="number" sin inputMode: ${sin.join(', ')}`).toEqual([])
  })

  it('un campo con teclado decimal no es type="number" (la coma decimal de AR se rechaza)', () => {
    const mal = DE_PANTALLA.filter((c) => c.a.inputMode === 'decimal' && c.a.type === 'number').map((c) => c.donde)
    expect(mal).toEqual([])
  })

  it('un mail es type="email" con inputMode="email"', () => {
    const mails = DE_PANTALLA.filter((c) => c.a.autoComplete === 'email' || c.a.inputMode === 'email' || c.a.type === 'email')
    expect(mails.length).toBeGreaterThan(0)
    const mal = mails.filter((c) => c.a.type !== 'email' || c.a.inputMode !== 'email').map((c) => c.donde)
    expect(mal).toEqual([])
  })

  it('un campo de código apaga autocompletar y corrector', () => {
    const codigos = DE_PANTALLA.filter((c) => c.a.autoCapitalize === 'characters')
    expect(codigos.length).toBeGreaterThanOrEqual(7)
    const mal = codigos.filter((c) => c.a.autoComplete !== 'off' || c.a.spellCheck !== '{{false}}' && c.a.spellCheck !== '{false}').map((c) => c.donde)
    expect(mal, `Código sin autoComplete="off" y spellCheck={false}: ${mal.join(', ')}`).toEqual([])
  })

  it('un nombre propio declara autoCapitalize="words"', () => {
    const nombres = DE_PANTALLA.filter((c) => c.a.autoComplete === 'name')
    const mal = nombres.filter((c) => c.a.autoCapitalize !== 'words').map((c) => c.donde)
    expect(mal).toEqual([])
    // Los campos de nombre de persona o de carrera que no usan autoComplete="name" (son el nombre de otra persona).
    const POR_ARCHIVO = [
      'components/docente/agregar-alumno.tsx',
      'components/docente/ficha-pedagogica.tsx',
      'components/entrada/link-de-grupo.tsx',
      'components/curriculum-selector.tsx',
    ]
    for (const archivo of POR_ARCHIVO) {
      const hay = DE_PANTALLA.some((c) => sinLinea(c) === archivo && c.a.autoCapitalize === 'words')
      expect(hay, `${archivo} perdió su autoCapitalize="words"`).toBe(true)
    }
  })

  it('un campo que manda con Enter declara enterKeyHint', () => {
    const conEnter = DE_PANTALLA.filter((c) => c.enter)
    // LS452 pasó a <form> varios campos que mandaban con onKeyDown: ahí Enter lo maneja el formulario.
    expect(conEnter.length).toBeGreaterThan(1)
    const sin = conEnter.filter((c) => !c.a.enterKeyHint).map((c) => c.donde)
    expect(sin, `Enter sin enterKeyHint: ${sin.join(', ')}`).toEqual([])
  })

  it('todo enterKeyHint es un valor válido, y los buscadores dicen «search»', () => {
    const malos = DE_PANTALLA.filter((c) => c.a.enterKeyHint && !ENTER_VALIDOS.has(c.a.enterKeyHint)).map((c) => c.donde)
    expect(malos).toEqual([])
    const buscadores = DE_PANTALLA.filter((c) => c.a.type === 'search')
    expect(buscadores.length).toBeGreaterThan(2)
    expect(buscadores.filter((c) => c.a.enterKeyHint !== 'search').map((c) => c.donde)).toEqual([])
  })

  it('un campo textarea no declara enterKeyHint «send» ni «go» (Enter hace un renglón nuevo)', () => {
    const mal = DE_PANTALLA.filter((c) => /textarea/i.test(c.tag) && ['send', 'go'].includes(c.a.enterKeyHint)).map((c) => c.donde)
    expect(mal).toEqual([])
  })

  /** Campos cuyo nombre sugiere número, mail o código y que NO declaran teclado: con motivo. */
  const SIN_TECLADO_ESPECIAL: Record<string, string> = {}

  it('un campo cuyo id o etiqueta dice mail, edad, cantidad, monto, cupo o código declara su teclado', () => {
    const PIDE = /mail|correo|edad|cantidad|monto|cupo|intentos|c[oó]digo|\bcode\b/i
    const sospechosos = DE_PANTALLA.filter((c) => {
      const pista = [c.a.id, c.a.name, c.a['aria-label']].join(' ')
      return PIDE.test(pista) && !c.a.inputMode && !c.a.type && !c.a.autoCapitalize
    }).map((c) => c.donde)
    const sueltos = sospechosos.filter((d) => !(d in SIN_TECLADO_ESPECIAL))
    expect(sueltos, `Campo que parece mail/número/código sin teclado: ${sueltos.join(', ')}`).toEqual([])
    for (const d of Object.keys(SIN_TECLADO_ESPECIAL)) expect(sospechosos, `${d} ya no es una excepción`).toContain(d)
  })
})
