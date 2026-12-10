import { describe, expect, it } from 'vitest'
import {
  TOPE_POR_PEDIDO,
  armarVista,
  esArchivoDeExcel,
  leerLista,
  normalizarNombreImportado,
  planearImportacion, lugarEnElCurso, ocupadosPorNombre, quienFrena,
} from './importar-alumnos'

describe('normalizarNombreImportado', () => {
  it('saca NUL y caracteres de control, y deja comillas y llaves en medio', () => {
    expect(normalizarNombreImportado('Ana\u0000 Gómez\u0007')).toBe('Ana Gómez')
    expect(normalizarNombreImportado('O"Brien {x}, y')).toBe('y O"Brien {x}')
  })
  it('junta espacios y saca comillas y bordes', () => {
    expect(normalizarNombreImportado('  "Ana   Gómez" ')).toBe('Ana Gómez')
  })
  it('«Apellido, Nombre» pasa a «Nombre Apellido»', () => {
    expect(normalizarNombreImportado('Gómez, Ana')).toBe('Ana Gómez')
  })
})

describe('leerLista', () => {
  it('un nombre por línea, con filas vacías contadas', () => {
    const r = leerLista('Ana Gómez\n\nBeto Ruiz\r\n   \nCami')
    expect(r.nombres).toEqual(['Ana Gómez', 'Beto Ruiz', 'Cami'])
    expect(r.vacias).toBe(2)
  })
  it('«Apellido, Nombre» sin encabezado', () => {
    expect(leerLista('Gómez, Ana\nRuiz, Beto').nombres).toEqual(['Ana Gómez', 'Beto Ruiz'])
  })
  it('planilla pegada con tabuladores: toma la primera columna', () => {
    expect(leerLista('Ana Gómez\t4A\t12/12\nBeto Ruiz\t4B\t').nombres).toEqual(['Ana Gómez', 'Beto Ruiz'])
  })
  it('punto y coma, con encabezado «nombre»', () => {
    const r = leerLista('Curso;Nombre;Email\n4A;Ana Gómez;a@x.com\n4A;Beto Ruiz;b@x.com')
    expect(r.encabezado).toBe(true)
    expect(r.nombres).toEqual(['Ana Gómez', 'Beto Ruiz'])
  })
  it('CSV con apellido y nombre en columnas separadas', () => {
    const r = leerLista('Apellido,Nombre\nGómez,Ana\nRuiz,Beto')
    expect(r.nombres).toEqual(['Ana Gómez', 'Beto Ruiz'])
  })
  it('CSV con encabezado «nombre» y comillas con comas adentro', () => {
    const r = leerLista('nombre,curso\n"Gómez, Ana",4A\nBeto Ruiz,4B')
    expect(r.nombres).toEqual(['Ana Gómez', 'Beto Ruiz'])
  })
  it('sin encabezado, con coma y más columnas: primera columna', () => {
    expect(leerLista('Ana Gómez,4A,a@x.com').nombres).toEqual(['Ana Gómez'])
  })
  it('saca el BOM', () => {
    expect(leerLista('\uFEFFnombre\nAna').nombres).toEqual(['Ana'])
  })
})

describe('esArchivoDeExcel', () => {
  it('por extensión', () => {
    expect(esArchivoDeExcel('lista.xlsx')).toBe(true)
    expect(esArchivoDeExcel('LISTA.XLS')).toBe(true)
    expect(esArchivoDeExcel('lista.csv')).toBe(false)
    expect(esArchivoDeExcel('lista.txt')).toBe(false)
  })
})

describe('armarVista', () => {
  it('marca repetidos en la lista y los que ya están, sin tildes ni mayúsculas', () => {
    const v = armarVista(['Ana Gómez', 'ana gomez', 'Beto Ruiz', 'Cami Paz'], ['BETO RUIZ'], null)
    expect(v.filas.map((f) => f.estado)).toEqual(['nuevo', 'repetido', 'ya_esta', 'nuevo'])
    expect(v.entran.map((f) => f.nombre)).toEqual(['Ana Gómez', 'Cami Paz'])
  })
  it('«Gómez Ana» y «Ana Gómez» son la misma persona', () => {
    expect(armarVista(['Ana Gómez', 'Gomez Ana'], [], null).filas[1].estado).toBe('repetido')
  })
  it('nombres demasiado largos se saltean', () => {
    expect(armarVista(['x'.repeat(81)], [], null).filas[0].estado).toBe('largo')
  })
  it('el cupo recorta y lo dice', () => {
    const v = armarVista(['A a', 'B b', 'C c'], [], 2)
    expect(v.entran).toHaveLength(2)
    expect(v.sinCupo.map((f) => f.nombre)).toEqual(['C c'])
    expect(v.filas[2].estado).toBe('sin_cupo')
  })
  it('cupo cero: no entra ninguno', () => {
    expect(armarVista(['A a'], [], 0).entran).toHaveLength(0)
  })
  it('el tope por pedido recorta también', () => {
    const nombres = Array.from({ length: TOPE_POR_PEDIDO + 3 }, (_, i) => `Alumno ${String.fromCharCode(97 + (i % 26))}${i}`)
    const v = armarVista(nombres, [], null)
    expect(v.entran).toHaveLength(TOPE_POR_PEDIDO)
    expect(v.filas.filter((f) => f.estado === 'sobre_el_tope')).toHaveLength(3)
  })
})

describe('planearImportacion (lo mismo, para el servidor)', () => {
  it('devuelve quiénes se crean y quiénes no, con el motivo', () => {
    const p = planearImportacion(['Ana', 'ana', 'Beto', 'Cami'], ['cami'], 1)
    expect(p.crear).toEqual(['Ana'])
    expect(p.saltados).toEqual([
      { nombre: 'ana', motivo: 'repetido' },
      { nombre: 'Beto', motivo: 'sin_cupo' },
      { nombre: 'Cami', motivo: 'ya_esta' },
    ])
  })
})

describe('AP5 · filas de puros separadores', () => {
  it('una fila «;;» cuenta como vacía', () => {
    const r = leerLista('Ana;1\n;;\nBeto;2')
    expect(r.nombres).toEqual(['Ana', 'Beto'])
    expect(r.vacias).toBe(1)
  })
})

describe('lugarEnElCurso (LS1: el tope por curso al importar)', () => {
  it('sin tope por curso (otros planes), no limita', () => {
    expect(lugarEnElCurso(null, 34)).toBeNull()
  })
  it('queda lo que falta para llegar al tope del curso', () => {
    expect(lugarEnElCurso(35, 34)).toBe(1)
    expect(lugarEnElCurso(35, 0)).toBe(35)
  })
  it('un curso lleno o pasado no tiene lugar (nunca negativo)', () => {
    expect(lugarEnElCurso(35, 40)).toBe(0)
  })
  it('por nombre, el mismo alumno como miembro y como invitación cuenta una vez', () => {
    expect(ocupadosPorNombre(['Ana Gómez', 'ana gomez', 'Beto'])).toBe(2)
  })
})

describe('quienFrena (LS1)', () => {
  it('el curso, si deja menos lugar que el plan', () => {
    expect(quienFrena(100, 1)).toBe('curso')
    expect(quienFrena(null, 0)).toBe('curso')
  })
  it('el plan, si deja igual o menos lugar', () => {
    expect(quienFrena(0, 35)).toBe('plan')
    expect(quienFrena(5, 5)).toBe('plan')
    expect(quienFrena(5, null)).toBe('plan')
  })
  it('ninguno si no hay topes', () => {
    expect(quienFrena(null, null)).toBeNull()
  })
})
