/**
 * EQD4.2 · Una prueba nueva no «deja pasar un rato» con un `setTimeout` de reloj real: con la máquina cargada, al despertar
 * puede no haber corrido lo que se esperaba. Para algo que tiene que PASAR, `waitFor` / `findBy`; para algo que NO tiene que
 * pasar, `dejarPasar` (tests/lib/turnos.ts); para tiempos del código, `vi.useFakeTimers()`.
 *
 * La lista son las que ya estaban, revisadas: latencias simuladas de un doble, o esperas antes de afirmar una ausencia (si
 * fallan, pasan de más; no dan un rojo falso). SOLO SE ACHICA. La pareja de `tests/esperas-en-tests.test.ts`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const SALTAR = new Set(['node_modules', '.next', '.git', '.claude', 'design-reference', 'qa-fixtures', 'e2e'])

/** `new Promise(… setTimeout(…, N))` con N mayor que cero (también `setTimeout(() => r(x), N)`). */
const ESPERA_FIJA = /new Promise(?:<[^>\n]*>)?\([^\n]*?\bsetTimeout\((?:\w+|\(\)\s*=>\s*\w+\([^()\n]*\)),\s*[1-9][\d_]*\)/g

export const contar = (texto: string): number => texto.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n').match(ESPERA_FIJA)?.length ?? 0

const YA_ESTABAN: Record<string, number> = {
  'app/api/admin/programas/[clave]/route.test.ts': 1,
  'app/api/explain-error/route.stream.test.ts': 1,
  'components/autodidacta/compartir-con-el-docente-inicial.test.tsx': 3,
  'components/docente/cortas-para-revisar.cp3.test.tsx': 1,
  'components/docente/grupo/temas-de-practica.test.tsx': 1,
  'components/institucion/cursos-docente.test.tsx': 3,
  'components/quiz-atras.test.tsx': 1,
  'components/subject-content.test.tsx': 2,
  'lib/aviso-semanal-server.test.ts': 3,
  'lib/codigos-descuento-reserva.test.ts': 1,
  'lib/pista-ia.test.ts': 1,
  'lib/quiz-generation.verificador.test.ts': 1,
  'tests/sin-caracteres-de-control.test.ts': 1,
}

function pruebas(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (SALTAR.has(nombre)) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) pruebas(ruta, salida)
    else if (/\.test\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

describe('EQD4.2 · esperas de tiempo fijo en las pruebas', () => {
  it('la guardia reconoce la espera fija y deja pasar lo demás', () => {
    expect(contar('await new Promise((r) => setTimeout(r, 20))')).toBe(1)
    expect(contar("new Promise<'tarde'>((r) => setTimeout(() => r('tarde'), 500))")).toBe(1)
    expect(contar('await new Promise((r) => setTimeout(r, 0))')).toBe(0)
    expect(contar('// await new Promise((r) => setTimeout(r, 20))')).toBe(0)
    expect(contar('await dejarPasar(80)')).toBe(0)
  })

  // Recorre el repo entero: con la máquina cargada el tope global no alcanza (como sus parejas).
  it('no hay esperas fijas nuevas', () => {
    const hay: Record<string, number> = {}
    for (const ruta of pruebas(RAIZ)) {
      const rel = relative(RAIZ, ruta).split(sep).join('/')
      if (rel === 'tests/esperas-fijas.test.ts') continue
      const texto = readFileSync(ruta, 'utf8')
      const n = contar(texto)
      // Con el reloj simulado, una latencia de mentira no espera nada: solo cuenta si el archivo ya estaba en la lista.
      if (/vi\.useFakeTimers\(\)/.test(texto) && !(rel in YA_ESTABAN)) continue
      if (n > 0) hay[rel] = n
    }
    const dif = [...new Set([...Object.keys(hay), ...Object.keys(YA_ESTABAN)])].flatMap((ruta) => {
      const [ahora, antes] = [hay[ruta] ?? 0, YA_ESTABAN[ruta] ?? 0]
      if (ahora > antes) return [`${ruta}: hay ${ahora} y eran ${antes}. Usá waitFor, dejarPasar (tests/lib/turnos.ts) o vi.useFakeTimers().`]
      if (ahora < antes) return [`${ruta}: quedan ${ahora} de ${antes}. ¡Bien! Bajá el número en YA_ESTABAN.`]
      return []
    })
    expect(dif).toEqual([])
  }, 120_000)
})
