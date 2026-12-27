import { describe, expect, it } from 'vitest'
import {
  agruparEnSecciones,
  buscar,
  etiquetasDe,
  filtroDesdeTexto,
  filtroATexto,
  gruposDe,
  hayFiltros,
  tituloDe,
  hrefDeFicha,
  normalizar,
  type AlumnoBuscable,
} from './buscar-alumno'

const grupoA = { grupoId: 1, grupo: '3.º B', materia: 'Matemática' }
const grupoB = { grupoId: 2, grupo: '5.º A', materia: 'Física' }

function alumno(nombre: string, extra: Partial<AlumnoBuscable> = {}): AlumnoBuscable {
  return { clave: `alumno-${nombre}`, userId: `u-${nombre}`, pendiente: null, nombre, pertenencias: [], ...extra }
}
const enGrupo = (nombre: string, g = grupoA) => alumno(nombre, { pertenencias: [{ ...g, particular: false }] })
const particular = (nombre: string, g = grupoA) => alumno(nombre, { pertenencias: [{ ...g, particular: true }] })

describe('normalizar', () => {
  it('saca tildes, mayúsculas y espacios de más', () => {
    expect(normalizar('  MÓNICA  Pérez ')).toBe('monica perez')
    expect(normalizar('Ñandú')).toBe('nandu')
  })
})

describe('agruparEnSecciones', () => {
  const lista = [enGrupo('Ana'), particular('Beto'), enGrupo('Cami', grupoB), alumno('Dani'), enGrupo('Eli')]

  it('con «todos»: particulares primero y después un título por grupo', () => {
    const secciones = agruparEnSecciones(lista, { tipo: 'todos' })
    expect(secciones.map((s) => s.clave)).toEqual(['particulares', 'grupo-2', 'grupo-1'])
    expect(secciones[0].alumnos.map((a) => a.nombre)).toEqual(['Beto', 'Dani'])
    expect(secciones[2].alumnos.map((a) => a.nombre)).toEqual(['Ana', 'Eli'])
    expect(secciones[2].titulo).toBe('Matemática · 3.º B')
  })

  it('sin datos de grupo, el alumno es particular', () => {
    const secciones = agruparEnSecciones([{ ...alumno('X'), pertenencias: undefined }], { tipo: 'todos' })
    expect(secciones.map((s) => s.clave)).toEqual(['particulares'])
  })

  it('el orden de entrada se respeta dentro de cada sección', () => {
    const secciones = agruparEnSecciones([enGrupo('Zoe'), enGrupo('Ana')], { tipo: 'todos' })
    expect(secciones[0].alumnos.map((a) => a.nombre)).toEqual(['Zoe', 'Ana'])
  })

  it('un alumno en un grupo y también particular aparece una sola vez, con las dos etiquetas', () => {
    const doble = alumno('Fer', {
      pertenencias: [
        { ...grupoA, particular: true },
        { ...grupoB, particular: false },
      ],
    })
    const secciones = agruparEnSecciones([doble, enGrupo('Gus', grupoB)], { tipo: 'todos' })
    const apariciones = secciones.flatMap((s) => s.alumnos).filter((a) => a.nombre === 'Fer')
    expect(apariciones).toHaveLength(1)
    expect(secciones[0].clave).toBe('particulares')
    expect(etiquetasDe(doble)).toEqual(['Particular', 'Física · 5.º A'])
  })

  it('el filtro «particulares» deja sólo a los particulares', () => {
    const secciones = agruparEnSecciones(lista, { tipo: 'particulares' })
    expect(secciones.map((s) => s.clave)).toEqual(['particulares'])
    expect(secciones[0].alumnos.map((a) => a.nombre)).toEqual(['Beto', 'Dani'])
  })

  it('el filtro por grupo deja sólo a ese grupo, incluso a quien también es particular', () => {
    const doble = alumno('Fer', {
      pertenencias: [
        { ...grupoA, particular: true },
        { ...grupoB, particular: false },
      ],
    })
    const secciones = agruparEnSecciones([doble, enGrupo('Gus', grupoB), enGrupo('Ana')], { tipo: 'grupo', id: 2 })
    expect(secciones.map((s) => s.clave)).toEqual(['grupo-2'])
    expect(secciones[0].alumnos.map((a) => a.nombre)).toEqual(['Fer', 'Gus'])
  })

  it('sin alumnos no hay secciones vacías', () => {
    expect(agruparEnSecciones([], { tipo: 'todos' })).toEqual([])
    expect(agruparEnSecciones([enGrupo('Ana')], { tipo: 'particulares' })).toEqual([])
  })
})

describe('gruposDe', () => {
  it('un chip por grupo, sin repetir y por título; sin grupos, ninguno', () => {
    expect(gruposDe([enGrupo('Ana'), enGrupo('Beto'), enGrupo('Cami', grupoB)])).toEqual([
      { id: 2, titulo: 'Física · 5.º A' },
      { id: 1, titulo: 'Matemática · 3.º B' },
    ])
    expect(gruposDe([alumno('A'), alumno('B')])).toEqual([])
  })

  it('un grupo donde todos son particulares no es un chip', () => {
    expect(gruposDe([particular('Ana'), particular('Beto')])).toEqual([])
  })
})

describe('buscar', () => {
  const lista = [alumno('Mónica Pérez'), alumno('Ana Monici'), alumno('José Núñez'), enGrupo('Pablo Mon')]

  it('no distingue mayúsculas ni tildes', () => {
    expect(buscar(lista, 'monica').map((a) => a.nombre)).toEqual(['Mónica Pérez'])
    expect(buscar(lista, 'NUNEZ').map((a) => a.nombre)).toEqual(['José Núñez'])
  })

  it('los que empiezan con lo escrito van antes que los que lo contienen', () => {
    expect(buscar(lista, 'mon').map((a) => a.nombre)).toEqual(['Mónica Pérez', 'Ana Monici', 'Pablo Mon'])
  })

  it('texto vacío o de espacios: sin resultados', () => {
    expect(buscar(lista, '')).toEqual([])
    expect(buscar(lista, '   ')).toEqual([])
  })

  it('con varias palabras, todas tienen que estar', () => {
    expect(buscar(lista, 'perez mon').map((a) => a.nombre)).toEqual(['Mónica Pérez'])
  })

  it('busca en todos, sin importar grupo; con 90 alumnos responde', () => {
    const noventa = Array.from({ length: 90 }, (_, i) => (i % 3 === 0 ? particular(`Alumno ${i}`) : enGrupo(`Alumno ${i}`, i % 2 ? grupoA : grupoB)))
    const t0 = performance.now()
    expect(buscar(noventa, 'alumno 8')).toHaveLength(18)
    // Tarda ~1 ms: el tope está para una búsqueda que se dispare, no para una máquina cargada.
    expect(performance.now() - t0).toBeLessThan(1_000)
    expect(agruparEnSecciones(noventa, { tipo: 'todos' }).reduce((n, s) => n + s.alumnos.length, 0)).toBe(90)
  })
})

describe('etiquetasDe y hrefDeFicha', () => {
  it('sin pertenencias, «Particular»', () => {
    expect(etiquetasDe(alumno('A'))).toEqual(['Particular'])
  })
  it('a la ficha de la persona o a la de la invitación', () => {
    expect(hrefDeFicha(alumno('A', { userId: 'a/b' }))).toBe('/teacher/alumnos/a%2Fb')
    expect(hrefDeFicha(alumno('B', { userId: null, pendiente: { invitacionId: 7 } }))).toBe('/teacher/alumnos/invitacion/7')
    expect(hrefDeFicha(alumno('C', { userId: null }))).toBeNull()
  })
})

describe('el filtro recordado', () => {
  it('va y vuelve como texto; lo raro es «todos»', () => {
    expect(filtroATexto({ tipo: 'grupo', id: 4 })).toBe('grupo:4')
    expect(filtroDesdeTexto('grupo:4', [4])).toEqual({ tipo: 'grupo', id: 4 })
    expect(filtroDesdeTexto('particulares', [])).toEqual({ tipo: 'particulares' })
    expect(filtroDesdeTexto('particulares', [], false)).toEqual({ tipo: 'todos' })
    expect(filtroDesdeTexto('grupo:9', [4])).toEqual({ tipo: 'todos' })
    expect(filtroDesdeTexto(null, [4])).toEqual({ tipo: 'todos' })
    expect(filtroDesdeTexto('basura', [4])).toEqual({ tipo: 'todos' })
  })
})

describe('AN0b · nombres y filtros que sirven', () => {
  it('materia y grupo con el mismo nombre se muestran una vez (sin tildes ni mayúsculas)', () => {
    expect(tituloDe({ materia: 'Física', grupo: 'FISICA' })).toBe('Física')
    expect(tituloDe({ materia: 'Física', grupo: '5.º A' })).toBe('Física · 5.º A')
    const f = enGrupo('Ana', { grupoId: 9, grupo: 'Física', materia: 'Física' })
    expect(gruposDe([f])).toEqual([{ id: 9, titulo: 'Física' }])
    expect(etiquetasDe(f)).toEqual(['Física'])
    expect(agruparEnSecciones([f], { tipo: 'todos' })[0].titulo).toBe('Física')
  })

  it('con un solo grupo y ningún particular no hay filtros; con particulares o con dos grupos, sí', () => {
    expect(hayFiltros([enGrupo('A'), enGrupo('B')])).toBe(false)
    expect(hayFiltros([enGrupo('A'), particular('B', grupoB)])).toBe(true)
    expect(hayFiltros([enGrupo('A'), enGrupo('B', grupoB)])).toBe(true)
    expect(hayFiltros([alumno('A'), alumno('B')])).toBe(false)
  })
})

describe('LS4 · textoDeLaUrl', () => {
  it('lee ?buscar= sin espacios de más y tolera que no esté', async () => {
    const { textoDeLaUrl } = await import('./buscar-alumno')
    expect(textoDeLaUrl('?seccion=alumnos&buscar=%20Ana%20%20P%C3%A9rez ')).toBe('Ana Pérez')
    expect(textoDeLaUrl('?seccion=alumnos')).toBe('')
    expect(textoDeLaUrl('')).toBe('')
  })
})
