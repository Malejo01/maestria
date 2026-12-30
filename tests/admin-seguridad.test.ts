import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS275 · Guardia de fuente de /admin y /api/admin (sin programas, que cubre LS263).
 *
 * El proxy ya responde 404 a quien no está en `ADMIN_EMAILS`, pero es defensa en profundidad: cada página y cada
 * ruta tiene que chequear por su cuenta, ANTES de leer nada. El layout de /admin tampoco alcanza: en App Router el
 * layout y la página se evalúan en paralelo, así que la consulta de una página corre aunque el layout termine en 404.
 */

const RAIZ = path.resolve(__dirname, '..')
const rel = (f: string) => path.relative(RAIZ, f).split(path.sep).join('/')

function archivos(dir: string, nombre: RegExp): string[] {
  const salida: string[] = []
  for (const n of readdirSync(dir)) {
    const ruta = path.join(dir, n)
    if (statSync(ruta).isDirectory()) salida.push(...archivos(ruta, nombre))
    else if (nombre.test(n)) salida.push(ruta)
  }
  return salida
}

const sinProgramas = (f: string) => !rel(f).includes('/programas/')
const paginas = archivos(path.join(RAIZ, 'app/admin'), /^page\.tsx$/).filter(sinProgramas).sort()
const rutas = archivos(path.join(RAIZ, 'app/api/admin'), /^route\.ts$/).filter(sinProgramas).sort()

/** Cuerpo de cada función exportada (`export async function X` o `export default async function X`), hasta la siguiente. */
function funcionesExportadas(fuente: string): { nombre: string; cuerpo: string }[] {
  const re = /export (?:default )?async function (\w+)/g
  const inicios = [...fuente.matchAll(re)].map((m) => ({ nombre: m[1], desde: m.index ?? 0 }))
  return inicios.map((x, i) => ({ nombre: x.nombre, cuerpo: fuente.slice(x.desde, inicios[i + 1]?.desde ?? fuente.length) }))
}

/** La primera lectura que no es la sesión: el pedido, la base, o una función de lectura del servidor. */
const LECTURA = /req\.json\(|req\.formData\(|request\.json\(|\bsql`|await (?:leer|listar|contar|crear|activar|guardar|quitar|acreditar|marcar|cambiar|readAiUsage)\w*\(/

describe('LS275 · /admin y /api/admin chequean por su cuenta', () => {
  it('encuentra las páginas y las rutas (si no, el buscador está roto)', () => {
    expect(paginas.length).toBeGreaterThanOrEqual(8)
    expect(rutas.length).toBeGreaterThanOrEqual(9)
  })

  it.each(rutas.map(rel))('%s: cada handler llama a getAdminViewer y responde 404 antes de leer el pedido o la base', (ruta) => {
    const manejadores = funcionesExportadas(readFileSync(path.join(RAIZ, ruta), 'utf8')).filter((f) => /^(GET|POST|PUT|PATCH|DELETE)$/.test(f.nombre))
    expect(manejadores.length, `${ruta} no exporta handlers`).toBeGreaterThan(0)
    for (const { nombre, cuerpo } of manejadores) {
      const admin = cuerpo.indexOf('getAdminViewer()')
      expect(admin, `${ruta} ${nombre}: no llama a getAdminViewer()`).toBeGreaterThanOrEqual(0)
      const lectura = cuerpo.search(LECTURA)
      expect(lectura === -1 || admin < lectura, `${ruta} ${nombre}: lee el pedido o la base antes de chequear al admin`).toBe(true)
      expect(cuerpo.slice(admin), `${ruta} ${nombre}: sin admin tiene que responder 404`).toMatch(/status:\s*404|new NextResponse\(null,\s*\{\s*status:\s*404/)
    }
  })

  it.each(paginas.map(rel))('%s: la página misma llama a getAdminViewer y a notFound() antes de leer datos', (pagina) => {
    const [principal] = funcionesExportadas(readFileSync(path.join(RAIZ, pagina), 'utf8'))
    expect(principal, `${pagina} no exporta una función`).toBeTruthy()
    const { cuerpo } = principal
    const admin = cuerpo.indexOf('getAdminViewer()')
    expect(admin, `${pagina}: no llama a getAdminViewer() (no alcanza con el layout: se evalúa en paralelo)`).toBeGreaterThanOrEqual(0)
    expect(cuerpo, `${pagina}: sin admin tiene que hacer notFound()`).toContain('notFound()')
    const lectura = cuerpo.search(LECTURA)
    expect(lectura === -1 || admin < lectura, `${pagina}: lee datos antes de chequear al admin`).toBe(true)
  })

  it('ninguna ruta de admin toma de su cuerpo el id de una cuenta para actuar en su nombre', () => {
    // `docenteId` en planes y fundadora es el objeto de la acción (el admin acredita a OTRO docente), no la identidad de quien la hace.
    const PERMITIDAS: Record<string, string[]> = {
      'app/api/admin/planes/route.ts': ['docenteId'],
      'app/api/admin/planes/fundadora/route.ts': ['docenteId'],
      // alumnoId es un campo de la fila que se lee (decide si se muestra el nombre), no algo que venga en el pedido: el GET no lee cuerpo.
      'app/api/admin/opiniones/route.ts': ['alumnoId'],
      // Aprobado por Mauro (O1/K7), 29/12: `userId` es el docente que el admin saca de ESE instituto (se busca por institución + user_id).
      'app/api/admin/instituciones/portal/[id]/docentes/[userId]/route.ts': ['userId'],
    }
    for (const ruta of rutas.map(rel)) {
      const fuente = readFileSync(path.join(RAIZ, ruta), 'utf8')
      const claves = new Set(fuente.match(/\b(?:userId|usuarioId|alumnoId|alumnaId|studentId|teacherId|docenteId|actorId|creadoPorId|adminId)\b/g) ?? [])
      for (const k of PERMITIDAS[ruta] ?? []) claves.delete(k)
      expect([...claves], `${ruta} acepta un id de cuenta (${[...claves].join(', ')}): hay que justificarlo en PERMITIDAS`).toEqual([])
    }
  })

  it('quien actúa (acreditadoPor, creadoPor, cargadoPor, marcadoPor) sale del admin de la sesión, nunca del cuerpo', () => {
    for (const ruta of rutas.map(rel)) {
      const fuente = readFileSync(path.join(RAIZ, ruta), 'utf8')
      for (const m of fuente.matchAll(/(acreditadoPor|creadoPor|cargadoPor|marcadoPor|respondidoPor):\s*([^,\n]+)/g)) {
        expect(m[2], `${ruta}: ${m[1]} no sale del admin de la sesión`).toMatch(/admin\b|admin\./)
      }
    }
  })

  it('los listados con emails son de docentes; el buzón de reportes no devuelve el email de quien reportó', () => {
    for (const f of ['lib/admin/docentes-server.ts', 'lib/embudo-server.ts']) {
      expect(readFileSync(path.join(RAIZ, f), 'utf8'), `${f}: sus listados con email tienen que ser solo de docentes`).toMatch(/role = 'DOCENTE'/)
    }
    // El email del buzón se lee solo para saber si quien reportó es el admin (no se muestra a nadie): aparece en el tipo de la fila, en esa comparación y en el SELECT.
    const buzon = readFileSync(path.join(RAIZ, 'lib/reportes-server.ts'), 'utf8')
    expect(buzon.match(/\bemail\b/g)?.length ?? 0, 'lib/reportes-server.ts usa el email en un lugar nuevo: no puede llegar a la respuesta').toBeLessThanOrEqual(4)
  })
})
