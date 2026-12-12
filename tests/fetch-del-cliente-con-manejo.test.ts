import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'
import { hallazgosDeFetch } from './lib/fetch-sin-manejo'

/**
 * LS392 · Cada `fetch(` de un client component ('use client') mira la respuesta (`.ok` o `.status`) y atrapa el error de red con un
 * `catch` que HACE algo (un `catch {}` vacío o un `.catch(() => {})` se traga el error: la persona no se entera de que no pasó nada).
 * El analizador es `tests/lib/fetch-sin-manejo.ts`. Los pedidos por `pedirJson` (lib/pedir-json.ts) ya cumplen las dos cosas.
 */
const RAIZ = join(__dirname, '..')

/** Lo que se traga el error o delega el chequeo A PROPÓSITO. Clave: «archivo | comienzo del fetch». Esta lista solo se achica. */
const EXCEPCIONES: Record<string, string> = {
  'components/docente/corregir-tipos-dialog.tsx | fetch(`/api/teacher/quizzes/${quizId}/corregir-tipos`':
    'El pedido se guarda como promesa (para no repetir la llamada de IA en StrictMode) y quien la espera mira `res.status`/`res.ok` y atrapa el error (try/catch con setError).',
  'app/(app)/practicar/practicar-cliente.tsx | fetch(\'/api/generate-quiz\'':
    '`generateQuiz` lanza si `!res.ok`; el que la llama (el `try` de más abajo) lo muestra.',
  'components/subject-content.tsx | fetch(\'/api/teacher/programs\'':
    '`resolveTeacherProgramId` lanza si `!createResponse.ok`; `guardar-en-mi-banco.tsx` la llama con `.catch(() => null)` y no guarda en el banco.',
  'hooks/use-pendientes-de-guardado.ts | fetch(...args)':
    'Pasamanos del `fetch` de la cola de guardado: el reintento a propósito (lib/guardado-pendiente.ts) mira la respuesta y atrapa el error.',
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

const todos = ['app', 'components', 'hooks', 'lib'].flatMap((d) =>
  archivos(join(RAIZ, d)).flatMap((f) => {
    const ruta = f.slice(RAIZ.length + 1).replace(/\\/g, '/')
    return hallazgosDeFetch(ruta, leerFuente(f)).map((h) => ({ ...h, clave: `${ruta} | ${h.texto}` }))
  }),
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
