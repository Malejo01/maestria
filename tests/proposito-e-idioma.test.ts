/**
 * LS432 · Propósito de los campos (WCAG 1.3.5) e idioma de la página (3.1.1 / 3.1.2), con el compilador de TypeScript:
 *  - todo campo de texto (`input` de texto, `search`, `email`, `tel`…, `textarea`, y los `Input`/`Textarea`/`Campo` del sistema) declara
 *    `autoComplete`: el token que corresponde si pide un dato de la propia persona (nombre, mail, teléfono) y `off` si no (el nombre de
 *    una materia, de un grupo o de un alumno que carga el docente, un código, una respuesta);
 *  - los de mail y teléfono llevan su token; el nombre propio, `name`;
 *  - `autoComplete` solo usa tokens válidos;
 *  - `<html lang="es-AR">` en el layout raíz y en el de error global;
 *  - ningún texto de interfaz queda en inglés sin marcar con `lang="en"`.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')
const leer = (r: string) => leerFuente(join(RAIZ, r), 'utf8')

/**
 * CM5 · Filtros previos, para no armar el AST de lo que no puede decir nada:
 *  - campos: `campos()` solo mira `input`, `textarea`, `Input`, `Textarea` y `Campo`; sin una de esas etiquetas en el texto no hay campos;
 *  - inglés: el texto de un nodo JSX contiene el match de `INGLES`, así que si el archivo entero no lo tiene, ningún nodo lo tiene.
 * Un test más abajo comprueba que todo lo que el analizador encuentra tiene su pista. Los veredictos (solo para el inglés, que decide por
 * archivo): un archivo que ya pasó, con el mismo tamaño y fecha y la misma regla (este archivo entra en el nombre del caché), no se reabre.
 */
const PISTA_CAMPOS = /<(?:input|textarea|Input|Textarea|Campo)\b/
const INGLES = /\b(the|your|please|loading|failed|submit|click|tokens (in|out)|cancel)\b/i
const inglesYaBien = veredictos('idioma-ingles', __filename)

function recorrer(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) recorrer(ruta, salida)
    else if (/\.tsx$/.test(n) && !/\.test\.tsx$/.test(n)) salida.push(ruta)
  }
  return salida
}

/** Los envoltorios que pasan sus props tal cual al `<input>`: el campo real es quien los usa. */
const ENVOLTORIOS = new Set(['components/ui/input.tsx', 'components/ui/textarea.tsx', 'components/sistema/campo.tsx'])
const archivos = [...recorrer(join(RAIZ, 'app')), ...recorrer(join(RAIZ, 'components'))].filter((r) => !ENVOLTORIOS.has(rel(r)))

const NO_TEXTO = /^(date|datetime-local|number|checkbox|radio|file|range|hidden|time|month|week|color|submit|button|reset|image)$/
const TOKENS_VALIDOS = new Set(['off', 'on', 'name', 'honorific-prefix', 'given-name', 'additional-name', 'family-name', 'nickname', 'username', 'new-password', 'current-password', 'one-time-code', 'email', 'tel', 'tel-national', 'organization', 'street-address', 'postal-code', 'country-name', 'cc-name', 'cc-number', 'cc-exp', 'cc-csc', 'bday', 'url'])

type Campo = { archivo: string; linea: number; tag: string; tipo: string | null; autoComplete: string | null | 'dinamico'; inputMode: string | null; readOnly: boolean; spread: boolean }

export function campos(fuente: string, archivo = 'x.tsx'): Campo[] {
  const sf = ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Campo[] = []
  // `Campo` es el del sistema solo si el archivo lo importa de `components/sistema/campo` (hay otros `Campo` locales, de etiqueta + hijos).
  const campoDelSistema = /import\s*\{[^}]*\bCampo\b[^}]*\}\s*from\s*'@\/components\/sistema\/campo'/.test(fuente)
  const visitar = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName.getText(sf)
      if (['input', 'textarea', 'Input', 'Textarea'].includes(tag) || (tag === 'Campo' && campoDelSistema)) {
        const props = n.attributes.properties
        const attrs = props.filter(ts.isJsxAttribute)
        const valor = (k: string): string | null | 'dinamico' => {
          const a = attrs.find((x) => x.name.getText(sf) === k)
          if (!a) return null
          if (!a.initializer) return ''
          return ts.isStringLiteral(a.initializer) ? a.initializer.text : 'dinamico'
        }
        salida.push({
          archivo, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, tag, tipo: valor('type') as string | null,
          autoComplete: valor('autoComplete'), inputMode: valor('inputMode') as string | null,
          readOnly: attrs.some((x) => x.name.getText(sf) === 'readOnly'), spread: props.some(ts.isJsxSpreadAttribute),
        })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}

const esDeTexto = (c: Campo) => !c.readOnly && !c.spread && !(c.tipo && NO_TEXTO.test(c.tipo))
const todos = archivos.flatMap((a) => {
  const texto = leerFuente(a, 'utf8')
  return PISTA_CAMPOS.test(texto) ? campos(texto, rel(a)) : []
})

describe('LS432 · el lector de campos (autotest)', () => {
  it('lee tipo y autoComplete, y distingue campos de texto de fechas y números', () => {
    expect(campos("const A = () => <Campo label=\"x\" />")).toHaveLength(0)
    expect(campos("import { Campo } from '@/components/sistema/campo'\nconst A = () => <Campo etiqueta=\"x\" />")).toHaveLength(1)
    const c = campos('const A = () => <><input type="email" autoComplete="email" /><input type="date" /><textarea /><input readOnly /></>')
    expect(c.map((x) => [x.tipo, x.autoComplete])).toEqual([['email', 'email'], ['date', null], [null, null], [null, null]])
    expect(c.filter(esDeTexto)).toHaveLength(2)
  })
})

describe('LS432 · los filtros previos (autotest)', () => {
  it('el filtro de campos no esconde nada: todo lo que detecta `campos` tiene una pista en el texto', () => {
    for (const malo of [
      'const A = () => <input />',
      'const A = () => <textarea />',
      'const A = () => <Input />',
      'const A = () => <Textarea />',
      "import { Campo } from '@/components/sistema/campo'\nconst A = () => <Campo etiqueta=\"x\" />",
    ]) {
      expect(campos(malo), malo).not.toHaveLength(0)
      expect(PISTA_CAMPOS.test(malo), malo).toBe(true)
    }
  })

  it('el filtro de inglés es el mismo patrón que el análisis: un texto JSX que lo cumple lo cumple el archivo entero', () => {
    for (const malo of ['Please wait', 'Loading', 'Your name', 'tokens in', 'CANCEL']) expect(INGLES.test(`const A = () => <p>${malo}</p>`), malo).toBe(true)
  })
})

describe('LS432 · propósito de los campos', () => {
  it('encuentra los campos', () => expect(todos.length).toBeGreaterThan(100))

  it('todo campo de texto declara autoComplete (el token de la persona, o off si el dato no es suyo)', () => {
    const sin = todos.filter(esDeTexto).filter((c) => c.autoComplete === null).map((c) => `${c.archivo}:${c.linea} <${c.tag}>`)
    expect(sin, 'agregá autoComplete: «name»/«email»/«tel» si pide un dato de la propia persona; «off» si no').toEqual([])
  })

  it('los campos de mail y de teléfono llevan su token', () => {
    for (const c of todos.filter((x) => x.tipo === 'email' || x.inputMode === 'email')) expect(c.autoComplete, `${c.archivo}:${c.linea}`).toMatch(/^(email|off)$/)
    for (const c of todos.filter((x) => x.tipo === 'tel' || x.inputMode === 'tel')) expect(c.autoComplete, `${c.archivo}:${c.linea}`).toMatch(/^(tel|tel-national|off)$/)
    const ingreso = todos.find((c) => c.archivo === 'components/entrada/ingreso-con-email.tsx' && c.tipo === 'email')
    expect(ingreso?.autoComplete, 'el mail de quien ingresa es SU mail').toBe('email')
  })

  it('el nombre de quien entra con el link del grupo es su nombre (name); el de una materia, un grupo o un alumno cargado por el docente, no', () => {
    expect(leer('components/entrada/link-de-grupo.tsx')).toMatch(/autoComplete="name"/)
    for (const ruta of ['components/autodidacta/cambiar-nombre.tsx', 'components/docente/agregar-alumno.tsx', 'components/docente/grupo/crear-grupo.tsx']) {
      for (const c of todos.filter((x) => x.archivo === ruta && esDeTexto(x))) expect(c.autoComplete, `${ruta}:${c.linea} no es un dato de la propia persona`).toBe('off')
    }
  })

  it('autoComplete solo usa tokens válidos', () => {
    for (const c of todos) if (typeof c.autoComplete === 'string' && c.autoComplete !== 'dinamico') expect(TOKENS_VALIDOS.has(c.autoComplete), `${c.archivo}:${c.linea} «${c.autoComplete}»`).toBe(true)
  })

  it('las listas de excepciones están vacías: ningún campo se salta la regla', () => {
    expect(todos.filter(esDeTexto).filter((c) => c.autoComplete === null)).toEqual([])
  })
})

describe('LS432 · idioma', () => {
  it('el layout raíz y el de error global declaran es-AR', () => {
    expect(leer('app/layout.tsx')).toMatch(/lang="es-AR"/)
    expect(leer('app/global-error.tsx')).toMatch(/<html lang="es-AR">/)
  })

  it('el locale de las metadatos coincide (es_AR)', () => {
    expect(leer('app/layout.tsx')).toContain("locale: 'es_AR'")
  })

  it('ningún texto de interfaz está en inglés sin `lang="en"` (las palabras sueltas de nombres propios, como Moodle GIFT, no cuentan)', () => {
    const halladas: string[] = []
    for (const a of archivos) {
      const firma = inglesYaBien.medir(a) // antes de leer
      if (inglesYaBien.pasoYa(a, firma)) continue
      const texto = leerFuente(a, 'utf8')
      if (!INGLES.test(texto)) {
        inglesYaBien.anotar(a, firma)
        continue
      }
      const antes = halladas.length
      const sf = ts.createSourceFile(a, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
      const visitar = (n: ts.Node, enIngles: boolean) => {
        let marcado = enIngles
        if ((ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n))) {
          const o = ts.isJsxElement(n) ? n.openingElement : n
          if (o.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'lang')) marcado = true
        }
        if (ts.isJsxText(n) && !marcado && INGLES.test(n.getText(sf))) halladas.push(`${rel(a)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} «${n.getText(sf).trim().slice(0, 40)}»`)
        ts.forEachChild(n, (m) => visitar(m, marcado))
      }
      visitar(sf, false)
      if (halladas.length === antes) inglesYaBien.anotar(a, firma)
    }
    expect(halladas, 'traducí el texto o marcalo con lang="en"').toEqual([])
  })
})
