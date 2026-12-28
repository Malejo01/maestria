/**
 * AM3 · Voseo en todo.
 *
 * Tres frentes:
 *  1. todos los strings exportados de lib/textos.ts;
 *  2. los textos fijos de la interfaz (components/** y app/** .tsx);
 *  3. los prompts de IA: tienen que PEDIR voseo rioplatense y no tutear en sus
 *     propias instrucciones.
 *
 * No hay parser: se leen los archivos como texto, se sacan los comentarios y
 * se extraen literales. Los falsos positivos se anotan en EXCEPCIONES (con
 * motivo, por archivo y texto), nunca se afloja la regla.
 *
 * No se tocan: preguntas ya guardadas ni fixtures (qa-fixtures/,
 * scripts/qa/fixtures/) ni lib/muestra.ts (contenido de preguntas de muestra).
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import * as textos from '@/lib/textos'
import { leerFuente } from './lib/fuente'

const RAIZ = process.cwd()

// ---------------------------------------------------------------------------
// Formas de tuteo
// ---------------------------------------------------------------------------

/** Formas que no tienen otro uso: se buscan en cualquier lugar del texto. */
const TUTEO_SEGURO = [
  'tú',
  'puedes',
  'tienes',
  'fíjate',
  'sabes',
  'quieres',
  'debes',
  'eres',
]

/**
 * Imperativos de «tú» que también son 3.ª persona del indicativo («la docente
 * revisa», «el alumno compara», «la prueba»). Solo cuentan si abren oración o
 * cláusula (inicio de texto, tras . ! ? : ; — ¿ ¡ \n, «y», «o», «pero», coma
 * o paréntesis) o si hay un «tú» delante. Así «el docente revisa» no salta.
 */
const TUTEO_IMPERATIVO = [
  'recuerda',
  'intenta',
  'revisa',
  'piensa',
  'elige',
  'escribe',
  'mira',
  'observa',
  'verifica',
  'compara',
  'vuelve',
  'prueba',
]

const L = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ'
const LIMITE_ANTES = `(?<![${L}])`
const LIMITE_DESPUES = `(?![${L}])`

const RE_SEGURO = new RegExp(`${LIMITE_ANTES}(${TUTEO_SEGURO.join('|')})${LIMITE_DESPUES}`, 'gi')
const RE_IMPERATIVO = new RegExp(
  `(?:^|[.!?:;—¿¡\\n(\\[«"'\`,]|\\b(?:y|o|pero|no|ni|entonces|luego|después|ahora)\\s)\\s*(${TUTEO_IMPERATIVO.join('|')})${LIMITE_DESPUES}`,
  'gi',
)
const RE_TU_VERBO = new RegExp(`${LIMITE_ANTES}tú${LIMITE_DESPUES}`, 'gi')

type Hallazgo = { forma: string; indice: number }

function tuteos(texto: string): Hallazgo[] {
  const salida: Hallazgo[] = []
  for (const m of texto.matchAll(RE_SEGURO)) salida.push({ forma: m[1], indice: m.index ?? 0 })
  for (const m of texto.matchAll(RE_IMPERATIVO)) {
    // Un «y/o/pero» delante solo vale si la forma sigue inmediatamente.
    const forma = m[1]
    const indice = (m.index ?? 0) + m[0].toLowerCase().lastIndexOf(forma.toLowerCase())
    salida.push({ forma, indice })
  }
  void RE_TU_VERBO
  return salida.sort((a, b) => a.indice - b.indice)
}

// ---------------------------------------------------------------------------
// Excepciones: archivo (relativo, con /) -> textos permitidos y por qué.
// Un texto de excepción se compara como subcadena del literal hallado.
// ---------------------------------------------------------------------------

type Excepcion = { texto: string; motivo: string; exacto?: boolean }

const EXCEPCIONES: Record<string, Excepcion[]> = {
  'app/(app)/autodidacta/[id]/page.tsx': [
    { texto: '@/components/autodidacta/lo-que-ya-sabes', exacto: true, motivo: 'L18-c · ruta del import del componente, no un texto de interfaz' },
  ],
  'lib/textos.ts': [
    { texto: 'Prueba', exacto: true, motivo: 'sustantivo: etiqueta del plan de prueba, no un imperativo' },
    { texto: 'prueba, quedan', motivo: 'sustantivo: «prueba, quedan N días» describe el plan, no es un imperativo' },
    { texto: 'Prueba · quedan', motivo: 'sustantivo: etiqueta del plan de prueba' },
    { texto: 'si vuelve, vuelve con su historia', motivo: '3.ª persona (el alumno que vuelve), no un imperativo' },
    { texto: 'si vuelve a entrar con el código', motivo: '3.ª persona (el alumno que vuelve), no un imperativo' },
  ],
  'components/admin/acreditar-plan.tsx': [
    { texto: 'Prueba', exacto: true, motivo: 'sustantivo: etiqueta del plan de prueba (pantalla de admin)' },
    { texto: "'Prueba'", motivo: 'sustantivo: etiqueta del plan de prueba (pantalla de admin)' },
  ],
  'app/admin/planes/page.tsx': [
    { texto: 'Prueba', exacto: true, motivo: 'sustantivo: etiqueta del plan de prueba (pantalla de admin)' },
  ],
  'components/docente/contador-del-plan.tsx': [
    { texto: 'prueba', exacto: true, motivo: 'clave de objeto / sustantivo «plan de prueba», no un imperativo' },
    { texto: 'T.prueba(', motivo: 'llamada a la función de lib/textos.ts, no es texto visible' },
  ],
  'lib/pista-ia.ts': [
    { texto: 'La pista orienta: recuerda el concepto', motivo: '3.ª persona: describe qué hace la pista («la pista ... recuerda el concepto»), no le habla al alumno' },
  ],
}

function esExcepcion(archivo: string, literal: string): boolean {
  return (EXCEPCIONES[archivo] ?? []).some((e) => (e.exacto ? literal.trim() === e.texto : literal.includes(e.texto)))
}

// ---------------------------------------------------------------------------
// Utilidades de archivos
// ---------------------------------------------------------------------------

function listar(dir: string, ext: RegExp, salida: string[] = []): string[] {
  let entradas: string[]
  try {
    entradas = readdirSync(join(RAIZ, dir))
  } catch {
    return salida
  }
  for (const nombre of entradas) {
    const rel = `${dir}/${nombre}`
    const abs = join(RAIZ, rel)
    if (statSync(abs).isDirectory()) {
      if (nombre === 'node_modules' || nombre === '.next') continue
      listar(rel, ext, salida)
    } else if (ext.test(nombre) && !/\.test\.tsx?$/.test(nombre)) {
      salida.push(rel)
    }
  }
  return salida
}

/**
 * Blanquea los comentarios que ocupan líneas enteras (// ..., /* ... *\/ y las
 * líneas de «*» de un bloque), conservando los saltos para no correr los
 * números de línea. No sigue comillas: los template literals con ${...}
 * anidados rompen cualquier seguimiento ingenuo.
 */
function sinComentarios(src: string): string {
  let dentroDeBloque = false
  return src
    .split('\n')
    .map((l) => {
      const t = l.trim()
      if (dentroDeBloque) {
        if (t.includes('*/')) dentroDeBloque = false
        return ''
      }
      if (t.startsWith('//')) return ''
      if (t.startsWith('/*')) {
        if (!t.includes('*/')) dentroDeBloque = true
        return ''
      }
      return l
    })
    .join('\n')
}

type Literal = { texto: string; linea: number }

function linea(src: string, indice: number): number {
  let n = 1
  for (let i = 0; i < indice; i++) if (src[i] === '\n') n++
  return n
}

/** Literales de string ('..', "..", `..`) y texto JSX de un archivo. */
function literales(src: string, jsx: boolean): Literal[] {
  const limpio = sinComentarios(src)
  const salida: Literal[] = []
  const reStr = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g
  for (const m of limpio.matchAll(reStr)) {
    const texto = m[1] ?? m[2] ?? m[3] ?? ''
    if (/[A-Za-zÁÉÍÓÚáéíóú]{2,}/.test(texto)) salida.push({ texto, linea: linea(limpio, m.index ?? 0) })
  }
  if (jsx) {
    // Texto JSX: entre «>» y «<» (o «{»), en una o varias líneas.
    const reJsx = />([^<>{}=;]*[A-Za-zÁÉÍÓÚáéíóú]{2,}[^<>{}]*)(?=<|\{)/g
    for (const m of limpio.matchAll(reJsx)) {
      const texto = m[1].replace(/\s+/g, ' ').trim()
      if (texto && !/^[=>)(\]\[,.;:&|?-]+/.test(texto) && !/=>|\bconst\b|\breturn\b|\bimport\b/.test(texto)) {
        salida.push({ texto, linea: linea(limpio, (m.index ?? 0) + 1) })
      }
    }
    // Texto JSX que sigue a una «}» hasta el próximo «<».
    const reTrasLlave = /\}([^<>{}=;]*[A-Za-zÁÉÍÓÚáéíóú]{2,}[^<>{}]*)(?=<)/g
    for (const m of limpio.matchAll(reTrasLlave)) {
      const texto = m[1].replace(/\s+/g, ' ').trim()
      if (texto && !/=>|\bconst\b|\breturn\b|\bimport\b/.test(texto)) {
        salida.push({ texto, linea: linea(limpio, (m.index ?? 0) + 1) })
      }
    }
  }
  return salida
}

function violaciones(archivo: string, lits: Literal[]): string[] {
  const out: string[] = []
  const vistos = new Set<string>()
  for (const l of lits) {
    if (esExcepcion(archivo, l.texto)) continue
    for (const h of tuteos(l.texto)) {
      const clave = `${l.linea}|${l.texto}|${h.forma}`
      if (vistos.has(clave)) continue
      vistos.add(clave)
      out.push(`${archivo}:${l.linea}  [${h.forma}]  «${l.texto.replace(/\s+/g, ' ').slice(0, 140)}»`)
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 1. lib/textos.ts
// ---------------------------------------------------------------------------

/** Argumentos de ejemplo para evaluar las funciones de texto. */
const ARGS_EJEMPLO: unknown[][] = [
  [2, 5, 3],
  ['Docente Prueba AE', 'Grupo de prueba', 'Tema de prueba'],
  [1, 'Docente Prueba AE', 2],
  [{ nombre: 'Docente Prueba AE', cantidad: 2, total: 5 }],
  [],
]

function cadenasDe(valor: unknown, ruta: string, salida: { ruta: string; texto: string }[], visto = new Set<unknown>()) {
  if (typeof valor === 'string') {
    salida.push({ ruta, texto: valor })
    return
  }
  if (typeof valor === 'function') {
    for (const args of ARGS_EJEMPLO) {
      try {
        const r = (valor as (...a: unknown[]) => unknown)(...args)
        if (typeof r === 'string') {
          salida.push({ ruta: `${ruta}()`, texto: r })
          return
        }
        if (r && typeof r === 'object') {
          cadenasDe(r, `${ruta}()`, salida, visto)
          return
        }
      } catch {
        /* probar con otros argumentos */
      }
    }
    return
  }
  if (valor && typeof valor === 'object') {
    if (visto.has(valor)) return
    visto.add(valor)
    for (const [k, v] of Object.entries(valor)) cadenasDe(v, `${ruta}.${k}`, salida, visto)
  }
}

describe('AM3 · voseo en lib/textos.ts', () => {
  const todas: { ruta: string; texto: string }[] = []
  for (const [nombre, valor] of Object.entries(textos)) cadenasDe(valor, nombre, todas)

  it('recorre una cantidad razonable de textos (el recorrido funciona)', () => {
    expect(todas.length).toBeGreaterThan(500)
  })

  it('ningún texto exportado tutea', () => {
    const malos: string[] = []
    for (const { ruta, texto } of todas) {
      if (esExcepcion('lib/textos.ts', texto)) continue
      for (const h of tuteos(texto)) malos.push(`lib/textos.ts  ${ruta}  [${h.forma}]  «${texto.slice(0, 140)}»`)
    }
    expect(malos, `\n${malos.join('\n')}\n`).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// 2. Textos fijos de la interfaz
// ---------------------------------------------------------------------------

describe('AM3 · voseo en la interfaz (components/** y app/** .tsx)', () => {
  const archivos = [...listar('components', /\.tsx$/), ...listar('app', /\.tsx$/)].filter(
    // components/ui/ es shadcn vendoreado, sin textos propios.
    (f) => !f.startsWith('components/ui/'),
  )

  it('hay archivos que revisar', () => {
    expect(archivos.length).toBeGreaterThan(50)
  })

  it('ningún texto fijo tutea', () => {
    const malos: string[] = []
    for (const f of archivos) {
      const src = leerFuente(join(RAIZ, f), 'utf8')
      malos.push(...violaciones(f, literales(src, true)))
    }
    expect(malos, `\n${malos.join('\n')}\n`).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// 3. Prompts de IA
// ---------------------------------------------------------------------------

/**
 * Archivos que arman prompts cuya salida ve el alumno: tienen que pedir voseo
 * rioplatense. (Los demás prompts, de docente, solo se revisan por tuteo.)
 */
const PROMPTS_AL_ALUMNO = [
  'lib/pista-ia.ts',
  'lib/education-context.ts',
  'lib/quiz-generation.ts',
  'lib/ensayo-ia.ts',
  'lib/revancha.ts',
  'app/api/quiz/revancha/route.ts',
  'app/api/explain-error/route.ts',
  // CB4: el prompt de la corrección salió de la ruta a la lib para poder medirlo sin servidor.
  'lib/corregir-corta.ts',
  // BI3: consignas y corrección del trabajo práctico autodidacta (pide voseo con REGLA_VOSEO).
  'lib/trabajo-practico-ia.ts',
]

/** Prompts de IA para el docente (se revisa que no tuteen). */
const PROMPTS_AL_DOCENTE = [
  'lib/como-hago-ia.ts',
  'lib/corregir-tipos-server.ts',
  'lib/corregir-tipos.ts',
  'lib/dividir-parrafo-server.ts',
  // BK1: el pedido de lectura del programa del alumno vive en lib/leer-programa-ia.ts (la ruta ya no lo arma).
  'lib/leer-programa-ia.ts',
  'app/api/teacher/programs/extract/route.ts',
  'app/api/teacher/programs/guide/route.ts',
  // AS0: el verificador de claves. Nadie lee su salida; se revisa igual que no tutee.
  'lib/verificar-pregunta.ts',
  // BB1: la extracción de preguntas de un examen viejo (el prompt está en lib/extraer-preguntas.ts; nadie lee la salida cruda).
  'lib/extraer-preguntas-server.ts',
  'lib/extraer-preguntas.ts',
]

/**
 * Archivos que NO piden voseo por sí mismos porque su prompt lo arma
 * lib/education-context.ts, que sí lo pide (y se prueba aparte). Cada uno con
 * su motivo. Si el pedido se mueve, esta lista se achica, no crece.
 */
const HEREDAN_EL_VOSEO: Record<string, string> = {
  'lib/quiz-generation.ts': 'su system prompt empieza con buildEducationSystemPrompt() de lib/education-context.ts',
  'app/api/quiz/revancha/route.ts': 'su system prompt sale de buildEducationSystemPrompt() de lib/education-context.ts',
  'app/api/explain-error/route.ts': 'su prompt sale de buildExplainErrorPrompt() de lib/education-context.ts',
  'lib/revancha.ts': 'no arma ningún prompt: es posproceso de la salida (el comentario «el prompt» no es un prompt)',
}

const RE_PIDE_VOSEO = /voseo|rioplatense|vos\b.*\bsos\b|\bsos\b.*\bvos\b/i

describe('AM3 · prompts de IA', () => {
  it('los archivos de prompts existen (la lista no quedó vieja)', () => {
    for (const f of [...PROMPTS_AL_ALUMNO, ...PROMPTS_AL_DOCENTE]) {
      expect(() => statSync(join(RAIZ, f)), f).not.toThrow()
    }
  })

  it('cualquier otro archivo que llama a la IA con un prompt está en una de las listas', () => {
    const conocidos = new Set([...PROMPTS_AL_ALUMNO, ...PROMPTS_AL_DOCENTE])
    const candidatos = [...listar('lib', /\.ts$/), ...listar('app', /\.tsx?$/)].filter((f) => {
      const src = leerFuente(join(RAIZ, f), 'utf8')
      return /\b(generateText|generateObject|streamText|streamObject)\s*\(/.test(src)
    })
    // Infraestructura que envuelve la llamada sin armar un prompt propio.
    const infraestructura = new Set(['lib/ai-usage.ts', 'lib/ai-guard.ts', 'lib/observability.ts', 'lib/modelos-ia.ts'])
    const sueltos = candidatos.filter((f) => !conocidos.has(f) && !infraestructura.has(f))
    expect(sueltos, `Archivos con prompt sin clasificar: ${sueltos.join(', ')}`).toEqual([])
  })

  it('lib/education-context.ts (de donde heredan los demás) pide voseo rioplatense', () => {
    const src = sinComentarios(leerFuente(join(RAIZ, 'lib/education-context.ts'), 'utf8'))
    expect(/voseo|rioplatense/i.test(src)).toBe(true)
  })

  for (const f of PROMPTS_AL_ALUMNO) {
    it(`${f} pide voseo rioplatense para lo que ve el alumno`, () => {
      if (HEREDAN_EL_VOSEO[f]) {
        const src = leerFuente(join(RAIZ, f), 'utf8')
        const usaElBuilder = /education-context/.test(src)
        // lib/revancha.ts no tiene prompt: solo se exige que siga sin tenerlo.
        const sinPrompt = !/\b(system|prompt)\s*:/.test(sinComentarios(src))
        expect(f === 'lib/revancha.ts' ? sinPrompt : usaElBuilder, `${f}: ya no hereda el voseo de education-context (${HEREDAN_EL_VOSEO[f]})`).toBe(true)
        return
      }
      const src = sinComentarios(leerFuente(join(RAIZ, f), 'utf8'))
      expect(RE_PIDE_VOSEO.test(src), `${f}: ningún prompt menciona voseo / rioplatense`).toBe(true)
    })
  }

  for (const f of PROMPTS_AL_ALUMNO) {
    it(`${f} no admite tuteo como alternativa («voseo/tuteo»)`, () => {
      const src = sinComentarios(leerFuente(join(RAIZ, f), 'utf8'))
      const admite = [...src.matchAll(/(?<!sin |no |nunca |ni )tuteo/gi)].map((m) => `${f}:${linea(src, m.index ?? 0)}`)
      expect(admite, `El prompt admite tuteo: ${admite.join(', ')}`).toEqual([])
    })
  }

  for (const f of [...PROMPTS_AL_ALUMNO, ...PROMPTS_AL_DOCENTE]) {
    it(`${f}: sus propias instrucciones no tutean`, () => {
      const src = leerFuente(join(RAIZ, f), 'utf8')
      const malos = violaciones(f, literales(src, false))
      expect(malos, `\n${malos.join('\n')}\n`).toEqual([])
    })
  }
})
