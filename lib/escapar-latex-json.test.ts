import { describe, expect, it } from 'vitest'
import { escaparBarrasDeLatex, restaurarLatexCorrompido } from './escapar-latex-json'
import { repairQuizJson } from './quiz-generation'

const BS = String.fromCharCode(92)
/** Cambia `@` por una barra invertida: el fixture se lee sin duplicar barras a mano. */
const b = (s: string) => s.split('@').join(BS)

const FIXTURE = b(
  '{"questions":[{"question":"Calculá $@sqrt{9}$ y $-@frac{7}{4}$","options":["$3 @times 10^{-2}$","$x @geq 2$","$@left( -@frac{1}{2} @right)^2$","$@dfrac{1}{2} @cdot 4$"],"explanation":"$@beta @neq @nu$, $@rho @le 1$, $@text{ok}$"}]}',
)

describe('escaparBarrasDeLatex', () => {
  it('JSON con LaTeX de una sola barra: parsea y el texto queda intacto', () => {
    expect(() => JSON.parse(FIXTURE)).toThrow()
    const q = JSON.parse(escaparBarrasDeLatex(FIXTURE)).questions[0]
    expect(q.question).toBe(b('Calculá $@sqrt{9}$ y $-@frac{7}{4}$'))
    expect(q.options).toEqual([
      b('$3 @times 10^{-2}$'),
      b('$x @geq 2$'),
      b('$@left( -@frac{1}{2} @right)^2$'),
      b('$@dfrac{1}{2} @cdot 4$'),
    ])
    expect(q.explanation).toBe(b('$@beta @neq @nu$, $@rho @le 1$, $@text{ok}$'))
  })

  it('las barras ya duplicadas no se tocan', () => {
    const ya = '{"a":"$' + BS + BS + 'frac{1}{2}$ y ' + BS + BS + 'sqrt{4}"}'
    expect(JSON.parse(escaparBarrasDeLatex(ya)).a).toBe(b('$@frac{1}{2}$ y @sqrt{4}'))
  })

  it('saltos de línea reales, comillas escapadas, unicode y barra normal se respetan', () => {
    const t = '{"a":"uno' + BS + 'ndos' + BS + 'tcol ' + BS + '"cita' + BS + '" ' + BS + 'u00e1 ' + BS + '/ fin' + BS + 'r' + BS + 'n"}'
    expect(JSON.parse(escaparBarrasDeLatex(t)).a).toBe('uno\ndos\tcol "cita" á / fin\r\n')
    expect(escaparBarrasDeLatex(t)).toBe(t)
  })

  it('\\u sin cuatro hex se duplica; barra fuera de strings no se toca', () => {
    expect(JSON.parse(escaparBarrasDeLatex('{"a":"' + BS + 'underline"}')).a).toBe(b('@underline'))
    expect(escaparBarrasDeLatex(BS + 'x{"a":1}')).toBe(BS + 'x{"a":1}')
  })
})

describe('restaurarLatexCorrompido', () => {
  it('recompone lo que el parser ya había convertido en control', () => {
    const roto = JSON.parse('{"a":"$' + BS + 'frac{1}{2} ' + BS + 'times ' + BS + 'beta ' + BS + 'neq ' + BS + 'rho$"}').a
    expect(restaurarLatexCorrompido(roto)).toBe(b('$@frac{1}{2} @times @beta @neq @rho$'))
  })

  it('no toca saltos de línea ni tabs legítimos', () => {
    expect(restaurarLatexCorrompido('Hola\nmundo\ttexto\nnuevo\r\nfin')).toBe('Hola\nmundo\ttexto\nnuevo\r\nfin')
  })
})

describe('prosa en castellano (falsos positivos)', () => {
  const NL = String.fromCharCode(10)
  const TAB = String.fromCharCode(9)
  const FF = String.fromCharCode(12)

  it('restaurar no toca saltos y tabs de prosa aunque formen una palabra de comando', () => {
    for (const t of ['Paso 1' + NL + 'e igualá', 'Ítem' + NL + 'u otro', 'col' + TAB + 'o', 'a' + NL + 'neq b']) {
      expect(restaurarLatexCorrompido(t)).toBe(t)
    }
  })

  it('restaurar sí arregla dentro de fórmulas, y exige comando completo', () => {
    const roto = '$' + NL + 'eq$ y $-' + FF + 'rac{7}{4}$ y $3 ' + TAB + 'imes 10^{-2}$'
    expect(restaurarLatexCorrompido(roto)).toBe(b('$@neq$ y $-@frac{7}{4}$ y $3 @times 10^{-2}$'))
    const incompleto = '$' + NL + 'ex$ Paso' + NL + 'e $x ' + NL + 'neq 0$'
    expect(restaurarLatexCorrompido(incompleto)).toBe(incompleto)
  })

  it('escapar deja como escape la prosa dentro del string JSON y arregla las fórmulas', () => {
    const j = '{"a":"Paso 1' + BS + 'ne igualá' + BS + 'nu otro' + BS + 'to y $' + BS + 'neq$ $3 ' + BS + 'times 10^{-2}$"}'
    expect(JSON.parse(escaparBarrasDeLatex(j)).a).toBe(
      'Paso 1' + NL + 'e igualá' + NL + 'u otro' + TAB + 'o y ' + b('$@neq$ $3 @times 10^{-2}$'),
    )
  })
})

describe('repairQuizJson', () => {
  it('arregla el LaTeX de una barra y no rompe el ya duplicado', async () => {
    const fixes = [FIXTURE, FIXTURE.split(BS).join(BS + BS)]
    for (const f of fixes) {
      const r = await repairQuizJson({ text: f, error: undefined as never } as never)
      expect(JSON.parse(r as string).questions[0].question).toBe(b('Calculá $@sqrt{9}$ y $-@frac{7}{4}$'))
    }
  })
})
