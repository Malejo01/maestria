/**
 * LS339 · Estructura de títulos de cada página.
 *
 * Un lector de pantalla salta de título en título: sin un h1 no sabe dónde está, con dos no sabe cuál manda, y un h1 seguido de un h3 le
 * hace creer que se perdió una sección. Para cada `page.tsx` de `app/` se arma, con `tests/lib/estructura-de-titulos.ts`, la lista de
 * títulos que dibuja (entrando en los componentes propios que usa) y se exige:
 *  - un h1 que no dependa de ningún estado, y no más de uno de ésos;
 *  - que el h1 venga antes que cualquier título más bajo;
 *  - que no haya saltos hacia abajo de más de un nivel (h1 → h3).
 * Es una lectura de la fuente, no del DOM: lo que no puede decidir queda en la lista de excepciones, cada una con su razón.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { estructuraDeTitulos, problemasDeTitulos, type Problema } from './lib/estructura-de-titulos'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

type Excepcion = { pagina: string; tipo: Problema['tipo']; razon: string }

const EXCEPCIONES: Excepcion[] = [
  { pagina: 'app/(portal)/i/[slug]/c/[token]/page.tsx', tipo: 'h1-condicional', razon: 'El link de un curso muestra un h1 por estado de quien mira: sin cuenta, la docente en su propio curso o con cuenta (sumarte); nunca más de uno a la vez.' },
  { pagina: 'app/(app)/autodidacta/[id]/page.tsx', tipo: 'varios-h1', razon: 'CL1 · La capa «Tenés un cuestionario empezado» trae su h1 y tapa la materia (diálogo modal, la página queda inerte): nunca se anuncian los dos a la vez.' },
  { pagina: 'app/(app)/practicar/page.tsx', tipo: 'h1-condicional', razon: 'El h1 lo pone cada paso del selector o la espera del cuestionario; la capa del borrador de la entrada (EQC15.4) deja de montarse al tocar generar.' },
  { pagina: 'app/(app)/teacher/alumnos/invitacion/[id]/page.tsx', tipo: 'salto', razon: 'El h3 de EditorPreparacion sólo sale con la prop `titulo` (varios grupos, en la ficha del alumno); esta página no la pasa.' },
  { pagina: 'app/(app)/teacher/institucion/unirse/[token]/page.tsx', tipo: 'h1-condicional', razon: 'El h1 está en cada rama del ternario: la invitación válida y la vencida (EstadoVacio nivel h1).' },
  { pagina: 'app/(app)/teacher/page.tsx', tipo: 'h1-condicional', razon: 'El panel del docente trae el h1 de la sección de la barra que está abierta (Hoy, Mis alumnos o grupos, Mis tareas, Mis materias) y el de sus esqueletos de carga: uno por estado.' },
  { pagina: 'app/(app)/teacher/tareas/[id]/revisar/page.tsx', tipo: 'h1-condicional', razon: 'Sale el h1 de «no existe» o el título del cuestionario en revisión (`tituloComoPagina`), según el caso.' },
  { pagina: 'app/(aula)/aula/[codigo]/page.tsx', tipo: 'h1-condicional', razon: 'La pantalla del link de un grupo muestra un h1 por estado: el aviso de «no encontrado» o el nombre de la materia; mientras carga no hay título.' },
  { pagina: 'app/(focus)/teacher/grupos/[id]/imprimir/page.tsx', tipo: 'h1-condicional', razon: 'El informe para imprimir dibuja el h1 al terminar de cargar (antes sólo muestra «Cargando»).' },
  { pagina: 'app/(focus)/teacher/tareas/[id]/imprimir/page.tsx', tipo: 'h1-condicional', razon: 'La hoja del examen dibuja su h1 sólo con el cuestionario cargado; sin él, la pantalla no tiene hoja.' },
]

function paginas(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const ruta = `${dir}/${nombre}`
    if (statSync(join(RAIZ, ruta)).isDirectory()) paginas(ruta, salida)
    else if (nombre === 'page.tsx') salida.push(ruta)
  }
  return salida
}

const leer = (ruta: string): string | null => (existsSync(join(RAIZ, ruta)) ? leerFuente(join(RAIZ, ruta)) : null)

describe('estructura de títulos de las páginas', () => {
  const todas = paginas('app')
  const resultados = todas.map((pagina) => ({ pagina, problemas: problemasDeTitulos(estructuraDeTitulos(pagina, leer)) }))
  const claveDe = (p: string, t: string) => `${p} · ${t}`
  const permitidas = new Set(EXCEPCIONES.map((e) => claveDe(e.pagina, e.tipo)))

  it('hay páginas que mirar', () => {
    expect(todas.length).toBeGreaterThan(40)
  })

  it('cada página cumple, salvo las de la lista de excepciones', () => {
    const sobran = resultados.flatMap((r) => r.problemas.filter((p) => !permitidas.has(claveDe(r.pagina, p.tipo))).map((p) => `${r.pagina}: ${p.tipo}: ${p.detalle}`))
    expect(sobran).toEqual([])
  })

  it('la lista de excepciones no tiene entradas viejas: cada una sigue siendo un problema real', () => {
    const vigentes = new Set(resultados.flatMap((r) => r.problemas.map((p) => claveDe(r.pagina, p.tipo))))
    for (const e of EXCEPCIONES) expect(vigentes.has(claveDe(e.pagina, e.tipo)), claveDe(e.pagina, e.tipo)).toBe(true)
  })

  it('cada excepción trae su razón', () => {
    for (const e of EXCEPCIONES) expect(e.razon.length, e.pagina).toBeGreaterThan(40)
  })

  it('no quedan páginas con títulos sin poder leerse (importaciones que no se resuelven)', () => {
    const sin = todas.flatMap((p) => estructuraDeTitulos(p, leer).sinResolver.map((s) => `${p}: ${s}`))
    expect(sin).toEqual([])
  })
})

describe('el analizador de títulos (autotest)', () => {
  const analizar = (archivos: Record<string, string>) => {
    const e = estructuraDeTitulos('app/page.tsx', (r) => archivos[r] ?? null)
    return { niveles: e.titulos.map((t) => `h${t.nivel}${t.condicional ? '?' : ''}`), problemas: problemasDeTitulos(e).map((p) => p.tipo) }
  }

  it('una página con un h1 y un h2 está bien', () => {
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <main><h1>A</h1><h2>B</h2></main> }' })).toEqual({ niveles: ['h1', 'h2'], problemas: [] })
  })

  it('sin h1, con dos h1, con el h1 tarde o con un salto h1 → h3, se marca', () => {
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <h2>B</h2> }' }).problemas).toEqual(['sin-h1'])
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <><h1>A</h1><h1>B</h1></> }' }).problemas).toEqual(['varios-h1'])
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <><h2>B</h2><h1>A</h1></> }' }).problemas).toEqual(['h1-tarde'])
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <><h1>A</h1><h3>B</h3></> }' }).problemas).toEqual(['salto'])
  })

  it('entra en los componentes propios: importados, del mismo archivo y cargados con dynamic', () => {
    const base = {
      'app/page.tsx': "import { Cab } from '@/components/cab'\nimport dynamic from 'next/dynamic'\nconst Cola = dynamic(() => import('@/components/cola').then((m) => m.Cola))\nfunction Medio() { return <h2>M</h2> }\nexport default function P() { return <><Cab /><Medio /><Cola /></> }",
      'components/cab.tsx': 'export function Cab() { return <h1>C</h1> }',
      'components/cola.tsx': 'export function Cola() { return <h2>Z</h2> }',
    }
    expect(analizar(base)).toEqual({ niveles: ['h1', 'h2', 'h2'], problemas: [] })
  })

  it('un título bajo `&&`, un ternario, un if o un atributo es condicional; un h1 sólo condicional se marca', () => {
    expect(analizar({ 'app/page.tsx': 'export default function P({ a }) { return <>{a && <h1>A</h1>}</> }' })).toEqual({ niveles: ['h1?'], problemas: ['h1-condicional'] })
    expect(analizar({ 'app/page.tsx': 'export default function P({ a }) { if (a) return <h1>X</h1>\n return <h1>Y</h1> }' }).niveles).toEqual(['h1?', 'h1'])
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <><h1>A</h1><X fallback={<h1>S</h1>} /></> }' }).problemas).toEqual([])
  })

  it('los niveles configurables se leen: TituloEntrada, EstadoVacio y RepasarHoy', () => {
    const f = 'export default function P() { return <><TituloEntrada>A</TituloEntrada><TituloEntrada nivel={2}>B</TituloEntrada><EstadoVacio titulo="x" nivel="h3" /><EstadoVacio titulo="y" nivel="p" /><RepasarHoy nivelTitulo={3} /></> }'
    expect(analizar({ 'app/page.tsx': f }).niveles).toEqual(['h1', 'h2', 'h3', 'h3'])
  })

  it('una página que sólo redirige no pide títulos; los diálogos no cuentan', () => {
    expect(analizar({ 'app/page.tsx': "import { redirect } from 'next/navigation'\nexport default function P() { redirect('/x') }" }).problemas).toEqual([])
    expect(analizar({ 'app/page.tsx': 'export default function P() { return <><h1>A</h1><Dialog><DialogContent><h3>X</h3></DialogContent></Dialog></> }' }).niveles).toEqual(['h1'])
  })

  it('un componente que se llama a sí mismo no cuelga el análisis', () => {
    expect(analizar({ 'app/page.tsx': 'function A() { return <><h1>A</h1><A /></> }\nexport default function P() { return <A /> }' }).niveles).toEqual(['h1'])
  })
})
