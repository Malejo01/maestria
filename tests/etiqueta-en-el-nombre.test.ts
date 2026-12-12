import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as textos from '@/lib/textos'
import { leerFuente } from './lib/fuente'
import { analizarEtiquetas, genericosEnListas } from './lib/etiqueta-en-el-nombre'

const T = textos as Record<string, unknown>
const analizar = (fuente: string) => analizarEtiquetas('x.tsx', fuente, T)

describe('analizarEtiquetas', () => {
  it('un aria-label que no contiene el texto visible es un hallazgo', () => {
    const r = analizar(`const a = <button aria-label="Confirmar cambios">Guardar</button>`)
    expect(r.hallazgos.map((h) => h.visible)).toEqual(['Guardar'])
  })
  it('si lo contiene (al principio o no), pasa; ignora mayúsculas, acentos y signos', () => {
    expect(analizar(`const a = <button aria-label="Guardar: Matemática">Guardar</button>`).hallazgos).toEqual([])
    expect(analizar(`const a = <button aria-label="Quitar a Ana, del grupo">«Quitar»</button>`).hallazgos).toEqual([])
    expect(analizar(`const a = <button aria-label="Cerrar la ventana">CERRAR</button>`).hallazgos).toEqual([])
  })
  it('un botón sólo de ícono no se juzga (no hay texto visible)', () => {
    expect(analizar(`const a = <button aria-label="Cerrar"><X /></button>`)).toMatchObject({ hallazgos: [], evaluados: 0 })
  })
  it('un hijo sr-only no cuenta como visible', () => {
    expect(analizar(`const a = <button aria-label="Cerrar"><span className="sr-only">Cerrar ventana</span>Cerrar</button>`).hallazgos).toEqual([])
  })
  it('una variable visible se compara por su nombre: el mismo `${titulo}` en el nombre pasa, uno distinto o ninguno no', () => {
    expect(analizar('const a = <button aria-label={`Quitar ${titulo}`}>{titulo}</button>').hallazgos).toEqual([])
    expect(analizar('const a = <button aria-label="Algo">{titulo}</button>').hallazgos).toHaveLength(1)
  })
  it('un nombre que no se puede resolver (una llamada que no es de textos) no se juzga', () => {
    expect(analizar('const a = <button aria-label={armar(x)}>Guardar</button>')).toMatchObject({ hallazgos: [], noEvaluables: 1 })
  })
  it('`undefined` como nombre (sin aria-label) no es un hallazgo', () => {
    expect(analizar(`const a = <button aria-label={ocupado ? undefined : 'Guardar todo'}>Guardar</button>`).hallazgos).toEqual([])
  })
  it('un ternario se juzga por sus dos ramas: cada nombre posible tiene que contener algún texto visible posible', () => {
    expect(analizar(`const a = <button aria-label={x ? 'Abrir menú' : 'Cerrar menú'}>{x ? 'Abrir' : 'Cerrar'}</button>`).hallazgos).toEqual([])
    expect(analizar(`const a = <button aria-label={x ? 'Abrir menú' : 'Salir'}>{x ? 'Abrir' : 'Cerrar'}</button>`).hallazgos).toHaveLength(1)
  })
  it('sólo se juzgan controles: un section con aria-label no cuenta', () => {
    expect(analizar(`const a = <section aria-label="Otro">Texto</section>`)).toMatchObject({ hallazgos: [], evaluados: 0 })
  })
  it('resuelve textos de lib/textos, con su alias, y funciones con argumentos desconocidos', () => {
    const fuente = `import { ETIQUETAS_ACCESIBLES as E } from '@/lib/textos'
      const a = <a aria-label={E.conContexto('Reabrir', nombre)}>Reabrir</a>
      const b = <a aria-label={E.conContexto('Abrir', nombre)}>Reabrir</a>`
    expect(analizar(fuente).hallazgos.map((h) => h.linea)).toEqual([3])
  })
})

describe('genericosEnListas', () => {
  const g = (fuente: string) => genericosEnListas('x.tsx', fuente, T).map((h) => h.texto)
  it('un «Editar» sin nombre dentro de un map es un hallazgo', () => {
    expect(g(`const a = items.map((i) => <button key={i}>Editar</button>`)).toEqual(['Editar'])
  })
  it('con aria-label, con otro texto o fuera de una lista, no', () => {
    expect(g(`const a = items.map((i) => <button aria-label={\`Editar: \${i}\`}>Editar</button>)`)).toEqual([])
    expect(g(`const a = items.map((i) => <button>Editar el temario de {i}</button>)`)).toEqual([])
    expect(g(`const a = <button>Editar</button>`)).toEqual([])
  })
})

/**
 * LS473 · WCAG 2.4.4: ningún control con texto genérico se repite en una lista sin decir de qué ítem es.
 * Excepciones: controles dentro de un menú que ya está nombrado por su disparador (el menú es de un solo ítem).
 */
const GENERICOS_ACEPTADOS: Record<string, string> = {
  'components/docente/acciones-de-cuestionario.tsx:125': 'Los ítems del menú «⋯» de UN cuestionario: el disparador se llama «Más acciones de <título>» y el menú lo hereda; los visibles de la fila, con ícono, llevan aria-label con el título.',
  'components/docente/acciones-de-cuestionario.tsx:126': 'Igual: ítem del menú de un solo cuestionario.',
  'components/docente/acciones-de-cuestionario.tsx:132': 'Igual: ítem del menú de un solo cuestionario.',
}

/**
 * LS473 · WCAG 2.5.3: en el repo, cada control con texto visible y `aria-label` lo contiene en su nombre. Lo que no se puede evaluar
 * a mano de la fuente (ternarios, variables) queda fuera: lo cubre la revisión de cada pantalla.
 */
const RAIZ = join(__dirname, '..')
/** Prefijo `ruta:línea` → por qué el nombre sí contiene lo visible aunque el analizador no lo pueda ver. */
const EXCEPCIONES: Record<string, string> = {
  'components/docente/acciones-de-cuestionario.tsx:94': 'Lo visible (`contenido`) es un ícono o un spinner, sin texto: el nombre es todo el nombre.',
  'components/docente/acciones-de-cuestionario.tsx:99': 'Igual: botón de sólo ícono (`contenido` es un ícono o un spinner).',
  'components/docente/boton-whatsapp.tsx:62': 'El nombre es `${nombre} (WhatsApp)` con `nombre = para ? de(etiqueta, para) : etiqueta`: siempre contiene la `etiqueta` visible.',
  'components/docente/origen-del-tema.tsx:36': 'El chip visible (`children`) se dibuja con la misma palabra que `estado` (ficha-alumno y temas-del-grupo pasan `CHIP_TEMA[estado]`), que abre el nombre.',
  'components/quiz-answer-inputs/gaps-input.tsx:100': 'Lo visible es la palabra puesta en el hueco (`question.choices[puesta]`) y el nombre la incluye con la misma expresión (escrita con otra forma).',
  'components/quiz-answer-inputs/multiple-choice-input.tsx:111': 'Lo visible es la letra de la opción o un ícono de «correcta» (`badgeContent`); el nombre incluye la letra.',
}
/** Los controles con `aria-label` que el analizador no puede juzgar (un nombre que sale de una función que no es de textos). Sólo baja. */
const TOPE_SIN_JUZGAR = 12

function tsx(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) tsx(p, salida)
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

describe('LS473 · texto genérico en listas', () => {
  const encontrados: string[] = []
  for (const dir of ['app', 'components']) {
    for (const abs of tsx(join(RAIZ, dir))) {
      const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
      for (const h of genericosEnListas(rel, leerFuente(abs), T)) encontrados.push(`${rel}:${h.linea} <${h.tag}> «${h.texto}»`)
    }
  }
  it('cada control genérico repetido en una lista tiene nombre accesible, salvo los de la lista de aceptados', () => {
    expect(encontrados.filter((h) => !Object.keys(GENERICOS_ACEPTADOS).some((k) => h.startsWith(k)))).toEqual([])
  })
  it('los aceptados siguen siendo hallazgos (si se arreglan, se sacan)', () => {
    for (const clave of Object.keys(GENERICOS_ACEPTADOS)) expect(encontrados.some((h) => h.startsWith(clave)), clave).toBe(true)
  })
})

describe('LS473 · label in name', () => {
  const hallazgos: string[] = []
  let evaluados = 0
  let sinJuzgar = 0
  for (const dir of ['app', 'components']) {
    for (const abs of tsx(join(RAIZ, dir))) {
      const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
      const r = analizarEtiquetas(rel, leerFuente(abs), T)
      evaluados += r.evaluados
      sinJuzgar += r.noEvaluables
      for (const h of r.hallazgos) hallazgos.push(`${rel}:${h.linea} <${h.tag}> visible «${h.visible}» · nombre «${h.nombre}»`)
    }
  }
  it('ningún aria-label deja afuera el texto visible', () => {
    expect(hallazgos.filter((h) => !Object.keys(EXCEPCIONES).some((k) => h.startsWith(k)))).toEqual([])
  })
  it('los que no se pueden juzgar no crecen (sólo bajan)', () => {
    expect(sinJuzgar).toBeLessThanOrEqual(TOPE_SIN_JUZGAR)
  })
  it('las excepciones siguen siendo hallazgos (si se arreglan, se sacan)', () => {
    for (const clave of Object.keys(EXCEPCIONES)) expect(hallazgos.some((h) => h.startsWith(clave)), clave).toBe(true)
  })
  it('el analizador evalúa una cantidad razonable de controles (no está mirando vacío)', () => {
    expect(evaluados).toBeGreaterThan(50)
  })
})
