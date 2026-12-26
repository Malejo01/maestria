/**
 * LS403 · Cambio de pantalla para quien usa lector: (1) el anunciador de rutas de Next lee `document.title` y solo anuncia si CAMBIÓ,
 * así que una pantalla y su hija directa no pueden compartir título; (2) ningún layout fija un `<title>` que pise al de la página;
 * (3) el foco no queda en un elemento que ya no existe: el caparazón monta `FocoAlNavegar` y `#contenido` recibe foco.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const APP = join(RAIZ, 'app')
const leer = (rel: string) => readFileSync(join(RAIZ, rel), 'utf8')

function paginas(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) paginas(ruta, salida)
    else if (n === 'page.tsx') salida.push(ruta)
  }
  return salida
}

/** La expresión del título de una página con `metadata` estática, o `null` si no la tiene (o es dinámica con `generateMetadata`). */
function tituloEstatico(ruta: string): string | null {
  const fuente = readFileSync(ruta, 'utf8')
  const expresion = fuente.match(/export const metadata\b[^=]*=\s*\{\s*title:\s*([^,}]+)/)?.[1].trim()
  if (!expresion) return null
  // `T` y `TIT` son alias distintos en cada archivo: se compara con la constante real de `lib/textos` (`MI_CUENTA.titulo`), y si el alias es local, con el archivo.
  const alias = expresion.match(/^(\w+)\./)?.[1]
  if (!alias) return expresion
  const real = fuente.match(new RegExp(`\\b(\\w+)\\s+as\\s+${alias}\\b`))?.[1] ?? (new RegExp(`import\\s*\\{[^}]*\\b${alias}\\b[^}]*\\}\\s*from\\s*'@/lib/textos'`).test(fuente) ? alias : `${ruta}#${alias}`)
  return expresion.replace(new RegExp(`^${alias}`), real)
}

// EQB5.1 · Se resuelve con Node (también a través de una junction), no con una ruta a `node_modules` armada a mano.
const require = createRequire(import.meta.url)

describe('LS403 · el anuncio del cambio de pantalla', () => {
  it('Next anuncia el título (o el h1 si no hay) y solo cuando cambió: lo que esta guardia da por sentado', () => {
    const anunciador = readFileSync(require.resolve('next/dist/client/components/app-router-announcer.js'), 'utf8')
    expect(anunciador).toContain('document.title')
    expect(anunciador).toMatch(/querySelector\('h1'\)/)
    expect(anunciador).toContain('previousTitle.current !== currentTitle')
  })

  it('ninguna página comparte el título estático con la página de la que cuelga: si no, ir de una a otra no se anuncia', () => {
    const todas = paginas(APP)
    const con = new Set(todas)
    const iguales: string[] = []
    for (const p of todas) {
      const titulo = tituloEstatico(p)
      if (!titulo) continue
      let dir = dirname(dirname(p))
      while (dir.startsWith(APP) && dir !== dirname(APP)) {
        const padre = join(dir, 'page.tsx')
        if (con.has(padre)) {
          if (tituloEstatico(padre) === titulo) iguales.push(`${relative(RAIZ, p).split(sep).join('/')} = ${relative(RAIZ, padre).split(sep).join('/')} (${titulo})`)
          break
        }
        dir = dirname(dir)
      }
    }
    expect(iguales, 'dale a la hija un título propio (generateMetadata)').toEqual([])
  })

  it('el muestrario de un nivel tiene su propio título (antes compartía el de /probar)', () => {
    const hija = leer('app/(entrada)/probar/[nivel]/page.tsx')
    expect(hija).toContain('generateMetadata')
    expect(hija).toContain('tituloDeMuestra(')
  })

  it('ningún layout ni página escribe un <title> a mano: el título sale de metadata', () => {
    const todos: string[] = []
    const buscar = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const ruta = join(dir, n)
        if (statSync(ruta).isDirectory()) buscar(ruta)
        else if (/^(layout|page)\.tsx$/.test(n)) todos.push(ruta)
      }
    }
    buscar(APP)
    const con = todos.filter((r) => /<title[\s>]/.test(readFileSync(r, 'utf8'))).map((r) => relative(RAIZ, r))
    expect(con).toEqual([])
  })
})

describe('LS403 · el foco después de navegar', () => {
  it('el caparazón monta FocoAlNavegar y su <main id="contenido"> acepta foco (tabIndex -1)', () => {
    const caparazon = leer('components/caparazon/caparazon.tsx')
    expect(caparazon).toContain('<FocoAlNavegar />')
    expect(caparazon).toMatch(/id="contenido"[\s\S]{0,200}tabIndex=\{-1\}/)
  })

  it('FocoAlNavegar solo mueve el foco si se perdió, y no en la primera carga', () => {
    const fuente = leer('components/caparazon/foco-al-navegar.tsx')
    expect(fuente).toContain('recuperarFoco(document)')
    expect(fuente).toContain('anterior.current === actual')
    expect(existsSync(join(RAIZ, 'lib/foco-al-navegar.ts'))).toBe(true)
  })
})

describe('LS406 · todo layout de sección monta el foco al navegar', () => {
  /** Secciones sin `FocoAlNavegar`, con el motivo. Hoy ninguna: toda sección navega con el router del cliente. */
  const EXCEPCIONES: Record<string, string> = {}

  /** El layout de cada sección: los hijos directos de `app/` (grupos de rutas y `admin`) que tienen `layout.tsx`. */
  const secciones = readdirSync(APP)
    .filter((n) => statSync(join(APP, n)).isDirectory() && existsSync(join(APP, n, 'layout.tsx')))
    .map((n) => `app/${n}/layout.tsx`)

  it('encuentra las seis secciones que hay hoy', () => {
    expect(secciones.sort()).toEqual(['app/(app)/layout.tsx', 'app/(aula)/layout.tsx', 'app/(entrada)/layout.tsx', 'app/(focus)/layout.tsx', 'app/(portal)/layout.tsx', 'app/(publica)/layout.tsx', 'app/admin/layout.tsx'])
  })

  /** Lo que arma la sección: su layout y los componentes de marco que usa (el caparazón o el marco de entrada). */
  const marco = (layout: string) => {
    const fuente = leer(layout)
    const extra = /<Caparazon\b/.test(fuente) ? leer('components/caparazon/caparazon.tsx') : /<MarcoDeEntrada\b/.test(fuente) ? leer('components/entrada/marco-de-entrada.tsx') : ''
    return `${fuente}\n${extra}`
  }

  for (const layout of ['app/(app)/layout.tsx', 'app/(aula)/layout.tsx', 'app/(entrada)/layout.tsx', 'app/(focus)/layout.tsx', 'app/(portal)/layout.tsx', 'app/(publica)/layout.tsx', 'app/admin/layout.tsx']) {
    it(`${layout} monta <FocoAlNavegar /> y tiene un elemento #contenido con tabIndex -1 (o tiene su excepción)`, () => {
      if (layout in EXCEPCIONES) return
      const fuente = marco(layout)
      expect(fuente, `${layout}: sin FocoAlNavegar`).toContain('<FocoAlNavegar />')
      expect(fuente, `${layout}: sin #contenido enfocable`).toMatch(/id="contenido"[^>]*tabIndex=\{-1\}|tabIndex=\{-1\}[^>]*id="contenido"|id="contenido"[\s\S]{0,300}tabIndex=\{-1\}/)
    })
  }

  it('la lista de excepciones no tiene sobrantes', () => {
    for (const layout of Object.keys(EXCEPCIONES)) expect(secciones, `${layout} ya no existe`).toContain(layout)
  })

  it('FocoAlNavegar lleva su propio Suspense (useSearchParams en pantallas estáticas)', () => {
    expect(leer('components/caparazon/foco-al-navegar.tsx')).toContain('<Suspense fallback={null}>')
  })
})
