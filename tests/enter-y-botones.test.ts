import { describe, it, expect } from 'vitest'
import ts from 'typescript'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * LS452 · Enter y los botones dentro de formularios.
 *  1. Todo `<button>` / `<Button>` (shadcn, que no trae `type`) dentro de un `<form>` declara `type`: sin él es «enviar» y
 *     manda el formulario sin querer. (`Boton` del sistema ya trae `type="button"` por defecto.)
 *  2. Lo que tiene un campo de texto más un botón con `onClick` y no es un `<form>` se manda con Enter por un `<form onSubmit>`.
 *     Los archivos de abajo son la excepción, cada uno con su motivo.
 *  3. Enter en un `<textarea>` no manda: ningún textarea maneja Enter por su cuenta.
 */
const RAIZ = process.cwd()

const SIN_FORMULARIO: Record<string, string> = {
  'components/admin/compartir-programa.tsx': 'el código solo alimenta «Copiar link»: no hay nada que enviar',
  'components/admin/links-por-canal.tsx': 'el canal solo alimenta «Copiar»: no hay nada que enviar',
  'components/admin/editor-de-programa.tsx': 'editor de varios campos con «Guardar» aparte: Enter en un campo suelto no debe guardar',
  'components/caparazon/buscador-de-la-barra.tsx': 'combobox: Enter elige el resultado activo (onKeyDown), no envía',
  'components/docente/grupo/crear-grupo.tsx': 'diálogo: Enter crea con onKeyDown (y no durante una composición de teclado); pendiente de pasar a form dentro del diálogo (LS452b)',
  'components/temario/panel-temario.tsx': 'Enter agrega el tema con onKeyDown (preventDefault): no hay un envío único del panel',
  'components/docente/mis-materias.tsx': 'filtros que actúan al escribir: no hay envío',
  'components/curriculum-selector.tsx': 'campos de un selector en pasos: no hay un envío único (pendiente de revisar, LS452b)',
  'components/docente/armar-diagnostico.tsx': 'diálogo de varias secciones con «Armar» al final: Enter en el título no debe armar (pendiente de decidir, LS452b)',
  'components/docente/correcciones.tsx': 'nota y devolución de una corrección, con botones de «Sugerir» y «Guardar»: pendiente de decidir (LS452b)',
  'components/docente/editar-guardada.tsx': 'editor de varios campos con «Guardar» aparte (pendiente de revisar, LS452b)',
  'components/docente/revisar-cuestionario.tsx': 'editor de preguntas con «Guardar» aparte (pendiente de revisar, LS452b)',
  'components/program-file-import.tsx': 'campos de una vista previa editable con botones aparte (pendiente de revisar, LS452b)',
  'components/quiz-answer-inputs/multiple-choice-input.tsx': 'el campo es una opción «Otra»: se responde con «Verificar»/«Siguiente» del motor, que tiene sus atajos',
  'components/quiz-mode-dialog.tsx': 'cantidad de preguntas dentro del diálogo de modo, con «Empezar» al final (pendiente de decidir, LS452b)',
  'components/share-quiz-dialog.tsx': 'diálogo de varios campos con «Mandar» al final (pendiente de decidir, LS452b)',
  'components/teacher-quiz-review.tsx': 'editor de preguntas con muchos campos y «Guardar» aparte: Enter en un campo suelto no debe guardar',
}

/** Textareas que tocan Enter para BLOQUEARLO (campo de una línea): ninguno lo usa para mandar. */
const TEXTAREA_QUE_BLOQUEA_ENTER = ['components/admin/campo-de-una-linea.tsx']

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return ['node_modules', '.next', '.claude'].includes(nombre) ? [] : archivos(ruta)
    return /\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre) ? [ruta] : []
  })
}

type Hallazgos = { botonesSinType: string[]; campoConBotonSinForm: boolean; textareaConEnter: string[] }

function analizar(ruta: string): Hallazgos {
  const codigo = readFileSync(ruta, 'utf8')
  const sf = ts.createSourceFile(ruta, codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const linea = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
  const esElemento = (n: ts.Node): n is ts.JsxElement | ts.JsxSelfClosingElement => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)
  const abre = (n: ts.JsxElement | ts.JsxSelfClosingElement) => (ts.isJsxElement(n) ? n.openingElement : n)
  const atributo = (o: ts.JsxOpeningLikeElement, nombre: string) => o.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === nombre)
  const esForm = (t: string) => t === 'form' || t === 'motion.form'
  const h: Hallazgos = { botonesSinType: [], campoConBotonSinForm: false, textareaConEnter: [] }

  function tieneBotonConClic(n: ts.Node): boolean {
    let hay = false
    const ver = (c: ts.Node) => {
      if (esElemento(c)) {
        const o = abre(c)
        if (['button', 'Button', 'Boton'].includes(o.tagName.getText()) && atributo(o, 'onClick')) hay = true
      }
      ts.forEachChild(c, ver)
    }
    ts.forEachChild(n, ver)
    return hay
  }

  function ver(n: ts.Node, enForm: boolean, ancestros: { conBoton: boolean }[]) {
    let dentro = enForm
    let propio: { conBoton: boolean } | null = null
    if (esElemento(n)) {
      const o = abre(n)
      const tag = o.tagName.getText()
      if (esForm(tag)) dentro = true
      if (enForm && ['button', 'Button'].includes(tag) && !atributo(o, 'type') && !atributo(o, 'asChild')) h.botonesSinType.push(`${tag}@${linea(o)}`)
      if (['textarea', 'Textarea'].includes(tag)) {
        const k = atributo(o, 'onKeyDown')
        if (k && /Enter/.test(k.getText()) && !/shiftKey|ctrlKey|metaKey/.test(k.getText())) h.textareaConEnter.push(`${tag}@${linea(o)}`)
      }
      if (['input', 'Input', 'CampoDeUnaLinea', 'Campo'].includes(tag) && !dentro && !atributo(o, 'readOnly') && !atributo(o, 'multilinea')) {
        const t = atributo(o, 'type')
        const tipo = t?.initializer ? t.initializer.getText() : '"text"'
        if (/text|email|number|tel|password|url/.test(tipo) && ancestros.some((a) => a.conBoton)) h.campoConBotonSinForm = true
      }
      if (!esForm(tag)) propio = { conBoton: ts.isJsxElement(n) && tieneBotonConClic(n) }
    }
    ts.forEachChild(n, (c) => ver(c, dentro, propio ? [...ancestros, propio] : ancestros))
  }
  ver(sf, false, [])
  return h
}

const todos = ['app', 'components'].flatMap((c) => archivos(join(RAIZ, c))).map((ruta) => ({ archivo: relative(RAIZ, ruta).replace(/\\/g, '/'), ...analizar(ruta) }))

describe('LS452 · Enter y los botones', () => {
  it('todo botón dentro de un formulario declara su type', () => {
    expect(todos.filter((t) => t.botonesSinType.length).map((t) => `${t.archivo}: ${t.botonesSinType.join(', ')}`)).toEqual([])
  })

  it('un campo de texto con un botón de acción se manda con <form onSubmit>, salvo los de la lista', () => {
    const sueltos = todos.filter((t) => t.campoConBotonSinForm && !SIN_FORMULARIO[t.archivo]).map((t) => t.archivo)
    expect(sueltos).toEqual([])
  })

  it('la lista de excepciones no tiene archivos que ya no hacen falta, y cada uno dice su motivo', () => {
    for (const [archivo, motivo] of Object.entries(SIN_FORMULARIO)) {
      expect(motivo.length, archivo).toBeGreaterThan(15)
      expect(todos.find((t) => t.archivo === archivo)?.campoConBotonSinForm, `${archivo} ya no hace falta en la lista`).toBe(true)
    }
  })

  it('Enter en un textarea no manda: ninguno maneja Enter por su cuenta', () => {
    expect(todos.filter((t) => t.textareaConEnter.length && !TEXTAREA_QUE_BLOQUEA_ENTER.includes(t.archivo)).map((t) => `${t.archivo}: ${t.textareaConEnter.join(', ')}`)).toEqual([])
  })
})
