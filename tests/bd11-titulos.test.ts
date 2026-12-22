import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, nombreDelAlumno, grupoDelDocente } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  nombreDelAlumno: vi.fn(),
  grupoDelDocente: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer, getViewer: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ nombreDelAlumno }))
vi.mock('@/lib/grupo-del-docente-server', () => ({ grupoDelDocente }))
vi.mock('@/components/docente/ficha-alumno', () => ({ FichaAlumno: () => null }))
vi.mock('@/components/docente/grupo/pagina-del-grupo', () => ({ PaginaDelGrupo: () => null }))
vi.mock('@/lib/etiqueta-materia-server', () => ({ etiquetaDeMateriaDe: vi.fn() }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: vi.fn() }))

import { generateMetadata as deFicha } from '@/app/(app)/teacher/alumnos/[userId]/page'
import { generateMetadata as deGrupo } from '@/app/(app)/teacher/grupos/[id]/page'
import { generateMetadata as dePanel } from '@/app/(app)/teacher/page'

beforeEach(() => vi.clearAllMocks())

describe('BD11 · títulos de pestaña', () => {
  it('la ficha: el nombre del alumno, solo con sesión de docente dueño', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'd1' })
    nombreDelAlumno.mockResolvedValue('Sofía Ramírez')
    expect(await deFicha({ params: Promise.resolve({ userId: 'u1' }) })).toEqual({ title: 'Sofía Ramírez' })
  })
  it('la ficha: sin docente, alumno ajeno o error de lectura, título genérico', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect(await deFicha({ params: Promise.resolve({ userId: 'u1' }) })).toEqual({ title: 'Alumno' })
    getTeacherViewer.mockResolvedValue({ id: 'd1' })
    nombreDelAlumno.mockResolvedValue(null)
    expect(await deFicha({ params: Promise.resolve({ userId: 'u1' }) })).toEqual({ title: 'Alumno' })
    nombreDelAlumno.mockRejectedValue(new Error('x'))
    expect(await deFicha({ params: Promise.resolve({ userId: 'u1' }) })).toEqual({ title: 'Alumno' })
  })
  it('el grupo: su nombre si es del docente; genérico si no', async () => {
    grupoDelDocente.mockResolvedValue({ name: '3.º B' })
    const sin = Promise.resolve({})
    expect(await deGrupo({ params: Promise.resolve({ id: '5' }), searchParams: sin })).toEqual({ title: '3.º B · Alumnos' })
    // BD15: con la pestaña elegida.
    expect(await deGrupo({ params: Promise.resolve({ id: '5' }), searchParams: Promise.resolve({ 'pestaña': 'tareas' }) })).toEqual({ title: '3.º B · Tareas' })
    grupoDelDocente.mockResolvedValue(null)
    expect(await deGrupo({ params: Promise.resolve({ id: '6' }), searchParams: sin })).toEqual({ title: 'Grupo' })
  })
  it('el panel: según la sección', async () => {
    expect(await dePanel({ searchParams: Promise.resolve({}) })).toEqual({ title: 'Hoy' })
    expect(await dePanel({ searchParams: Promise.resolve({ seccion: 'alumnos', vista: 'grupos' }) })).toEqual({ title: 'Mis cursos' })
  })
})

function paginas(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) paginas(ruta, salida)
    else if (/^(page|layout)\.tsx$/.test(nombre)) salida.push(ruta.split(sep).join('/'))
  }
  return salida
}

describe('BD11 · las páginas públicas no llevan nombres de personas en el título', () => {
  const publicas = [...paginas('app/(entrada)'), ...paginas('app/(publica)')]
  // Títulos de contenido (guías, novedades, precios), no de personas.
  const permitidas = ['app/(publica)/ayuda/[slug]/page.tsx', 'app/(publica)/novedades/[slug]/page.tsx', 'app/(publica)/precios/page.tsx',
    // LS403 · el título del muestrario sale solo del nivel de la URL (Primario, Secundario, Superior): no hay dato de ninguna persona.
    'app/(entrada)/probar/[nivel]/page.tsx',
    // BU2 · el título de /profes/a1|a2|a3 sale solo del ángulo de la URL (tres textos fijos de PROFES.angulos): no hay dato de ninguna persona.
    'app/(entrada)/profes/[angulo]/page.tsx']

  it('(entrada) usa metadata estática; (publica) solo genera la de contenido propio', () => {
    for (const ruta of publicas) {
      const fuente = readFileSync(ruta, 'utf8')
      if (!/generateMetadata/.test(fuente)) continue
      expect(permitidas, `${ruta} no puede calcular su título`).toContain(ruta)
      const desde = fuente.indexOf('generateMetadata')
      const cuerpo = fuente.slice(desde, desde + 700)
      expect(cuerpo, ruta).not.toMatch(/getViewer|getTeacherViewer|userId|displayName/)
    }
  })

  it('los títulos con datos de la persona son solo la ficha, el grupo, la revisión de la tarea (BD15) y la materia propia de «Me preparo solo» (LS364)', () => {
    const conNombre = paginas('app/(app)').filter((r) => /generateMetadata/.test(readFileSync(r, 'utf8')))
    expect(conNombre.sort()).toEqual(
      ['app/(app)/autodidacta/[id]/layout.tsx', 'app/(app)/teacher/alumnos/[userId]/page.tsx', 'app/(app)/teacher/grupos/[id]/page.tsx',
      // DE4 · el título del seguimiento solo elige entre dos textos fijos (el real o el de ejemplo): no lleva ningún dato de la persona.
      'app/(app)/teacher/institucion/seguimiento/page.tsx', 'app/(app)/teacher/page.tsx', 'app/(app)/teacher/tareas/[id]/revisar/page.tsx'].sort(),
    )
  })
})
