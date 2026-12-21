import { describe, expect, it } from 'vitest'
import {
  CONSULTA_DEL_PILOTO, CONSULTA_DEL_PILOTO_SIN_078, CONSULTA_DEL_PILOTO_SIN_ENCUESTA, CONSULTA_HAY_OPINIONES, SIN_DATO_ENCUESTA, SIN_DATO_TP, SUPRIMIDO, esSoloLectura, informeDelPiloto, porcentaje, promedio, suprimir,
  type FilaDelPiloto,
} from './lectura-del-piloto'

function fila(parcial: Partial<FilaDelPiloto> = {}): FilaDelPiloto {
  return {
    programa_id: 7, materias: 20, invitados: 12, cuentas: 8, con_resultado: 15, con_diagnostico: 10, con_practica: 12,
    con_dos_practicas: 6, con_tp: 5, examen_pasado: 0, seg_n: 0, seg_suma: 0, post_n: 0, post_suma: 0, ...parcial,
  }
}

/** Desde el último SELECT hasta el final: el que devuelve las columnas. */
function selectFinal(consulta: string): string {
  const sinComentarios = consulta.replace(/--[^\n]*/g, ' ')
  return sinComentarios.slice(sinComentarios.toLowerCase().lastIndexOf('select'))
}

describe('CU1 · las consultas', () => {
  for (const [nombre, consulta] of [['con 078', CONSULTA_DEL_PILOTO], ['sin 078', CONSULTA_DEL_PILOTO_SIN_078]] as const) {
    it(`${nombre}: pasa esSoloLectura y una mutación no`, () => {
      expect(esSoloLectura(consulta)).toBe(true)
      expect(esSoloLectura(`${consulta}; DELETE FROM users`)).toBe(false)
    })
    it(`${nombre}: el SELECT final no nombra datos de personas`, () => {
      const final = selectFinal(consulta)
      for (const prohibido of ['name', 'email', 'comentario', 'user_id', 'nombre', 'carrera']) {
        expect(final.toLowerCase()).not.toContain(prohibido)
      }
    })
    it(`${nombre}: ninguna parte de la consulta lee comentarios, nombres ni mails`, () => {
      const todo = consulta.toLowerCase()
      for (const prohibido of ['comentario', 'email', 'pc.nombre', 'carrera', 'subject_name']) expect(todo).not.toContain(prohibido)
    })
  }

  it('sin la encuesta, la consulta no toca opiniones_materia y la válvula la busca con to_regclass', () => {
    expect(CONSULTA_DEL_PILOTO).toContain('opiniones_materia')
    expect(CONSULTA_DEL_PILOTO_SIN_ENCUESTA).not.toContain('opiniones_materia')
    expect(CONSULTA_DEL_PILOTO_SIN_ENCUESTA).toContain('trabajos_entregados')
    expect(CONSULTA_HAY_OPINIONES).toContain("to_regclass('public.opiniones_materia')")
    expect(esSoloLectura(CONSULTA_DEL_PILOTO_SIN_ENCUESTA)).toBe(true)
    expect(esSoloLectura(CONSULTA_HAY_OPINIONES)).toBe(true)
  })

  it('solo la consulta con 078 toca trabajos_entregados', () => {
    expect(CONSULTA_DEL_PILOTO).toContain('trabajos_entregados')
    expect(CONSULTA_DEL_PILOTO_SIN_078).not.toContain('trabajos_entregados')
    expect(CONSULTA_DEL_PILOTO_SIN_078).not.toContain('con_tp')
  })

  it('el examen pasado se mide con la fecha de Argentina', () => {
    expect(CONSULTA_DEL_PILOTO).toContain('America/Argentina/Buenos_Aires')
  })
})

describe('CU1 · supresión y promedio', () => {
  it('3 sale "<5" y 5 sale 5; 0 sale 0', () => {
    expect(suprimir(3)).toBe(SUPRIMIDO)
    expect(suprimir(1)).toBe(SUPRIMIDO)
    expect(suprimir(4)).toBe(SUPRIMIDO)
    expect(suprimir(5)).toBe(5)
    expect(suprimir(0)).toBe(0)
  })
  it('el promedio con 2 respuestas es null y con 3 es la media', () => {
    expect(promedio(9, 2)).toBeNull()
    expect(promedio(13, 3)).toBe(4.33)
    expect(promedio(0, 0)).toBeNull()
  })
  it('el porcentaje con base de 4 no se calcula, ni con una parte chica', () => {
    expect(porcentaje(2, 4)).toBeNull()
    expect(porcentaje(3, 100)).toBeNull()
    expect(porcentaje(0, 10)).toBe(0)
    expect(porcentaje(5, 10)).toBe(50)
  })
})

describe('CU1 · el informe', () => {
  it('los pasos van en orden y suprimen lo chico', () => {
    const [p] = informeDelPiloto([fila({ con_dos_practicas: 3 })], { dias: 14 }).programas
    expect(p.pasos.map((x) => x.paso)).toEqual(['entraron', 'practicaron', 'dos_o_mas_practicas', 'tp'])
    expect(p.pasos[0].cantidad).toBe(20)
    expect(p.pasos[1]).toEqual({ paso: 'practicaron', cantidad: 12, porcentajeDelAnterior: 60 })
    expect(p.pasos[2]).toEqual({ paso: 'dos_o_mas_practicas', cantidad: SUPRIMIDO, porcentajeDelAnterior: null })
  })

  it('sin la 078, el TP es "sin dato (falta la 078)" y no 0', () => {
    const { programas, tpDisponible } = informeDelPiloto([fila({ con_tp: undefined })], { dias: 14, tpDisponible: false })
    expect(tpDisponible).toBe(false)
    expect(programas[0].pasos[3]).toEqual({ paso: 'tp', cantidad: SIN_DATO_TP, porcentajeDelAnterior: null })
  })

  it('con la 078 y ningún TP, es 0', () => {
    const { programas } = informeDelPiloto([fila({ con_tp: 0 })], { dias: 14 })
    expect(programas[0].pasos[3].cantidad).toBe(0)
  })

  it('la encuesta promedia solo con 3 o más respuestas', () => {
    const { programas } = informeDelPiloto([fila({ seg_n: 2, seg_suma: 9, post_n: 3, post_suma: 12 })], { dias: 14 })
    expect(programas[0].encuesta.segundaPractica).toEqual({ respuestas: SUPRIMIDO, promedio: null })
    expect(programas[0].encuesta.postExamen).toEqual({ respuestas: SUPRIMIDO, promedio: 4 })
  })

  it('un programa sin materias en la ventana no aparece', () => {
    const informe = informeDelPiloto([fila({ programa_id: 1, materias: 0 }), fila({ programa_id: 2 })], { dias: 7 })
    expect(informe.programas.map((p) => p.programaId)).toEqual([2])
  })

  it('acepta números que llegan como texto', () => {
    const { programas } = informeDelPiloto([fila({ materias: '12', con_practica: '6' })], { dias: 1 })
    expect(programas[0].pasos[1].cantidad).toBe(6)
  })

  it('el informe no trae ninguna clave de nombres ni de personas', () => {
    const texto = JSON.stringify(informeDelPiloto([fila()], { dias: 14 })).toLowerCase()
    for (const prohibido of ['nombre', 'email', 'comentario', 'user']) expect(texto).not.toContain(prohibido)
  })
})

describe('CU1 · supresión complementaria', () => {
  it('si invitados o cuentas queda entre 1 y 4, las dos salen "<5"', () => {
    const [a] = informeDelPiloto([fila({ materias: 20, invitados: 17, cuentas: 3 })], { dias: 14 }).programas
    expect([a.invitados, a.cuentas]).toEqual([SUPRIMIDO, SUPRIMIDO])
    const [b] = informeDelPiloto([fila({ materias: 20, invitados: 2, cuentas: 18 })], { dias: 14 }).programas
    expect([b.invitados, b.cuentas]).toEqual([SUPRIMIDO, SUPRIMIDO])
    const [c] = informeDelPiloto([fila({ materias: 20, invitados: 12, cuentas: 8 })], { dias: 14 }).programas
    expect([c.invitados, c.cuentas]).toEqual([12, 8])
  })

  it('un paso a 1 a 4 de entraron sale "<5" y sin porcentaje; no se deduce restando', () => {
    const [p] = informeDelPiloto(
      [fila({ materias: 20, con_resultado: 18, con_diagnostico: 17, con_practica: 16, con_dos_practicas: 4, con_tp: 19 })],
      { dias: 14 },
    ).programas
    expect(p.conResultado).toBe(SUPRIMIDO)
    expect(p.conDiagnostico).toBe(SUPRIMIDO)
    expect(p.pasos[1]).toEqual({ paso: 'practicaron', cantidad: SUPRIMIDO, porcentajeDelAnterior: null })
    expect(p.pasos[2]).toEqual({ paso: 'dos_o_mas_practicas', cantidad: SUPRIMIDO, porcentajeDelAnterior: null })
    expect(p.pasos[3]).toEqual({ paso: 'tp', cantidad: SUPRIMIDO, porcentajeDelAnterior: null })
  })

  it('un paso igual a entraron o 5 o más por debajo se muestra con su porcentaje', () => {
    const [p] = informeDelPiloto([fila({ materias: 20, con_practica: 20, con_dos_practicas: 15, con_tp: 0 })], { dias: 14 }).programas
    expect(p.pasos[1]).toEqual({ paso: 'practicaron', cantidad: 20, porcentajeDelAnterior: 100 })
    expect(p.pasos[2]).toEqual({ paso: 'dos_o_mas_practicas', cantidad: 15, porcentajeDelAnterior: 75 })
    expect(p.pasos[3].cantidad).toBe(0)
  })

  it('un paso real cuyo anterior quedó suprimido no da porcentaje (no se deduce el anterior)', () => {
    const [p] = informeDelPiloto([fila({ materias: 20, con_practica: 18, con_dos_practicas: 9 })], { dias: 14 }).programas
    expect(p.pasos[1].cantidad).toBe(SUPRIMIDO)
    expect(p.pasos[2]).toEqual({ paso: 'dos_o_mas_practicas', cantidad: 9, porcentajeDelAnterior: null })
  })

  it('ninguna combinación de columnas mostradas deja deducir un conteo de 1 a 4', () => {
    for (let entraron = 1; entraron <= 12; entraron++) {
      for (let inv = 0; inv <= entraron; inv++) {
        for (let paso = 0; paso <= entraron; paso++) {
          const [p] = informeDelPiloto(
            [fila({ materias: entraron, invitados: inv, cuentas: entraron - inv, con_resultado: paso })],
            { dias: 14 },
          ).programas
          const mostrados = (v: unknown) => (typeof v === 'number' ? v : null)
          const sumaPartes = [mostrados(p.invitados), mostrados(p.cuentas)]
          const total = mostrados(p.entraron)
          // Total y una parte mostrados con el valor real: la otra no puede quedar entre 1 y 4.
          if (total !== null && sumaPartes[0] !== null && sumaPartes[1] === null) expect(total - sumaPartes[0]).not.toSatisfy((r: number) => r > 0 && r < 5)
          if (total !== null && sumaPartes[1] !== null && sumaPartes[0] === null) expect(total - sumaPartes[1]).not.toSatisfy((r: number) => r > 0 && r < 5)
          const cr = mostrados(p.conResultado)
          if (total !== null && cr !== null) expect(total - cr).not.toSatisfy((r: number) => r > 0 && r < 5)
        }
      }
    }
  })
})

describe('CU1 · válvula de la encuesta', () => {
  it('sin la tabla de la encuesta, sale "sin dato (falta la 072)" y no 0', () => {
    const { programas, encuestaDisponible } = informeDelPiloto([fila()], { dias: 14, encuestaDisponible: false })
    expect(encuestaDisponible).toBe(false)
    expect(programas[0].encuesta.segundaPractica).toEqual({ respuestas: SIN_DATO_ENCUESTA, promedio: null })
    expect(programas[0].encuesta.postExamen).toEqual({ respuestas: SIN_DATO_ENCUESTA, promedio: null })
  })
})
