/**
 * AG4 · Ninguna lista principal queda en blanco cuando no hay datos.
 *
 * Análisis estático (mismo enfoque que tests/sistema-de-diseno.test.ts). Cada
 * pantalla principal dibuja su vacío con `<EstadoVacio>` (components/sistema/
 * estado-vacio.tsx). El test lee cada `<EstadoVacio ...>` del archivo (con las
 * llaves balanceadas, no por ventana de caracteres) y exige que:
 *
 *   - `titulo` y `detalle` salgan de lib/textos.ts (raíz importada de ahí) y no
 *     sean una frase suelta: dicen qué es y para qué sirve;
 *   - `accion` tenga un `<Boton>`, `<Button>`, `<Link>` o `<a>`: el primer paso.
 *
 * Tres pantallas arman su vacío a mano (EXCEPCIONES, con el motivo); esas se
 * miran con una ventana de código y los mismos criterios.
 *
 * `analizar*` se prueba también contra fixtures, para que se vea que el test
 * se pone rojo cuando un vacío queda mal.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')

// ── Análisis ───────────────────────────────────────────────────────────────

/** Los nombres que el archivo importa de lib/textos (con su alias). */
function nombresDeTextos(codigo: string): Set<string> {
  const nombres = new Set<string>()
  for (const m of codigo.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@\/lib\/textos['"]/g)) {
    for (const parte of m[1].split(',')) {
      const limpio = parte.trim().replace(/^type\s+/, '')
      if (!limpio) continue
      const alias = limpio.split(/\s+as\s+/)
      nombres.add((alias[1] ?? alias[0]).trim())
    }
  }
  // Alias locales de un bloque de textos: `const T = ENSAYO.correcciones`.
  for (const m of codigo.matchAll(/^\s*const\s+(\w+)\s*=\s*(\w+)[.\s]/gm)) {
    if (nombres.has(m[2])) nombres.add(m[1])
  }
  return nombres
}

/** Cada `<EstadoVacio ...>` (autocerrado) con sus llaves balanceadas. */
function elementosEstadoVacio(codigo: string): string[] {
  const salida: string[] = []
  let i = -1
  while ((i = codigo.indexOf('<EstadoVacio', i + 1)) >= 0) {
    let profundidad = 0
    let j = i + '<EstadoVacio'.length
    for (; j < codigo.length; j++) {
      const c = codigo[j]
      if (c === '{') profundidad++
      else if (c === '}') profundidad--
      else if (profundidad === 0 && c === '>') break
    }
    salida.push(codigo.slice(i, j + 1))
  }
  return salida
}

/** El valor `{...}` de una propiedad del elemento, o null si no está. */
function propiedad(elemento: string, nombre: string): string | null {
  const inicio = elemento.search(new RegExp(`(?<![\\p{L}\\d_-])${nombre}=\\{`, 'u'))
  if (inicio < 0) return null
  let k = elemento.indexOf('{', inicio)
  const desde = k
  let profundidad = 0
  for (; k < elemento.length; k++) {
    if (elemento[k] === '{') profundidad++
    else if (elemento[k] === '}' && --profundidad === 0) break
  }
  return elemento.slice(desde + 1, k)
}

const RAIZ_DE_TEXTO = /(?<![\p{L}\d_.])([A-Za-z_][\w]*)(?=\s*[.(])/gu

/** ¿La expresión sale de textos? Raíces importadas (o locales declaradas) y sin comillas sueltas. */
function saleDeTextos(expresion: string, textos: Set<string>, locales: string[]): boolean {
  // Las comparaciones (`modalidad === 'particular'`) tienen comillas legítimas.
  const sinComparaciones = expresion.replace(/[=!]==?\s*(['"`]).*?\1/g, '')
  if (/['"`]/.test(sinComparaciones)) return false
  const raices = [...sinComparaciones.matchAll(RAIZ_DE_TEXTO)].map((m) => m[1])
  const propias = raices.filter((r) => textos.has(r) || locales.includes(r))
  return propias.length > 0
}

const ACCION = /<(?:Boton|Button|Link|a)(?![\p{L}\d_])/u

function analizarElementos(codigo: string, minimo: number, locales: string[] = []): string[] {
  const problemas: string[] = []
  const elementos = elementosEstadoVacio(codigo)
  if (elementos.length < minimo) problemas.push(`hay ${elementos.length} <EstadoVacio> y se esperaban al menos ${minimo}`)
  const textos = nombresDeTextos(codigo)
  elementos.forEach((el, n) => {
    const etiqueta = `<EstadoVacio> n.º ${n + 1}`
    const titulo = propiedad(el, 'titulo')
    const detalle = propiedad(el, 'detalle')
    const accion = propiedad(el, 'accion')
    if (titulo === null || !saleDeTextos(titulo, textos, locales)) problemas.push(`${etiqueta}: el título no sale de lib/textos.ts`)
    if (detalle === null) problemas.push(`${etiqueta}: falta el detalle (para qué sirve)`)
    else if (!saleDeTextos(detalle, textos, locales)) problemas.push(`${etiqueta}: el detalle no sale de lib/textos.ts`)
    if (accion === null || !ACCION.test(accion)) problemas.push(`${etiqueta}: falta la acción (un botón o link al primer paso)`)
  })
  return problemas
}

/** Para los vacíos armados a mano: una ventana alrededor del marcador. */
function analizarVentana(codigo: string, marcador: string, antes: number, despues: number): string[] {
  const i = codigo.indexOf(marcador)
  if (i < 0) return [`no encuentro «${marcador}»`]
  const ventana = codigo.slice(Math.max(0, i - antes), i + despues)
  const problemas: string[] = []
  if (/return null/.test(codigo.slice(i, i + despues))) problemas.push('queda en blanco (return null)')
  if (!/(?<![\p{L}\d_.])(?:T|vacio|[A-Z][A-Z_]{2,})\.[A-Za-z]/u.test(ventana)) problemas.push('el texto no sale de lib/textos.ts')
  if (/>\s*[A-ZÁÉÍÓÚ][a-záéíóúñ]+(?: [a-záéíóúñ]+){3,}/.test(ventana)) problemas.push('hay una frase suelta en el JSX')
  if (!/\.detalle(?![\p{L}\d_])/u.test(ventana)) problemas.push('no hay detalle')
  if (!ACCION.test(ventana)) problemas.push('no hay botón ni link')
  return problemas
}

function leer(archivo: string): string {
  const ruta = join(RAIZ, archivo)
  expect(existsSync(ruta), `no existe ${archivo}`).toBe(true)
  return readFileSync(ruta, 'utf8')
}

// ── El inventario ──────────────────────────────────────────────────────────

/** Pantallas con `<EstadoVacio>`; `minimo` es cuántos tiene hoy (no se pueden perder). */
const CON_ESTADO_VACIO: { nombre: string; archivo: string; minimo: number; locales?: string[] }[] = [
  { nombre: 'Mis materias', archivo: 'components/docente/mis-materias.tsx', minimo: 2 },
  { nombre: 'Mis grupos / tu link', archivo: 'components/docente/mis-grupos.tsx', minimo: 2 },
  { nombre: 'Banco de preguntas', archivo: 'components/docente/banco-de-preguntas.tsx', minimo: 2 },
  { nombre: '«Esta semana»', archivo: 'components/docente/esta-semana.tsx', minimo: 2 },
  { nombre: 'Correcciones', archivo: 'components/docente/correcciones.tsx', minimo: 1 },
  { nombre: 'Grupo · diagnósticos', archivo: 'components/docente/grupo/diagnosticos-del-grupo.tsx', minimo: 1 },
  { nombre: 'Grupo · tareas', archivo: 'components/docente/grupo/tareas-del-grupo.tsx', minimo: 1 },
  { nombre: 'Grupo · planilla', archivo: 'components/docente/grupo/planilla-del-grupo.tsx', minimo: 1 },
  { nombre: 'Grupo · temas', archivo: 'components/docente/grupo/temas-del-grupo.tsx', minimo: 1 },
  // `vacio` es una constante local de la página que elige el texto de lib/textos.ts según el caso.
  { nombre: 'Alumno · Mis tareas (aulas)', archivo: 'components/alumno/mis-aulas.tsx', minimo: 1, locales: ['vacio'] },
  { nombre: 'Alumno · Mi progreso (historial)', archivo: 'app/(app)/history/historial-cliente.tsx', minimo: 1 },
  { nombre: 'Alumno · Tips', archivo: 'components/tips-chest.tsx', minimo: 1 },
  { nombre: 'Autodidacta · Mis materias', archivo: 'app/(app)/autodidacta/page.tsx', minimo: 1 },
]

/** Arman su vacío a mano. Se miran por ventana. Cada una dice por qué no usa `<EstadoVacio>`. */
const EXCEPCIONES = [
  {
    nombre: 'Mis alumnos',
    archivo: 'components/docente/mis-alumnos.tsx',
    marcador: 'function Vacio(',
    antes: 0,
    despues: 900,
    motivo: 'el vacío cambia según haya materia o no, y sin materia no repite el botón (lo da el arranque guiado)',
  },
  {
    nombre: 'Mis tareas (guardadas)',
    archivo: 'components/docente/mis-tareas.tsx',
    marcador: 'tareasLeidas && teacherQuizzes.length === 0 && (',
    antes: 0,
    despues: 700,
    motivo: 'todavía no migró al componente',
  },
  {
    nombre: 'Diagnóstico de la ficha del alumno',
    archivo: 'components/docente/seccion-diagnostico.tsx',
    marcador: 'diagnosticos.length === 0 ?',
    antes: 1800,
    despues: 200,
    motivo: 'el encabezado fijo de la sección (título, detalle y «Armar diagnóstico») es el vacío; la línea de abajo solo lo completa',
  },
]

/** Vacíos que a propósito no dicen nada, con el motivo. */
const EXENTAS = [
  {
    nombre: 'Reportes del grupo',
    archivo: 'components/docente/grupo/reportes-del-grupo.tsx',
    marcador: 'if (reportes.length === 0) return null',
    motivo: 'es un aviso condicional (lo que reportaron los alumnos): sin reportes no hay nada que avisar',
  },
]

describe('AG4 · estados vacíos de las pantallas principales', () => {
  for (const p of CON_ESTADO_VACIO) {
    it(`${p.nombre}: usa <EstadoVacio> con título y detalle de textos y una acción`, () => {
      expect(analizarElementos(leer(p.archivo), p.minimo, p.locales), p.archivo).toEqual([])
    })
  }

  for (const e of EXCEPCIONES) {
    it(`${e.nombre}: vacío armado a mano (${e.motivo})`, () => {
      expect(analizarVentana(leer(e.archivo), e.marcador, e.antes, e.despues), e.archivo).toEqual([])
    })
  }

  for (const e of EXENTAS) {
    it(`${e.nombre}: queda en blanco a propósito (${e.motivo})`, () => {
      expect(leer(e.archivo)).toContain(e.marcador)
    })
  }
})

// ── El test también tiene que poder fallar ─────────────────────────────────

describe('AG4 · el análisis detecta un vacío mal hecho (fixtures)', () => {
  const importa = `import { MIS_COSAS as T } from '@/lib/textos'\n`

  it('un vacío completo da verde', () => {
    const bien = `${importa}<EstadoVacio titulo={T.vacio.titulo} detalle={T.vacio.detalle} accion={<Boton>{T.vacio.ir}</Boton>} />`
    expect(analizarElementos(bien, 1)).toEqual([])
  })

  it('un <p> con el texto y un <Link> ajeno, sin <EstadoVacio>, da rojo', () => {
    const mal = `${importa}function Lista() { return (<div><p>{T.vacio.detalle}</p></div>) }\nfunction Otra() { return <Link href="/x">ir</Link> }`
    const problemas = analizarElementos(mal, 1)
    expect(problemas.length).toBeGreaterThan(0)
    expect(problemas[0]).toMatch(/0 <EstadoVacio>/)
  })

  it('el mismo caso por ventana también da rojo cuando el <Link> está fuera del vacío', () => {
    const mal = `${importa}{lista.length === 0 && <p>{T.vacio.detalle}</p>}\n${'x'.repeat(1500)}\n<Link href="/x">ir</Link>`
    expect(analizarVentana(mal, 'lista.length === 0', 0, 400)).toContain('no hay botón ni link')
  })

  it('un <EstadoVacio> sin acción da rojo', () => {
    const mal = `${importa}<EstadoVacio titulo={T.vacio.titulo} detalle={T.vacio.detalle} />`
    expect(analizarElementos(mal, 1).join(' ')).toMatch(/falta la acción/)
  })

  it('un <EstadoVacio> con acción que no es botón ni link da rojo', () => {
    const mal = `${importa}<EstadoVacio titulo={T.vacio.titulo} detalle={T.vacio.detalle} accion={<span>{T.vacio.ir}</span>} />`
    expect(analizarElementos(mal, 1).join(' ')).toMatch(/falta la acción/)
  })

  it('un título con frase suelta (no de textos) da rojo', () => {
    const mal = `${importa}<EstadoVacio titulo={'Todavía no hay nada'} detalle={T.vacio.detalle} accion={<Boton>x</Boton>} />`
    expect(analizarElementos(mal, 1).join(' ')).toMatch(/el título no sale de lib\/textos/)
  })

  it('sin detalle (no dice para qué sirve) da rojo', () => {
    const mal = `${importa}<EstadoVacio titulo={T.vacio.titulo} accion={<Boton>x</Boton>} />`
    expect(analizarElementos(mal, 1).join(' ')).toMatch(/falta el detalle/)
  })

  it('un texto cuya raíz no se importa de lib/textos da rojo', () => {
    const mal = `<EstadoVacio titulo={otra.cosa} detalle={otra.detalle} accion={<Boton>x</Boton>} />`
    expect(analizarElementos(mal, 1).join(' ')).toMatch(/no sale de lib\/textos/)
  })

  it('las comparaciones con comillas dentro de un ternario de textos no se toman por frase suelta', () => {
    const bien = `${importa}<EstadoVacio titulo={m === 'x' ? T.a.titulo : T.b.titulo} detalle={T.vacio.detalle} accion={<Boton>x</Boton>} />`
    expect(analizarElementos(bien, 1)).toEqual([])
  })

  it('perder un <EstadoVacio> que ya había da rojo', () => {
    const bien = `${importa}<EstadoVacio titulo={T.vacio.titulo} detalle={T.vacio.detalle} accion={<Boton>x</Boton>} />`
    expect(analizarElementos(bien, 2).join(' ')).toMatch(/se esperaban al menos 2/)
  })

  it('un return null como vacío da rojo por ventana', () => {
    const mal = `${importa}if (items.length === 0) return null\n<Boton>x</Boton> {T.vacio.detalle}`
    expect(analizarVentana(mal, 'items.length === 0', 0, 200)).toContain('queda en blanco (return null)')
  })
})
