/**
 * LS123 · Una región viva (`role="status"` o `aria-live`) que se monta JUNTO con su texto no se anuncia: los lectores de
 * pantalla avisan lo que CAMBIA en una región que ya existía, no la que nace con el mensaje (LS90c, LS118). Esta guardia
 * lee `app/` y `components/` (sin `components/ui/` ni tests) con el parser de TypeScript y falla si una etiqueta con
 * `role="status"` o `aria-live` es, directamente:
 *   - el lado derecho de un `cond && <p role="status">…</p>`;
 *   - una rama de `cond ? <div role="status">… : …` (también si la otra rama es otra región: puede ser otro tipo de etiqueta);
 *   - lo que devuelve un `return` temprano (dentro de un `if` o `switch`);
 *   - una región que se oculta a sí misma con `display:none` (`empty:hidden`, `hidden`, `sm:hidden`, el atributo `hidden`): sin lugar
 *     en el árbol de accesibilidad, el texto que le llega no se anuncia. Aunque esté siempre montada.
 *
 * Tres patrones válidos:
 *   1. Un contenedor siempre montado y el texto adentro: `<div role="status">{texto && <p>…</p>}</div>`.
 *   2. Lo mismo con `className="empty:sr-only"`: vacío no ocupa lugar ni suma `gap`, y sigue en el árbol de accesibilidad
 *      (con `empty:hidden` sería `display:none` y no anunciaría). Una etiqueta con esa clase no se revisa.
 *   3. `<Anuncio texto={…} />` (components/sistema/anuncio.tsx): una región `sr-only` siempre montada para pantallas donde
 *      el aviso visible no se puede tocar.
 *
 * Qué NO mira (límites, a propósito): una región anidada en otro elemento condicional (`{c && <div><p role="status">…`),
 * porque ahí no se sabe si el texto cambia con la región ya montada (un «Copiar»/«Copiado» sí se anuncia); `role="alert"`
 * (se anuncia al insertarse); `aria-live="off"`; y una región dibujada por otro componente. Tampoco ve las regiones que cuelgan de
 * un `||`, un `??` o un `.map(...)`, ni sigue una etiqueta guardada en una variable.
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

export type RegionSuelta = { linea: number; patron: '&&' | '?:' | 'return' | 'oculta'; etiqueta: string }

function atributosDe(n: ts.Node): ts.NodeArray<ts.JsxAttributeLike> | null {
  if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) return n.attributes.properties
  if (ts.isJsxElement(n)) return n.openingElement.attributes.properties
  return null
}

/** El valor de un atributo cuando es un texto fijo: `"status"` o `{'status'}`. */
function textoFijo(v: ts.JsxAttribute['initializer']): string | null {
  if (!v) return null
  if (ts.isStringLiteral(v)) return v.text
  if (ts.isJsxExpression(v) && v.expression && (ts.isStringLiteral(v.expression) || ts.isNoSubstitutionTemplateLiteral(v.expression))) return v.expression.text
  return null
}

/** ¿Es una etiqueta con `role="status"` o `aria-live` (menos «off»)? */
function esRegion(n: ts.Node): boolean {
  const props = atributosDe(n)
  if (!props) return false
  return props.some((a) => {
    if (!ts.isJsxAttribute(a)) return false
    const nombre = a.name.getText()
    const valor = textoFijo(a.initializer)
    return (nombre === 'role' && valor === 'status') || (nombre === 'aria-live' && valor !== 'off')
  })
}

/**
 * ¿La propia región se oculta con `display:none` (`hidden`, `sm:hidden`, `empty:hidden`, el atributo `hidden`)? Una región así no
 * está en el árbol de accesibilidad cuando le llega el texto, y no se anuncia. `aria-hidden` y `overflow-hidden` no cuentan.
 */
const OCULTA = /(^|[\s"'`:])hidden(?=[\s"'`}>/=]|$)/

/** Solo mira el `className` (y el atributo `hidden`): un `aria-label="… hidden"` no es una región oculta. */
function seOcultaASiMisma(apertura: ts.JsxOpeningElement | ts.JsxSelfClosingElement): boolean {
  return apertura.attributes.properties.some((a) => {
    if (!ts.isJsxAttribute(a)) return false
    const nombre = a.name.getText()
    if (nombre === 'hidden') return !a.initializer || !/^\{\s*false\s*\}$/.test(a.initializer.getText())
    return (nombre === 'className' || nombre === 'class') && !!a.initializer && OCULTA.test(a.initializer.getText())
  })
}

/** Las regiones que nacen con su texto, en el código de un archivo. */
export function regionesMontadasConSuTexto(fuente: string): RegionSuelta[] {
  const sf = ts.createSourceFile('a.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const halladas: RegionSuelta[] = []
  const visitar = (n: ts.Node) => {
    const apertura = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null
    if (apertura && esRegion(apertura) && seOcultaASiMisma(apertura)) {
      halladas.push({
        linea: sf.getLineAndCharacterOfPosition(apertura.getStart()).line + 1,
        patron: 'oculta',
        etiqueta: apertura.getText().replace(/\s+/g, ' '),
      })
    } else if (apertura && esRegion(apertura) && !/empty:sr-only/.test(apertura.getText())) {
      let hijo: ts.Node = n
      let padre: ts.Node | undefined = n.parent
      while (padre && ts.isParenthesizedExpression(padre)) {
        hijo = padre
        padre = padre.parent
      }
      let patron: RegionSuelta['patron'] | null = null
      if (padre && ts.isBinaryExpression(padre) && padre.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && padre.right === hijo) patron = '&&'
      else if (padre && ts.isConditionalExpression(padre) && (padre.whenTrue === hijo || padre.whenFalse === hijo)) {
        patron = '?:'
      } else if (padre && ts.isReturnStatement(padre)) {
        for (let q = padre.parent as ts.Node | undefined; q && !ts.isFunctionLike(q); q = q.parent) {
          if (ts.isIfStatement(q) || ts.isSwitchStatement(q)) patron = 'return'
        }
      }
      if (patron) {
        halladas.push({
          linea: sf.getLineAndCharacterOfPosition(apertura.getStart()).line + 1,
          patron,
          etiqueta: apertura.getText().replace(/\s+/g, ' '),
        })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return halladas
}

describe('el detector de regiones vivas que nacen con su texto', () => {
  const a = (cuerpo: string) => regionesMontadasConSuTexto(`export function X() {\n${cuerpo}\n}`)

  it('marca un `cond && <p role="status">`', () => {
    expect(a('return <div>{cond && <p role="status">Listo</p>}</div>').map((r) => r.patron)).toEqual(['&&'])
  })

  it('marca la misma región con paréntesis y varias líneas, y con `aria-live`', () => {
    expect(a('return <div>{cond && (\n  <p className="x" aria-live="polite">\n    Listo\n  </p>\n)}</div>')).toHaveLength(1)
    expect(a('return <div>{cond && <span aria-live="assertive">x</span>}</div>')).toHaveLength(1)
  })

  it('marca una rama de un ternario cuando la otra no es una región', () => {
    expect(a('return <div>{cond ? <div role="status">Listo</div> : <form />}</div>').map((r) => r.patron)).toEqual(['?:'])
    expect(a('return <div>{cond ? <form /> : <p role="status">Listo</p>}</div>').map((r) => r.patron)).toEqual(['?:'])
    expect(a('return <div>{cond ? <form /> : null}{x ? <p role="status">a</p> : null}</div>').map((r) => r.patron)).toEqual(['?:'])
  })

  it('marca una región que devuelve un `return` temprano', () => {
    expect(a('if (cargando) {\n  return <p role="status">Cargando…</p>\n}\nreturn <div />').map((r) => r.patron)).toEqual(['return'])
    expect(a('switch (x) {\n  case 1:\n    return <p role="status">Listo</p>\n}\nreturn <div />').map((r) => r.patron)).toEqual(['return'])
  })

  it('deja pasar un contenedor siempre montado con el texto adentro (patrón 1)', () => {
    expect(a('return <div role="status">{texto && <p>{texto}</p>}</div>')).toEqual([])
    expect(a('return <p role="status">{texto}</p>')).toEqual([])
  })

  it('deja pasar la región con `empty:sr-only`, aunque esté dentro de algo condicional (patrón 2)', () => {
    expect(a('return <div>{cond && <div role="status" className="empty:sr-only">{x}</div>}</div>')).toEqual([])
  })

  it('deja pasar el <Anuncio> (patrón 3): la región vive adentro de su componente', () => {
    expect(a('return <div>{cond && <Anuncio texto="Listo" />}</div>')).toEqual([])
  })

  it('no cuenta `role="alert"` ni `aria-live="off"`', () => {
    expect(a('return <div>{cond && <p role="alert">Mal</p>}{c2 && <p aria-live="off">x</p>}</div>')).toEqual([])
  })

  it('un return final (fuera de un if) es un componente que siempre dibuja su región', () => {
    expect(a('return <p role="status">Listo</p>')).toEqual([])
  })

  it('un ternario con una región en cada rama marca las dos', () => {
    expect(a('return <div>{ok ? <p role="status">Bien</p> : <p role="status">Mal</p>}</div>')).toHaveLength(2)
  })

  it('una región anidada en otro elemento condicional no se juzga (límite documentado)', () => {
    expect(a('return <div>{cond && <section><p role="status">x</p></section>}</div>')).toEqual([])
  })

  it('marca una región con `empty:hidden`, `hidden` o `sm:hidden` en sí misma, aunque esté siempre montada', () => {
    expect(a('return <p role="status" className="nota empty:hidden">{x}</p>').map((r) => r.patron)).toEqual(['oculta'])
    expect(a('return <div aria-live="polite" className="hidden">{x}</div>').map((r) => r.patron)).toEqual(['oculta'])
    expect(a('return <div role="status" className="cuerpo sm:hidden">{x}</div>').map((r) => r.patron)).toEqual(['oculta'])
    expect(a('return <div role="status" className={cn(\'a\', cond && \'md:hidden\')}>{x}</div>').map((r) => r.patron)).toEqual(['oculta'])
    expect(a('return <p role="status" hidden>{x}</p>').map((r) => r.patron)).toEqual(['oculta'])
  })

  it('`aria-hidden`, `overflow-hidden` y el `hidden` de otra etiqueta no cuentan como región oculta', () => {
    expect(a('return <p role="status" className="overflow-hidden empty:sr-only">{x}</p>')).toEqual([])
    expect(a('return <p role="status" aria-hidden="true" className="nota">{x}</p>')).toEqual([])
    expect(a('return <div role="status"><span className="hidden">{x}</span></div>')).toEqual([])
  })

  it('detecta `role={\'status\'}` y un `hidden` que solo está en el className', () => {
    expect(a('return <div>{cond && <p role={\'status\'}>x</p>}</div>')).toHaveLength(1)
    expect(a('return <p role="status" aria-label="texto hidden" className="nota">{x}</p>')).toEqual([])
    expect(a('return <p role="status" hidden={false}>{x}</p>')).toEqual([])
  })

  it('un role="status" escrito en un comentario o en un string no es una etiqueta', () => {
    expect(a('// {cond && <p role="status">x</p>}\nconst s = \'<p role="status">\'\nreturn <div />')).toEqual([])
  })

  it('informa la línea y la etiqueta', () => {
    const r = regionesMontadasConSuTexto('const a = 1\nexport const X = () => <div>{c && <p role="status" className="y">x</p>}</div>')
    expect(r).toEqual([{ linea: 2, patron: '&&', etiqueta: '<p role="status" className="y">' }])
  })
})

/**
 * Contrasta lo hallado con la lista de excepciones de un archivo. Cada excepción es un fragmento de la etiqueta (`ancla`) y
 * cubre UN sitio cuya etiqueta lo contiene: si se arregla uno y aparece otro distinto en el mismo archivo, el nuevo salta
 * aunque la cuenta no cambie. Devuelve los sitios sin excepción y las excepciones que ya no cubren nada.
 */
export function contrastar(halladas: RegionSuelta[], anclas: string[]): { nuevas: RegionSuelta[]; sobrantes: string[] } {
  const libres = [...anclas]
  const nuevas: RegionSuelta[] = []
  for (const h of halladas) {
    // LS133b · Entre las anclas libres que calzan, la más larga (la más específica): una corta no le roba el sitio a una larga que lo contiene.
    let i = -1
    libres.forEach((ancla, k) => {
      if (h.etiqueta.includes(ancla) && (i < 0 || ancla.length > libres[i].length)) i = k
    })
    if (i >= 0) libres.splice(i, 1)
    else nuevas.push(h)
  }
  return { nuevas, sobrantes: libres }
}

describe('el contraste con la lista de excepciones', () => {
  const sitio = (etiqueta: string): RegionSuelta => ({ linea: 1, patron: '&&', etiqueta })
  it('un sitio nuevo salta aunque la cuenta del archivo coincida', () => {
    const r = contrastar([sitio('<p role="status" data-b>')], ['data-a'])
    expect(r.nuevas.map((n) => n.etiqueta)).toEqual(['<p role="status" data-b>'])
    expect(r.sobrantes).toEqual(['data-a'])
  })
  it('LS133b · empareja primero la ancla más específica: una corta no le roba el sitio a una larga', () => {
    const r = contrastar([sitio('<p role="status" data-a data-b>'), sitio('<p role="status" data-a>')], ['data-a', 'data-a data-b'])
    expect(r).toEqual({ nuevas: [], sobrantes: [] })
  })
  it('lo que sigue igual no salta, y cada excepción cubre un solo sitio', () => {
    expect(contrastar([sitio('<p role="status" data-a>')], ['data-a'])).toEqual({ nuevas: [], sobrantes: [] })
    const dos = contrastar([sitio('<p role="status" data-a>'), sitio('<p role="status" data-a>')], ['data-a'])
    expect(dos.nuevas).toHaveLength(1)
  })
})

/**
 * Los sitios que hoy no cumplen y por qué: [archivo, ancla, motivo], uno por sitio. El `ancla` es un fragmento de la etiqueta
 * (un `data-…` o el `className`). Un sitio sin excepción falla, y una excepción que ya no cubre nada también (hay que sacarla).
 * Límite: dos regiones con la misma etiqueta en un archivo no se distinguen entre sí.
 */
const CARGANDO = 'Cargando… con spinner (LS116 los dio por no importantes)'
const A_LA_VISTA = 'Texto fijo que ya está a la vista al cargar la pantalla o que cambia junto con lo que se ve (LS124a: no hay un cambio que anunciar)'
const VISTA_PREVIA = 'Vista previa de lo que la persona escribe: anunciarla en cada tecla sería ruido (LS124b)'
const CUENTA_DEL_PASO = 'La cuenta del paso (unidades y temas) ya está a la vista al entrar y se anuncia cuando cambia (LS124b)'

const EXCEPCIONES: ReadonlyArray<readonly [archivo: string, ancla: string, motivo: string]> = [
  ['app/(app)/autodidacta/autodidacta-cliente.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['app/(app)/autodidacta/autodidacta-cliente.tsx', 'className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-3 text-texto"', A_LA_VISTA],
  ['app/(app)/cuenta/avisos/page.tsx', 'data-avisos-no-disponible', A_LA_VISTA],
  ['app/(app)/cuenta/avisos/page.tsx', 'data-avisos-apagados', A_LA_VISTA],
  ['app/(publica)/preparar/page.tsx', 'className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-3 text-texto"', A_LA_VISTA],
  ['components/admin/buzon-de-reportes.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/alumno/mis-aulas.tsx', 'data-tope-invitado', A_LA_VISTA],
  ['components/alumno/mis-aulas.tsx', 'className="mt-3 border-t border-borde pt-3"', A_LA_VISTA],
  ['components/alumno/progreso/detalle-del-intento.tsx', 'className="cuerpo-s flex items-center justify-center gap-2 py-4 text-texto-suave"', CARGANDO],
  ['components/alumno/progreso/progreso-por-tema.tsx', 'className="flex items-center gap-2 py-8 text-texto-suave"', CARGANDO],
  ['components/alumno/tips-del-alumno.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/autodidacta/trabajo-practico.tsx', 'data-aviso-armando', CARGANDO],
  ['components/docente/calendario-de-examenes.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/corregir-tipos-dialog.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/elegir-alumnos.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/grupo/diagnosticos-del-grupo.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/grupo/informe-para-imprimir.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/grupo/mandar-tarea-al-grupo.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/grupo/planilla-de-tarea.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/grupo/quien-falta.tsx', 'className="nota flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/grupo/traer-alumnos.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/importar-alumnos.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/mandar-a-un-alumno.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/mis-grupos.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/panel-del-docente.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/docente/revisar-tarea.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/entrada/bienvenida.tsx', '<p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">', CARGANDO],
  ['components/entrada/bienvenida.tsx', '<p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">', CARGANDO],
  ['components/entrada/link-de-grupo.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/quiz-answer-inputs/barra-matematica.tsx', 'className="nota flex flex-wrap items-baseline justify-center gap-2 text-texto-suave"', VISTA_PREVIA],
  ['components/quiz-engine.tsx', 'className="flex min-h-[50vh] items-center justify-center"', CARGANDO],
  ['components/share-quiz-dialog.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/sistema/campanita.tsx', 'className="cuerpo-s flex items-center gap-2 px-4 py-3 text-texto-suave"', CARGANDO],
  ['components/teacher-subject-wizard.tsx', 'data-tu-temario', CUENTA_DEL_PASO],
  ['components/temario/paso-nivel.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
  ['components/temario/seccion-plan-oficial.tsx', 'className="cuerpo-s flex items-center gap-2 text-texto-suave"', CARGANDO],
]

function archivosTsx(carpeta: string, salida: string[] = []): string[] {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    if (entrada.name === 'node_modules' || entrada.name === '.next') continue
    const ruta = join(carpeta, entrada.name)
    if (entrada.isDirectory()) archivosTsx(ruta, salida)
    else if (entrada.name.endsWith('.tsx') && !/\.(test|spec)\./.test(entrada.name)) salida.push(ruta)
  }
  return salida
}

describe('LS123 · regiones vivas que nacen con su texto', () => {
  const RAIZ = join(__dirname, '..')
  const archivos = ['app', 'components']
    .flatMap((carpeta) => archivosTsx(join(RAIZ, carpeta)))
    .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))
    .filter((ruta) => !ruta.startsWith('components/ui/'))

  const porArchivo = new Map<string, RegionSuelta[]>()
  for (const ruta of archivos) {
    const halladas = regionesMontadasConSuTexto(leerFuente(join(RAIZ, ruta), 'utf8'))
    if (halladas.length > 0) porArchivo.set(ruta, halladas)
  }
  const contraste = new Map<string, ReturnType<typeof contrastar>>()
  for (const [ruta, halladas] of porArchivo) {
    contraste.set(ruta, contrastar(halladas, EXCEPCIONES.filter(([archivo]) => archivo === ruta).map(([, ancla]) => ancla)))
  }
  const sinHallazgos = EXCEPCIONES.filter(([archivo]) => !porArchivo.has(archivo))

  it('se están leyendo los archivos (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(100)
    expect(archivos).toContain('components/sistema/campanita.tsx')
  })

  it('ninguna región viva nueva nace junto con su texto', () => {
    const nuevas = [...contraste].flatMap(([archivo, c]) => c.nuevas.map((r) => `${archivo}:${r.linea}  ${r.patron}  ${r.etiqueta.slice(0, 120)}`))
    expect(
      nuevas,
      'Una región `role="status"` o `aria-live` que se monta con su texto no se anuncia. Dejá un contenedor siempre montado (con `empty:sr-only` si no tiene que ocupar lugar) y metele el texto adentro, o usá <Anuncio>:\n' + nuevas.join('\n'),
    ).toEqual([])
  })

  it('la lista de excepciones no tiene entradas viejas: lo arreglado se saca', () => {
    const viejas = [
      ...[...contraste].flatMap(([archivo, c]) => c.sobrantes.map((ancla) => `${archivo}: ${ancla}`)),
      ...sinHallazgos.map(([archivo, ancla]) => `${archivo}: ${ancla}`),
    ]
    expect(viejas, 'Se arregló algo: sacalo de EXCEPCIONES:\n' + viejas.join('\n')).toEqual([])
  })

  it('todo archivo de la lista existe', () => {
    for (const [archivo] of EXCEPCIONES) expect(archivos, archivo).toContain(archivo)
  })
})
