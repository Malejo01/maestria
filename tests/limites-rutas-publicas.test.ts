/**
 * LS349 · Toda ruta de `/api` que se puede llamar sin cuenta real (las de `RUTAS_PUBLICAS_DE_API`: invitado, anónimo, webhook, cron)
 * y que ESCRIBE (POST, PUT, PATCH, DELETE) tiene un tope de pedidos: el general de `reglaDeTope` (por IP sin cuenta), o uno propio
 * anotado acá con su motivo. Una ruta pública nueva que escribe y quede exenta del general sin figurar acá rompe este test.
 * Una anotación que ya no hace falta (la ruta dejó de ser exenta o de existir) también rompe.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { RUTAS_PUBLICAS_DE_API } from '@/lib/rutas-publicas'
import { reglaDeTope } from '@/lib/tope-de-escrituras'

const RAIZ = path.resolve(__dirname, '..')
const ESCRITURAS = ['POST', 'PUT', 'PATCH', 'DELETE']

/** ruta -> qué la limita en lugar del tope general. */
const LIMITE_PROPIO: Record<string, string> = {
  '/api/auth/[...nextauth]': 'Auth.js: el ingreso con Google lo valida el proveedor; sin escrituras propias que se puedan inflar desde afuera',
  '/api/pagos/mercadopago': 'webhook: la firma `x-signature` se valida antes de tocar la base (un pedido sin firma da 401 sin costo)',
  '/api/cron/respaldo': 'cron: exige CRON_SECRET (solo GET; sin firma correcta no hace nada)',
  '/api/cron/aviso-semanal': 'cron: exige CRON_SECRET',
  '/api/cron/mails-docente': 'cron: exige CRON_SECRET',
  '/api/ingreso/codigo': 'tope propio en la base (lib/ingreso-email-server): por IP y hora, por email y hora, y un diario global de mails',
  '/api/student/en-vivo': 'latido del alumno: `latidoPermitido(viewer.id)`, un aviso cada pocos segundos por persona',
}

function rutas(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = path.join(dir, n)
    if (statSync(r).isDirectory()) return rutas(r)
    return n === 'route.ts' ? [r] : []
  })
}

/** Métodos de escritura que exporta el archivo (`export function POST`, `export const POST`, `export const { GET, POST } = ...`). */
export function escrituras(fuente: string): string[] {
  const hallados = new Set<string>()
  for (const m of fuente.matchAll(/export\s+(?:async\s+)?function\s+(\w+)|export\s+const\s+(\w+)|export\s+const\s*\{([^}]*)\}|export\s*\{([^}]*)\}/g)) {
    const nombres = [m[1], m[2], ...(m[3] ?? '').split(','), ...(m[4] ?? '').split(',')].map((n) => n?.trim().split(/\s+as\s+/).pop() ?? '')
    for (const n of nombres) if (ESCRITURAS.includes(n)) hallados.add(n)
  }
  return [...hallados]
}

const API = path.join(RAIZ, 'app', 'api')
const PUBLICAS = rutas(API)
  .map((archivo) => ({
    ruta: '/api/' + path.relative(API, path.dirname(archivo)).split(path.sep).join('/'),
    metodos: escrituras(readFileSync(archivo, 'utf8')),
  }))
  .filter(({ ruta }) => RUTAS_PUBLICAS_DE_API.some((p) => ruta === p || ruta.startsWith(p + '/')))

/** Una ruta con segmentos dinámicos, como la ve el proxy. */
const comoPedido = (ruta: string) => ruta.replace(/\[\.\.\.\w+\]/g, 'x').replace(/\[\w+\]/g, '1')

describe('LS349 · autotest del detector de escrituras', () => {
  it('lee funciones, constantes y desestructurados', () => {
    expect(escrituras('export async function POST() {}\nexport function GET() {}')).toEqual(['POST'])
    expect(escrituras('export const { GET, POST } = handlers')).toEqual(['POST'])
    expect(escrituras('export const DELETE = async () => {}')).toEqual(['DELETE'])
    expect(escrituras('export function GET() {}')).toEqual([])
  })
})

describe('LS349 · las rutas públicas que escriben tienen tope', () => {
  const conEscritura = PUBLICAS.filter((r) => r.metodos.length > 0)

  it('hay rutas públicas que revisar', () => expect(conEscritura.length).toBeGreaterThan(10))

  it('cada una cae en el tope general de reglaDeTope o figura en LIMITE_PROPIO', () => {
    const sinTope: string[] = []
    for (const { ruta, metodos } of conEscritura) {
      for (const metodo of metodos) {
        if (reglaDeTope(metodo, comoPedido(ruta), false) === null && !(ruta in LIMITE_PROPIO)) sinTope.push(`${metodo} ${ruta}`)
      }
    }
    expect(sinTope).toEqual([])
  })

  it('las anotaciones de LIMITE_PROPIO siguen haciendo falta: la ruta existe, es pública y el general no la cubre', () => {
    const viejas: string[] = []
    for (const ruta of Object.keys(LIMITE_PROPIO)) {
      const r = PUBLICAS.find((p) => p.ruta === ruta)
      if (!r) {
        viejas.push(`${ruta}: no existe como ruta pública`)
        continue
      }
      // Los crons son GET: no tienen escritura que el general cubra, pero la anotación documenta el secreto.
      if (r.metodos.length > 0 && r.metodos.every((m) => reglaDeTope(m, comoPedido(ruta), false) !== null)) viejas.push(`${ruta}: ya la cubre el tope general`)
    }
    expect(viejas).toEqual([])
  })
})
