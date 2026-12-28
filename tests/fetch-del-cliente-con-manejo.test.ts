import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { leerFuente } from './lib/fuente'
import { esArchivoCliente, hallazgosDeFetch, importsDe } from './lib/fetch-sin-manejo'

/**
 * LS392 · Cada `fetch(` de un client component ('use client') mira la respuesta (`.ok` o `.status`) y atrapa el error de red con un
 * `catch` que HACE algo (un `catch {}` vacío o un `.catch(() => {})` se traga el error: la persona no se entera de que no pasó nada).
 * El analizador es `tests/lib/fetch-sin-manejo.ts`. Los pedidos por `pedirJson` (lib/pedir-json.ts) ya cumplen las dos cosas.
 */
const RAIZ = join(__dirname, '..')

/** Lo que se traga el error o delega el chequeo A PROPÓSITO. Clave: «archivo | comienzo del fetch». Esta lista solo se achica. */
const EXCEPCIONES: Record<string, string> = {
  'components/share-quiz-dialog.tsx | fetch(\'/api/teacher/onboarding/grupo\'':
    'L28-a (C447) · `crearElGrupo` mira `res.ok` y tira el error; solo la llama `mandar`, dentro de su try/catch, que muestra el error y destraba el botón.',
  'components/docente/corregir-tipos-dialog.tsx | fetch(`/api/teacher/quizzes/${quizId}/corregir-tipos`':
    'El pedido se guarda como promesa (para no repetir la llamada de IA en StrictMode) y quien la espera mira `res.status`/`res.ok` y atrapa el error (try/catch con setError).',
  'app/(app)/practicar/practicar-cliente.tsx | fetch(\'/api/generate-quiz\'':
    '`generateQuiz` lanza si `!res.ok`; el que la llama (el `try` de más abajo) lo muestra.',
  'components/subject-content.tsx | fetch(\'/api/teacher/programs\'':
    '`resolveTeacherProgramId` lanza si `!createResponse.ok`; `guardar-en-mi-banco.tsx` la llama con `.catch(() => null)` y no guarda en el banco.',
  // LS399 · helpers sin 'use client' que corren en el navegador:
  'lib/pedir-json.ts | fetch(url)':
    '`leerCompartida` es el corazón de `pedirJson`: guarda el pedido compartido y le engancha `.then(ok, olvidar)`; el error le llega a cada llamador de `pedirJson`, que lo convierte en un error tipado.',
  'lib/consentimiento-cookies.ts | fetch(\'/api/user/consentimiento-meta\'':
    'Documentado «nunca tira»: la elección ya quedó en la cookie y sin sesión el servidor da 401 a propósito. Lo que el servidor conteste no cambia nada de lo que ve la persona.',
  'lib/latido-en-vivo.ts | fetch(\'/api/student/en-vivo\'':
    'Latido «se manda y se olvida» (AO1): no cambia nada de lo que ve el alumno; sin red, sin la migración 060 o con límite de frecuencia, no pasa nada.',
  'lib/guardar-preguntas.ts | fetch(`/api/teacher/quizzes/${quizId}`':
    '`patch` devuelve `{ res, data }`: `guardarPreguntas` mira `res.status`/`res.ok`, y todo va dentro de su `try/catch`, que devuelve `{ ok: false, error }` para que el diálogo lo muestre.',
  'app/(app)/practicar/practicar-cliente.tsx | fetch(\'/api/autodidacta\')':
    'Complemento de la pantalla: si no se pudo saber, simplemente no se ofrece «Me preparo solo».',
  'components/caparazon/menu-usuario.tsx | fetch(\'/api/admin/reportes?resumen=1\')':
    'El número de reportes nuevos de la insignia del menú: sin él, la insignia no aparece.',
  'components/caparazon/sesion-al-dia.tsx | fetch(\'/api/user/profile\')':
    'El perfil es un complemento: sin él las pantallas usan la sesión (lo dice el comentario del catch).',
  'components/docente/use-panel-docente.ts | fetch(\'/api/teacher/tour\', { method: \'POST\' })':
    'Fire-and-forget documentado: si falla, el tour vuelve en la próxima visita.',
}

const archivos = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules' || e.name === 'api' || e.name === '.next' ? [] : e.isDirectory() ? archivos(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : [],
  )

const rel = (f: string) => f.slice(RAIZ.length + 1).replace(/\\/g, '/')

/** El archivo al que apunta un import (`@/…` o relativo), o null si es un paquete o no existe. */
function resolverImport(desde: string, especificador: string): string | null {
  const base = especificador.startsWith('@/') ? join(RAIZ, especificador.slice(2)) : especificador.startsWith('.') ? resolve(dirname(desde), especificador) : null
  if (!base) return null
  for (const c of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx'), base]) {
    if (existsSync(c) && statSync(c).isFile() && /\.tsx?$/.test(c)) return c
  }
  return null
}

const delProyecto = ['app', 'components', 'hooks', 'lib'].flatMap((d) => archivos(join(RAIZ, d)))
const clientes = delProyecto.filter((f) => esArchivoCliente(f, leerFuente(f)))

/**
 * LS399 · Los módulos SIN 'use client' que un client component importa (directa o transitivamente): un helper de lib/ o hooks/ que
 * hace `fetch` corre en el navegador aunque no lo declare. Se sigue el grafo de imports (sin `import type`) desde cada client component,
 * y no se entra en otro client component (ése ya se mira por su cuenta).
 */
function alcanzadosDesdeElCliente(): string[] {
  const vistos = new Set<string>()
  const pendientes = [...clientes]
  const alcanzados: string[] = []
  while (pendientes.length > 0) {
    const f = pendientes.pop()!
    for (const esp of importsDe(f, leerFuente(f))) {
      const destino = resolverImport(f, esp)
      if (!destino || vistos.has(destino) || /[\\/]app[\\/]api[\\/]/.test(destino) || /\.test\./.test(destino)) continue
      vistos.add(destino)
      if (esArchivoCliente(destino, leerFuente(destino))) continue
      alcanzados.push(destino)
      pendientes.push(destino)
    }
  }
  return alcanzados
}
const alcanzados = alcanzadosDesdeElCliente()

const todos = [
  ...clientes.map((f) => ({ f, ruta: rel(f), ignorar: false })),
  ...alcanzados.map((f) => ({ f, ruta: rel(f), ignorar: true })),
].flatMap(({ f, ruta, ignorar }) =>
  hallazgosDeFetch(ruta, leerFuente(f), { ignorarLaDirectiva: ignorar }).map((h) => ({ ...h, clave: `${ruta} | ${h.texto}` })),
)
const motivoDe = (clave: string) => Object.entries(EXCEPCIONES).find(([k]) => clave.startsWith(k))?.[1]

describe('LS392 · los fetch de los client components miran la respuesta y atrapan el error', () => {
  it('no hay ninguno suelto fuera de la lista de excepciones', () => {
    const sueltos = todos.filter((h) => !motivoDe(h.clave)).map((h) => `${h.ruta}:${h.linea} ${h.funcion} ${h.sinOk ? '[sin .ok/.status]' : ''}${h.sinCatch ? '[sin catch]' : ''}${h.catchMudo ? '[catch vacío]' : ''}`)
    expect(sueltos).toEqual([])
  })

  it('cada excepción sigue haciendo falta (si el código se arregló, se saca de la lista)', () => {
    const sobrantes = Object.keys(EXCEPCIONES).filter((k) => !todos.some((h) => h.clave.startsWith(k)))
    expect(sobrantes).toEqual([])
  })
})

describe('LS399 · el grafo de imports', () => {
  it('alcanza helpers sin la directiva (la prueba no pasa en vacío)', () => {
    expect(alcanzados.length).toBeGreaterThan(50)
    expect(alcanzados.map(rel)).toContain('lib/pedir-json.ts')
  })
  it('no entra en las rutas de la API ni en los tests', () => {
    expect(alcanzados.filter((f) => /[\\/]app[\\/]api[\\/]|\.test\./.test(f))).toEqual([])
  })
})

describe('LS399 · un helper que devuelve el Response crudo', () => {
  const comoHelper = (cuerpo: string) => hallazgosDeFetch('x.ts', cuerpo, { ignorarLaDirectiva: true })
  it('`return fetch(...)`, `return await fetch(...)` y `=> fetch(...)` se cuentan como manejados en quien llama', () => {
    expect(comoHelper('export async function a() { return fetch("/a") }')).toEqual([])
    expect(comoHelper('export async function b() { return await fetch("/a") }')).toEqual([])
    expect(comoHelper('export const c = (u: string) => fetch(u)')).toEqual([])
  })
  it('un helper que se queda con la respuesta y no mira nada se marca', () => {
    expect(comoHelper('export async function d() { const r = await fetch("/a"); return r.json() }')[0]).toMatchObject({ sinOk: true, sinCatch: true })
  })
  it('un callback de `.then(() => fetch(...))` NO es devolver el Response: manda la cadena', () => {
    expect(comoHelper('export function e() { return Promise.resolve().then(() => fetch("/a")).then((r) => r.ok) }')[0]).toMatchObject({ sinCatch: true })
  })
  it('sin la directiva, y sin pedir que se ignore, un archivo no se mira', () => {
    expect(hallazgosDeFetch('x.ts', 'export async function d() { const r = await fetch("/a"); return r.json() }')).toEqual([])
  })
})

describe('LS392 · el analizador', () => {
  const sin = (cuerpo: string) => hallazgosDeFetch('x.tsx', `'use client'\n${cuerpo}`)
  it('un fetch sin nada se marca por las dos cosas', () => {
    const [h] = sin('async function f() { const r = await fetch("/a"); return r.json() }')
    expect(h).toMatchObject({ sinOk: true, sinCatch: true })
  })
  it('con .ok y try/catch con algo adentro, pasa', () => {
    expect(sin('async function f() { try { const r = await fetch("/a"); if (!r.ok) return } catch (e) { mostrar(e) } }')).toEqual([])
  })
  it('un catch vacío se marca como mudo', () => {
    expect(sin('async function f() { try { const r = await fetch("/a"); if (!r.ok) return } catch { } }')[0]).toMatchObject({ catchMudo: true })
    expect(sin('function f() { fetch("/a").then((r) => r.ok).catch(() => {}) }')[0]).toMatchObject({ catchMudo: true })
  })
  it('.then(...).catch(algo) pasa', () => {
    expect(sin('function f() { fetch("/a").then((r) => r.ok).catch((e) => mostrar(e)) }')).toEqual([])
  })
  it('un archivo sin «use client» no se mira', () => {
    expect(hallazgosDeFetch('x.ts', 'async function f() { await fetch("/a") }')).toEqual([])
  })
})
