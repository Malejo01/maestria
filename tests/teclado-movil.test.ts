import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS382 · El teclado del celular. Cada campo pide el teclado que corresponde (`type`, `inputMode`), no autocompleta
 * lo que no se repite (respuestas del quiz, códigos), no corrige ni capitaliza un código, y la tecla de enviar dice
 * lo que hace (`enterKeyHint`). La respuesta numérica sigue siendo `type="text"` con `inputMode="decimal"`: un
 * `type="number"` rechaza la coma decimal en varios navegadores.
 */
const RAIZ = path.resolve(__dirname, '..')

interface Etiqueta { archivo: string; linea: number; nombre: string; texto: string }

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

/** Cada `<input>`, `<textarea>` y `<Campo>` con su texto completo (los `{…}` y las comillas no cortan la etiqueta). */
function etiquetas(codigo: string, archivo: string): Etiqueta[] {
  const salida: Etiqueta[] = []
  const re = /<(input|textarea|Campo|CampoCodigo)\b/g
  let m: RegExpExecArray | null
  while ((m = re.exec(codigo))) {
    let i = m.index + m[0].length
    let prof = 0
    let comilla: string | null = null
    for (; i < codigo.length; i++) {
      const c = codigo[i]
      if (comilla) {
        if (c === comilla && codigo[i - 1] !== '\\') comilla = null
        continue
      }
      if (c === '"' || c === "'" || c === '`') comilla = c
      else if (c === '{') prof++
      else if (c === '}') prof--
      else if (c === '>' && prof === 0 && codigo[i - 1] !== '=') break
    }
    salida.push({ archivo, linea: codigo.slice(0, m.index).split('\n').length, nombre: m[1], texto: codigo.slice(m.index, i + 1) })
  }
  return salida
}

const sinComentarios = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const atributo = (e: Etiqueta, a: string): string | null => {
  const r = sinComentarios(e.texto).match(new RegExp(`\\b${a}=(?:"([^"]*)"|\\{([^}]*)\\})`))
  return r ? (r[1] ?? r[2]) : null
}

function todas(dirs: string[]): Etiqueta[] {
  return dirs.flatMap((d) => archivos(path.join(RAIZ, d))).flatMap((f) => etiquetas(readFileSync(f, 'utf8'), path.relative(RAIZ, f).replace(/\\/g, '/')))
}

const ETIQUETAS = todas(['app', 'components'])
const en = (archivo: string, ancla: RegExp) => {
  const e = ETIQUETAS.filter((x) => x.archivo === archivo && ancla.test(x.texto))
  expect(e, `${archivo} ${ancla}`).toHaveLength(1)
  return e[0]
}

describe('teclado del celular (LS382)', () => {
  it('la respuesta numérica del quiz acepta coma: texto con teclado decimal, sin autocompletar', () => {
    const e = en('components/quiz-answer-inputs/numeric-input.tsx', /<input/)
    expect(atributo(e, 'type')).toBe('text')
    expect(atributo(e, 'inputMode')).toBe("conBarra ? 'text' : 'decimal'")
    expect(atributo(e, 'autoComplete')).toBe('off')
  })

  it('ningún campo con teclado decimal es type="number"', () => {
    const malos = ETIQUETAS.filter((e) => /decimal/.test(atributo(e, 'inputMode') ?? '') && atributo(e, 'type') === 'number').map((e) => `${e.archivo}:${e.linea}`)
    expect(malos).toEqual([])
  })

  it('las respuestas escritas del quiz no autocompletan', () => {
    const delQuiz = ETIQUETAS.filter((e) => e.archivo.startsWith('components/quiz-answer-inputs/') && (e.nombre === 'textarea' || (e.nombre === 'input' && ['text', null].includes(atributo(e, 'type')))))
    const respuestas = delQuiz.filter((e) => /essay-input|short-answer-input|numeric-input/.test(e.archivo))
    expect(respuestas.length).toBe(3)
    for (const e of respuestas) expect(atributo(e, 'autoComplete'), `${e.archivo}:${e.linea}`).toBe('off')
  })

  const CODIGOS: [string, RegExp][] = [
    ['components/entrada/campo-codigo.tsx', /<input/],
    ['components/entrada/bienvenida.tsx', /id=\{idCodigo\}/],
    ['components/alumno/mis-aulas.tsx', /id="join-code"/],
    ['components/admin/compartir-programa.tsx', /id=\{idCodigo\}/],
    ['components/admin/codigos.tsx', /placeholder="FUNDADORA-SIL"/],
    ['components/pagos/resumen-de-pago.tsx', /id="codigo"/],
  ]
  it.each(CODIGOS)('%s: el código no autocompleta, no corrige y va en mayúsculas', (archivo, ancla) => {
    const e = en(archivo, ancla)
    expect(atributo(e, 'autoComplete')).toBe('off')
    expect(atributo(e, 'autoCapitalize')).toBe('characters')
    expect(atributo(e, 'spellCheck')).toBe('false')
  })

  it('los códigos que se mandan con Enter dicen «go» o «done» en la tecla', () => {
    for (const [archivo, ancla, valor] of [
      ['components/entrada/campo-codigo.tsx', /<input/, 'go'],
      ['components/entrada/bienvenida.tsx', /id=\{idCodigo\}/, 'go'],
      ['components/alumno/mis-aulas.tsx', /id="join-code"/, 'go'],
      ['components/pagos/resumen-de-pago.tsx', /id="codigo"/, 'done'],
      ['components/entrada/ingreso-con-email.tsx', /id="ingreso-codigo"/, 'go'],
      ['components/entrada/ingreso-con-email.tsx', /id="ingreso-email"/, 'go'],
      ['components/entrada/link-de-grupo.tsx', /name="nombre"/, 'go'],
    ] as [string, RegExp, string][]) {
      expect(atributo(en(archivo, ancla), 'enterKeyHint'), archivo).toBe(valor)
    }
  })

  it('el ingreso por mail: teclado de mail, autocompletar de mail, sin mayúscula inicial ni corrector; el código, teclado numérico', () => {
    const mail = en('components/entrada/ingreso-con-email.tsx', /id="ingreso-email"/)
    expect(atributo(mail, 'type')).toBe('email')
    expect(atributo(mail, 'inputMode')).toBe('email')
    expect(atributo(mail, 'autoComplete')).toBe('email')
    expect(atributo(mail, 'autoCapitalize')).toBe('none')
    expect(atributo(mail, 'spellCheck')).toBe('false')
    const codigo = en('components/entrada/ingreso-con-email.tsx', /id="ingreso-codigo"/)
    expect(atributo(codigo, 'inputMode')).toBe('numeric')
    expect(atributo(codigo, 'autoComplete')).toBe('one-time-code')
  })

  it('el nombre propio se autocompleta como nombre', () => {
    expect(atributo(en('components/entrada/link-de-grupo.tsx', /name="nombre"/), 'autoComplete')).toBe('name')
  })

  it('el nombre de la materia NO se autocompleta como nombre de persona (LS382b)', () => {
    expect(atributo(en('components/autodidacta/cambiar-nombre.tsx', /<input/), 'autoComplete')).toBe('off')
    expect(atributo(en('components/autodidacta/cambiar-nombre.tsx', /<input/), 'enterKeyHint')).toBe('done')
  })

  it('todo buscador (type="search" o combobox) muestra «buscar» en la tecla de enviar y no autocompleta', () => {
    const buscadores = ETIQUETAS.filter((e) => e.nombre !== 'textarea' && (atributo(e, 'type') === 'search' || atributo(e, 'role') === 'combobox'))
    expect(buscadores.length).toBeGreaterThanOrEqual(7)
    for (const e of buscadores) {
      expect(atributo(e, 'enterKeyHint'), `${e.archivo}:${e.linea}`).toBe('search')
      expect(atributo(e, 'autoComplete'), `${e.archivo}:${e.linea}`).toBe('off')
    }
  })

  it('el campo de preguntar de la ayuda también es un buscador', () => {
    const e = en('components/ayuda/como-hago.tsx', /id=\{idPregunta\}/)
    expect(atributo(e, 'enterKeyHint')).toBe('search')
    expect(atributo(e, 'autoComplete')).toBe('off')
  })

  it('las fechas usan el selector de fecha del sistema', () => {
    for (const [archivo, ancla] of [
      ['app/(app)/autodidacta/autodidacta-cliente.tsx', /id=\{idFecha\}/],
      ['app/(publica)/preparar/empezar-con-el-programa.tsx', /id=\{idFecha\}/],
      ['components/alumno/cambiar-fecha-del-examen.tsx', /type="date"/],
    ] as [string, RegExp][]) {
      expect(atributo(en(archivo, ancla), 'type'), archivo).toBe('date')
    }
  })

  it('el chequeo lee bien una etiqueta con {…} y comillas adentro', () => {
    const [e] = etiquetas('<input a={(x) => x > 1} b="y>z" inputMode="decimal" type="text" />', 'x.tsx')
    expect(atributo(e, 'inputMode')).toBe('decimal')
    expect(atributo(e, 'type')).toBe('text')
  })
})
