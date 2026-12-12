/**
 * LS368 · Estados de carga: (1) las rutas pesadas tienen su `loading.tsx`, con una etiqueta que dice qué carga; (2) ningún girador
 * (`<Cargando />`) queda solo en la pantalla sin nombre: o va con texto al lado, o es `CargandoConNombre`, o está dentro de un botón (el
 * nombre lo da el botón; esa lista solo puede achicarse).
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')

/** Rutas pesadas: ellas o una carpeta de arriba (hasta `app/(app)` o `app/admin`) tienen su `loading.tsx` con etiqueta propia. */
const RUTAS_PESADAS: Record<string, string> = {
  'app/(app)/teacher': 'panelDelDocente',
  'app/(app)/teacher/grupos/[id]': 'grupo',
  'app/(app)/teacher/alumnos/[userId]': 'ficha',
  'app/(app)/history': 'historial',
  'app/(app)/autodidacta': 'materiaPropia',
  'app/admin': 'admin',
  // LS391
  'app/(app)/teacher/banco': 'banco',
  'app/(app)/teacher/tareas/[id]': 'tarea',
  'app/(app)/teacher/correcciones': 'correcciones',
  'app/(app)/teacher/institucion': 'institucion',
  'app/(app)/teacher/calendario': 'calendario',
}

describe('LS368 · loading.tsx de las rutas pesadas', () => {
  for (const [ruta, clave] of Object.entries(RUTAS_PESADAS)) {
    it(`${ruta}/loading.tsx usa el esqueleto del sistema con CARGANDO.${clave}`, () => {
      const archivo = join(RAIZ, ruta, 'loading.tsx')
      expect(existsSync(archivo), `${ruta} sin loading.tsx`).toBe(true)
      const fuente = readFileSync(archivo, 'utf8')
      expect(fuente).toMatch(/EsqueletoDePantalla|ZonaDeCarga/)
      expect(fuente).toContain(`CARGANDO.${clave}`)
    })
  }
  it('la de `(app)` y todas las demás dicen qué cargan (una etiqueta, nunca vacía)', () => {
    for (const ruta of [...Object.keys(RUTAS_PESADAS), 'app/(app)']) {
      expect(readFileSync(join(RAIZ, ruta, 'loading.tsx'), 'utf8'), ruta).toMatch(/etiqueta=\{CARGANDO\.\w+\}/)
    }
  })
})

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(join(RAIZ, dir))) {
    const ruta = join(dir, n)
    if (statSync(join(RAIZ, ruta)).isDirectory()) {
      if (n === 'ui' || n === 'node_modules') continue
      fuentes(ruta, salida)
    } else if (/\.tsx$/.test(n) && !/\.test\.tsx$/.test(n)) salida.push(ruta.split(sep).join('/'))
  }
  return salida
}

/** Girador solo: sin texto ni región de estado a tres líneas de distancia. */
function giradoresSinNombre(ruta: string): number[] {
  const lineas = readFileSync(join(RAIZ, ruta), 'utf8').split('\n')
  const halladas: number[] = []
  lineas.forEach((linea, i) => {
    if (!/<Cargando\b(?!ConNombre)/.test(linea)) return
    const contexto = lineas.slice(Math.max(0, i - 3), i + 4).join('\n')
    const conNombre = /role="status"|aria-label|sr-only|aria-live|<Anuncio|CargandoConNombre/.test(contexto) || />\s*[A-Za-zÁ-ú{][^<]*[A-Za-zá-ú}]\s*</.test(contexto) || /\{[^}]*(CARGANDO|T\.|texto)/.test(contexto)
    if (!conNombre) halladas.push(i + 1)
  })
  return halladas
}

/** Giradores dentro de un botón o de un ícono de acción (el botón tiene su nombre); solo puede achicarse. */
const EN_BOTONES: Record<string, number> = {
  'app/(entrada)/sign-in/[[...sign-in]]/ingreso-cliente.tsx': 1,
  'components/feedback-button.tsx': 1,
  'components/quiz-engine.tsx': 1,
  'components/results-screen.tsx': 1,
  'components/teacher-quiz-review.tsx': 3,
  'components/teacher-subject-wizard.tsx': 1,
  'components/cuenta/dialogo-cambiar-de-vista.tsx': 1,
  'components/docente/acciones-de-cuestionario.tsx': 1,
  'components/docente/armar-diagnostico.tsx': 1,
  'components/docente/quitar-alumnos.tsx': 2,
  'components/docente/seccion-diagnostico.tsx': 1,
  'components/entrada/link-de-grupo.tsx': 1,
}

describe('LS368 · ningún girador queda solo sin nombre', () => {
  const todas = [...fuentes('app'), ...fuentes('components')].filter((r) => !r.startsWith('components/sistema/'))
  const sinNombre = Object.fromEntries(todas.map((r) => [r, giradoresSinNombre(r).length]).filter(([, n]) => (n as number) > 0))

  it('los giradores sin texto de pantalla son los de los botones de la lista, y no más', () => {
    for (const [ruta, n] of Object.entries(sinNombre)) {
      expect(EN_BOTONES[ruta] ?? 0, `${ruta}: ${n} girador(es) sin nombre; usá <CargandoConNombre etiqueta={CARGANDO.…} />`).toBeGreaterThanOrEqual(n as number)
    }
  })

  it('la lista de botones no tiene sobrantes', () => {
    for (const [ruta, tope] of Object.entries(EN_BOTONES)) {
      expect(existsSync(join(RAIZ, ruta)), `${ruta} ya no existe`).toBe(true)
      expect((sinNombre as Record<string, number>)[ruta] ?? 0, `${ruta}: bajá el tope`).toBeGreaterThanOrEqual(tope)
    }
  })

  it('el girador con nombre se usa en las pantallas que antes tenían uno solo', () => {
    for (const ruta of ['app/(app)/history/historial-cliente.tsx', 'app/(app)/teacher/diagnostico/vista.tsx', 'components/curriculum-selector.tsx', 'components/pagos/resumen-de-pago.tsx']) {
      expect(readFileSync(join(RAIZ, ruta), 'utf8'), ruta).toContain('<CargandoConNombre')
    }
  })
})
void relative
