import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import * as textos from '@/lib/textos'

/**
 * LS471 (WCAG 3.3.2 y 1.3.1) · Campos obligatorios. El patrón visible del repo es el inverso: lo que es opcional dice «(opcional)» en su
 * etiqueta (el único asterisco es el de la carrera del selector, con `aria-hidden`); lo que no lo dice, es obligatorio. Para el lector de
 * pantalla, lo obligatorio lleva `required` o `aria-required="true"`.
 *
 *  1. Un campo con validación (declara `aria-invalid`, recibe `error` en `Campo` o spread de `propsDeError`) está marcado como obligatorio,
 *     o figura en `VALIDADO_PERO_OPCIONAL` con el motivo (se valida el formato, no que esté lleno).
 *  2. Nunca `aria-required="false"`.
 *  3. Un campo marcado obligatorio no tiene «(opcional)» en su etiqueta (`etiqueta` de `Campo` o `aria-label`).
 *
 * NO se verifica el inverso (un campo validado pero opcional cuya etiqueta no dice «(opcional)»): LS487 lo probó y ninguno de esos campos
 * tiene la etiqueta como texto legible en el propio elemento (va en un `<label htmlFor>` con `useId`), así que la regla no evaluaba nada.
 * Eso lo cubre la lista `VALIDADO_PERO_OPCIONAL`, con su motivo, y la revisión.
 */
const RAIZ = join(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(n) && !/\.test\.tsx$/.test(n)) salida.push(ruta)
  }
  return salida
}

const CAMPOS = ['input', 'textarea', 'select', 'Input', 'Textarea', 'Campo']

export interface HallazgoDeCampo {
  linea: number
  etiqueta: string
  valida: boolean
  marcado: boolean
  ariaRequiredFalso: boolean
  textoDeEtiqueta: string | null
}

/** Resuelve `T.nombre.etiqueta` con los alias de `import { X as T } from '@/lib/textos'` del archivo; null si no se puede. */
function textoDe(expresion: ts.Expression, fuente: ts.SourceFile, alias: Map<string, string>): string | null {
  if (ts.isStringLiteralLike(expresion)) return expresion.text
  const camino: string[] = []
  let actual: ts.Expression = expresion
  while (ts.isPropertyAccessExpression(actual)) {
    camino.unshift(actual.name.text)
    actual = actual.expression
  }
  if (!ts.isIdentifier(actual)) return null
  let valor: unknown = (textos as Record<string, unknown>)[alias.get(actual.text) ?? actual.text]
  for (const parte of camino) valor = (valor as Record<string, unknown> | undefined)?.[parte]
  void fuente
  return typeof valor === 'string' ? valor : null
}

export function camposDeUnArchivo(texto: string, nombre = 'x.tsx'): HallazgoDeCampo[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const alias = new Map<string, string>()
  fuente.forEachChild((n) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && n.moduleSpecifier.text === '@/lib/textos') {
      const enlaces = n.importClause?.namedBindings
      if (enlaces && ts.isNamedImports(enlaces)) for (const e of enlaces.elements) alias.set(e.name.text, (e.propertyName ?? e.name).text)
    }
  })
  const salida: HallazgoDeCampo[] = []
  const visitar = (nodo: ts.Node) => {
    if (ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) {
      const etiqueta = nodo.tagName.getText(fuente)
      if (CAMPOS.includes(etiqueta)) {
        const props = nodo.attributes.properties
        const atributos = props.filter(ts.isJsxAttribute)
        const nombres = atributos.map((a) => a.name.getText(fuente))
        const tipo = atributos.find((a) => a.name.getText(fuente) === 'type')
        const t = tipo?.initializer && ts.isStringLiteral(tipo.initializer) ? tipo.initializer.text : null
        const sinTexto = (etiqueta === 'input' || etiqueta === 'Input') && t !== null && ['checkbox', 'radio', 'file', 'range', 'hidden', 'submit', 'button', 'color'].includes(t)
        if (!sinTexto) {
          const spreads = props.filter(ts.isJsxSpreadAttribute).map((s) => s.expression.getText(fuente))
          const falso = atributos.find((a) => a.name.getText(fuente) === 'aria-required')
          // LS487 · «falso» en cualquiera de sus formas: "false", 'false', {false}, {"false"}, {'false'}.
          const esFalso = (() => {
            const i = falso?.initializer
            if (!i) return false
            if (ts.isStringLiteral(i)) return i.text === 'false'
            if (ts.isJsxExpression(i) && i.expression) return i.expression.kind === ts.SyntaxKind.FalseKeyword || (ts.isStringLiteralLike(i.expression) && i.expression.text === 'false')
            return false
          })()
          const textoAtributo = (n: string) => {
            const a = atributos.find((x) => x.name.getText(fuente) === n)
            const i = a?.initializer
            if (!i) return null
            if (ts.isStringLiteral(i)) return i.text
            if (ts.isJsxExpression(i) && i.expression) return textoDe(i.expression, fuente, alias)
            return null
          }
          salida.push({
            linea: fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1,
            etiqueta,
            valida: nombres.includes('aria-invalid') || (etiqueta === 'Campo' && nombres.includes('error')) || spreads.some((s) => /propsDeError/.test(s)),
            marcado: nombres.includes('required') || (nombres.includes('aria-required') && !esFalso),
            ariaRequiredFalso: esFalso,
            textoDeEtiqueta: textoAtributo('etiqueta') ?? textoAtributo('aria-label'),
          })
        }
      }
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return salida
}

/** Campos que se validan pero no son obligatorios: lo que se valida es el formato (o que no se pase de un tope), no que estén llenos. */
const VALIDADO_PERO_OPCIONAL: Record<string, { campos: number; motivo: string }> = {
  'app/(publica)/preparar/empezar-con-el-programa.tsx': { campos: 1, motivo: 'La fecha del examen: o se elige una fecha o se marca «Todavía no sé». Una de las dos, no cada una.' },
  'components/autodidacta/sumar-temas.tsx': { campos: 1, motivo: 'CO1 · El nombre de la unidad nueva es opcional: vacío queda «Unidad N». La unidad y los temas sí llevan aria-required.' },
  'components/docente/agregar-alumno.tsx': { campos: 2, motivo: '«Otro» y la fecha de la preparación son opcionales; la fecha solo se valida si se escribe.' },
  'components/docente/campo-de-cierre.tsx': { campos: 1, motivo: '«Hasta»: opcional al mandar; en «Cambiar la fecha» el botón queda apagado sin fecha.' },
  'components/docente/correcciones.tsx': { campos: 1, motivo: 'La nota para el alumno es opcional («Nota para el alumno (opcional)»); solo se valida que sea un número.' },
  'components/docente/editor-preparacion.tsx': { campos: 3, motivo: 'La preparación (materia de examen, otro, fecha) se guarda completa o vacía: cada dato es opcional.' },
  'components/docente/ficha-alumno.tsx': { campos: 1, motivo: 'El contexto del alumno es opcional: vacío lo borra.' },
  'components/entrada/bienvenida.tsx': { campos: 1, motivo: 'El código del grupo es opcional en la bienvenida.' },
  'components/institucion/invitar-docente.tsx': { campos: 1, motivo: 'L62-6 · «¿Para quién es? (opcional)»: solo se valida lo que se escribe.' },
  'components/pagos/resumen-de-pago.tsx': { campos: 1, motivo: '«Código de descuento (opcional)».' },
  'components/portal/pedir-materia.tsx': { campos: 1, motivo: 'BW1b · «Tu email (opcional)»: solo se valida que parezca una dirección si lo escribió.' },
  'components/share-quiz-dialog.tsx': { campos: 2, motivo: 'El límite de intentos (vacío es sin tope) y «Desde» (opcional): solo se valida lo que se escribe.' },
  'components/teacher-quiz-review.tsx': { campos: 1, motivo: 'La respuesta numérica de la edición: `aria-invalid` solo si hay texto que no es un número; el vacío lo resuelve el editor al guardar la pregunta.' },
}

const todos = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))]
  .map((r) => ({ ruta: relative(RAIZ, r).replace(/\\/g, '/'), fuente: readFileSync(r, 'utf8') }))
  .filter((a) => !a.ruta.startsWith('components/ui/'))

describe('LS471 · campos obligatorios', () => {
  it('lee un campo con validación sin marca', () => {
    const [c] = camposDeUnArchivo('const a = <input aria-invalid={x} />')
    expect(c).toMatchObject({ valida: true, marcado: false })
    expect(camposDeUnArchivo('const a = <input aria-required="true" aria-invalid={x} />')[0]).toMatchObject({ valida: true, marcado: true })
    expect(camposDeUnArchivo('const a = <input required />')[0]).toMatchObject({ marcado: true })
    expect(camposDeUnArchivo('const a = <input aria-required="false" />')[0]).toMatchObject({ ariaRequiredFalso: true, marcado: false })
    // LS487 · las otras formas de decir «falso» también cuentan como prohibidas.
    for (const forma of ["aria-required={false}", "aria-required='false'", "aria-required={'false'}", 'aria-required={"false"}']) {
      expect(camposDeUnArchivo(`const a = <input ${forma} />`)[0], forma).toMatchObject({ ariaRequiredFalso: true, marcado: false })
    }
    expect(camposDeUnArchivo('const a = <input aria-required={x} />')[0]).toMatchObject({ ariaRequiredFalso: false, marcado: true })
  })

  it('todo campo con validación está marcado como obligatorio o figura como opcional con motivo', () => {
    const cuenta: Record<string, number> = {}
    for (const { ruta, fuente } of todos) {
      const sin = camposDeUnArchivo(fuente, ruta).filter((c) => c.valida && !c.marcado).length
      if (sin > 0) cuenta[ruta] = sin
    }
    const esperado = Object.fromEntries(Object.entries(VALIDADO_PERO_OPCIONAL).map(([r, v]) => [r, v.campos]))
    expect(cuenta, 'campos validados sin `required` / `aria-required` (márcalos o anotá por qué son opcionales)').toEqual(esperado)
  })

  it('nunca aria-required="false"', () => {
    const mal = todos.flatMap(({ ruta, fuente }) => camposDeUnArchivo(fuente, ruta).filter((c) => c.ariaRequiredFalso).map((c) => `${ruta}:${c.linea}`))
    expect(mal).toEqual([])
  })

  it('un campo obligatorio no dice «(opcional)» en su etiqueta', () => {
    const mal = todos.flatMap(({ ruta, fuente }) =>
      camposDeUnArchivo(fuente, ruta)
        .filter((c) => c.marcado && c.textoDeEtiqueta && /\(opcional\)/i.test(c.textoDeEtiqueta))
        .map((c) => `${ruta}:${c.linea} «${c.textoDeEtiqueta}»`),
    )
    expect(mal).toEqual([])
  })
})
