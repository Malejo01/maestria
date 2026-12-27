import { describe, expect, it } from 'vitest'
import { HORAS_MINIMAS_DE_PRUEBA, IDS_PROTEGIDOS, PREFIJOS_DE_ID, PREFIJOS_DE_NOMBRE, esProgramaDePrueba, exigirStaging, limpiar, opcionesDe, pasosDeLimpieza } from './limpiar-staging'

function baseSimulada(n = 2) {
  const llamadas: { texto: string; parametros: unknown[] }[] = []
  const ejecutar = async (texto: string, parametros: unknown[]) => {
    llamadas.push({ texto, parametros })
    return texto.startsWith('SELECT') ? [{ n }] : []
  }
  return { llamadas, ejecutar }
}

describe('limpiar-staging (AQ6)', () => {
  it('se niega sin --env=staging (y con otro entorno)', () => {
    expect(() => exigirStaging(['--borrar'])).toThrow(/--env=staging/)
    expect(() => exigirStaging([])).toThrow()
    expect(() => exigirStaging(['--env=production'])).toThrow()
    expect(() => exigirStaging(['--env=staging'])).not.toThrow()
  })

  it('por defecto es seco: sólo cuenta, no arma ningún DELETE', async () => {
    expect(opcionesDe(['--env=staging']).borrar).toBe(false)
    const { llamadas, ejecutar } = baseSimulada()
    const r = await limpiar(ejecutar, false)
    expect(llamadas.some((l) => l.texto.startsWith('DELETE'))).toBe(false)
    expect(r.every((x) => x.cantidad === 2)).toBe(true)
  })

  it('con --borrar arma DELETE sólo con los prefijos conocidos y protege al seed base', async () => {
    expect(opcionesDe(['--env=staging', '--borrar']).borrar).toBe(true)
    const { llamadas, ejecutar } = baseSimulada()
    await limpiar(ejecutar, true)
    const borrados = llamadas.filter((l) => l.texto.startsWith('DELETE'))
    expect(borrados).toHaveLength(pasosDeLimpieza().length)
    for (const b of borrados) {
      expect(b.texto).toMatch(/WHERE .*LIKE ANY\(\$1\)/)
      // Nunca un DELETE sin condición ni con un patrón suelto.
      for (const lista of b.parametros as string[][]) for (const p of lista) expect(p).not.toBe('%')
    }
    const usuarios = borrados.find((b) => b.texto.includes('FROM users'))!
    expect(usuarios.texto).toContain('NOT (id LIKE ANY($3))')
    expect(usuarios.parametros[0]).toEqual(PREFIJOS_DE_ID.map((p) => `${p}%`))
    expect(usuarios.parametros[2]).toEqual([...IDS_PROTEGIDOS])
    expect(usuarios.parametros[1]).toEqual(PREFIJOS_DE_NOMBRE.map((p) => `${p}%`))
  })

  it('ningún prefijo de prueba pisa un id del seed base', () => {
    for (const p of PREFIJOS_DE_ID) for (const protegido of ['stg-user-0008', 'stg-demo-sofia', 'stg-v2-ejemplo']) expect(protegido.startsWith(p)).toBe(false)
  })

  it('LS173 · entran los prefijos de BR, LS156, LS171 y «E2E AZ», y el admin ficticio jamás', () => {
    for (const id of ['stg-br5-agus-abc', 'stg-br2-ana-x', 'stg-ls156-a', 'stg-ls171-b', 'stg-az-docente-x']) {
      expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), id).toBe(true)
    }
    expect(PREFIJOS_DE_NOMBRE).toContain('E2E AZ')
    // El admin de prueba no entra por ningún prefijo y además está protegido (la condición lo excluye con NOT LIKE ANY).
    expect(PREFIJOS_DE_ID.some((p) => 'stg-admin-qa'.startsWith(p))).toBe(false)
    expect(IDS_PROTEGIDOS).toContain('stg-admin-qa')
    const usuarios = pasosDeLimpieza().find((x) => x.tabla === 'users')!
    expect(usuarios.condicion).toContain('NOT (id LIKE ANY($3))')
    expect(usuarios.parametros[2]).toContain('stg-admin-qa')
  })

  it('LS224 · entran los ids de BP, AR2, BF2 y cualquier stg-lsNNN-', () => {
    for (const id of ['stg-bp-valen-ab12', 'stg-ar2-menu-xyz', 'stg-bf2-carla-1', 'stg-ls40-a', 'stg-ls56-b', 'stg-ls65-c', 'stg-ls170-d', 'stg-ls187-e']) {
      expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), id).toBe(true)
    }
  })

  it('LS222 · entran los ids de los e2e y recorridos que faltaban (AS2, AS4, AU1, AW4, BB4, BI6, BM3, BN1, BO5)', () => {
    const ids = ['stg-as2-mk1', 'stg-as4-mk1', 'stg-au1-doc-mk1', 'stg-aw4-mk1', 'stg-bb4-mk1', 'stg-bi6-agus-mk1', 'stg-bm3-curso-mk1', 'stg-bn1-sofi-mk1', 'stg-bo5-filtro-mk1']
    for (const id of ids) expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), id).toBe(true)
  })

  it('LS224 · el seed, el admin ficticio y bc-seed no entran ni por prefijo ni por el SQL', () => {
    const protegidos = ['stg-user-0008', 'stg-demo-sofia', 'stg-v1-docente', 'stg-v2-ejemplo', 'stg-admin-qa', 'bc-seed-doc-1', 'bc-seed-al-4a-12']
    for (const id of protegidos) expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), `${id} no puede coincidir con un prefijo`).toBe(false)
    // Lo que el SQL excluye con NOT LIKE ANY: el seed y el admin (bc-seed no coincide con ningún prefijo, así que ni llega).
    const patrones = [...IDS_PROTEGIDOS].map((p) => new RegExp('^' + p.replace(/%/g, '.*') + '$'))
    for (const id of ['stg-user-0008', 'stg-demo-sofia', 'stg-v1-docente', 'stg-admin-qa']) expect(patrones.some((r) => r.test(id)), id).toBe(true)
    // Ningún id de prueba nuevo está protegido por error (si no, no se limpiaría nunca).
    for (const id of ['stg-bp-valen-ab12', 'stg-ar2-menu-xyz', 'stg-bf2-carla-1', 'stg-ls187-e']) expect(patrones.some((r) => r.test(id)), id).toBe(false)
  })

  describe('LS224b · programas compartidos de prueba', () => {
    const ahora = new Date('2026-12-11T20:00:00Z')
    const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000)

    it('cae el sembrado por un recorrido (creado_por con prefijo de prueba) de más de 1 h', () => {
      for (const creadoPor of ['stg-br7-abc123', 'stg-br3-xyz', 'stg-br15-q', 'stg-br2-z', 'stg-ls211-mjk3x9', 'stg-ls216-abc']) {
        expect(esProgramaDePrueba({ creadoPor, creadoEl: hace(2) }, ahora), creadoPor).toBe(true)
      }
    })
    it('no cae el de un recorrido en curso (menos de 1 h)', () => {
      expect(esProgramaDePrueba({ creadoPor: 'stg-br7-abc123', creadoEl: hace(0.5) }, ahora)).toBe(false)
    })
    it('cae el armado por el admin ficticio, pero solo con más de 24 h', () => {
      expect(esProgramaDePrueba({ creadoPor: 'stg-admin-qa', creadoEl: hace(30) }, ahora)).toBe(true)
      expect(esProgramaDePrueba({ creadoPor: 'stg-admin-qa', creadoEl: hace(5) }, ahora)).toBe(false)
    })
    it('no cae el de un creador sin prefijo de prueba (un programa real o de otra persona), ni el del seed', () => {
      for (const creadoPor of ['mauro-real', 'user_123', 'stg-user-0008', 'stg-demo-sofia', 'stg-v1-docente', 'bc-seed-doc-1']) {
        expect(esProgramaDePrueba({ creadoPor, creadoEl: hace(100) }, ahora), creadoPor).toBe(false)
      }
    })
    it('no cae si una materia de un usuario protegido lo usa de origen', () => {
      expect(esProgramaDePrueba({ creadoPor: 'stg-br7-abc123', creadoEl: hace(5), usadoPorProtegido: true }, ahora)).toBe(false)
      expect(esProgramaDePrueba({ creadoPor: 'stg-admin-qa', creadoEl: hace(50), usadoPorProtegido: true }, ahora)).toBe(false)
    })
    it('bordes exactos: 1 h y 24 h no alcanzan; un instante más, sí', () => {
      const unMs = 1
      expect(esProgramaDePrueba({ creadoPor: 'stg-br7-a', creadoEl: hace(1) }, ahora)).toBe(false)
      expect(esProgramaDePrueba({ creadoPor: 'stg-br7-a', creadoEl: new Date(hace(1).getTime() - unMs) }, ahora)).toBe(true)
      expect(esProgramaDePrueba({ creadoPor: 'stg-admin-qa', creadoEl: hace(24) }, ahora)).toBe(false)
      expect(esProgramaDePrueba({ creadoPor: 'stg-admin-qa', creadoEl: new Date(hace(24).getTime() - unMs) }, ahora)).toBe(true)
    })
    it('un creador de sesión real (id numérico de Google, uuid, user_…) y una fecha ilegible no caen', () => {
      for (const creadoPor of ['109876543210987654321', '3f2b8c1e-9d4a-4e7b-8a61-0c5d2f9e7b34', 'user_2abcDEF123']) {
        expect(esProgramaDePrueba({ creadoPor, creadoEl: hace(500) }, ahora), creadoPor).toBe(false)
      }
      expect(esProgramaDePrueba({ creadoPor: 'stg-br7-a', creadoEl: 'no es una fecha' }, ahora)).toBe(false)
    })
    it('el paso de SQL dice lo mismo: prefijos de prueba o admin, edades, y excluye lo que usa un protegido', () => {
      const paso = pasosDeLimpieza().find((x) => x.tabla === 'programas_compartidos')!
      expect(paso.condicion).toContain('creado_por LIKE ANY($1)')
      expect(paso.condicion).toContain('NOT (creado_por LIKE ANY($2))')
      expect(paso.condicion).toContain("interval '1 hours'")
      expect(paso.condicion).toContain("interval '24 hours'")
      expect(paso.condicion).toContain('tp.programa_compartido_id = programas_compartidos.id AND tp.user_id LIKE ANY($2)')
      expect(paso.parametros[0]).toEqual(PREFIJOS_DE_ID.map((p) => `${p}%`))
      expect(paso.parametros[1]).toEqual([...IDS_PROTEGIDOS])
      expect(paso.parametros[2]).toEqual(['stg-admin-qa'])
    })
    it('va antes que los usuarios (que no arrastran programas) y nunca borra sin condición', () => {
      const pasos = pasosDeLimpieza().map((x) => x.tabla)
      expect(pasos.indexOf('programas_compartidos')).toBeGreaterThan(-1)
      expect(pasos.indexOf('programas_compartidos')).toBeLessThan(pasos.indexOf('users'))
    })
  })

  it('LS224c · en modo seco no se emite ningún DELETE, ni en el paso de programas', async () => {
    const { llamadas, ejecutar } = baseSimulada(3)
    const r = await limpiar(ejecutar, false)
    expect(llamadas.filter((l) => l.texto.startsWith('DELETE'))).toHaveLength(0)
    expect(llamadas.some((l) => l.texto.includes('FROM programas_compartidos'))).toBe(true)
    expect(r.every((x) => x.error === undefined)).toBe(true)
  })

  it('LS224c · un id numérico de Google, un uuid y user_… son intocables (ningún prefijo los alcanza)', () => {
    for (const id of ['109876543210987654321', '3f2b8c1e-9d4a-4e7b-8a61-0c5d2f9e7b34', 'user_2abcDEF123', 'guest_2683150ea84e8d2eda6c']) {
      expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), id).toBe(false)
    }
  })

  it('LS173 · los ids viejos con sufijo por corrida entran', () => {
    for (const id of ['stg-j1-martina', 'stg-ar1-martin-mxh1hl3s', 'o13-docente-mwrhwcrc', 'stg-docente-onboarding-1611', 'stg-e2e-bk5-agus']) {
      expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), id).toBe(true)
    }
  })

  it('LS173 · jamás entran las personas fijas de los e2e, el seed ni el admin ficticio', () => {
    const intocables = ['stg-demo-sofia', 'stg-demo-irina', 'stg-user-0008', 'stg-v2-ejemplo', 'bc-seed-al-4a-12', 'bc-seed-doc-1', 'ejemplo_1a2b3c', 'stg-admin-qa']
    for (const id of intocables) expect(PREFIJOS_DE_ID.some((p) => id.startsWith(p)), `${id} no puede coincidir con un prefijo`).toBe(false)
    for (const nombre of ['Sofía', 'Irina', 'Admin de prueba']) expect(PREFIJOS_DE_NOMBRE.some((p) => nombre.startsWith(p))).toBe(false)
    // Los protegidos que no coinciden por prefijo igual figuran: el seed y el admin se excluyen en el SQL.
    for (const p of ['stg-demo-%', 'stg-user-%', 'stg-admin-qa']) expect(IDS_PROTEGIDOS).toContain(p)
  })

  it('sin nada para borrar no ejecuta DELETE, y un paso que falla no frena a los demás', async () => {
    const vacia = baseSimulada(0)
    await limpiar(vacia.ejecutar, true)
    expect(vacia.llamadas.some((l) => l.texto.startsWith('DELETE'))).toBe(false)
    let primera = true
    const r = await limpiar(async (texto) => {
      if (primera) { primera = false; throw new Error('no existe la tabla') }
      return texto.startsWith('SELECT') ? [{ n: 1 }] : []
    }, false)
    expect(r[0].error).toContain('no existe')
    expect(r.slice(1).every((x) => x.cantidad === 1)).toBe(true)
  })

  it('grupos, materias e invitaciones del seed protegido no se borran aunque lleven el prefijo', () => {
    for (const p of pasosDeLimpieza().filter((x) => x.tabla !== 'users')) {
      expect(p.condicion).toContain('LIKE ANY($2)')
      expect(p.parametros[1]).toEqual([...IDS_PROTEGIDOS])
    }
    const cols = Object.fromEntries(pasosDeLimpieza().map((p) => [p.tabla, p.condicion]))
    expect(cols.classrooms).toContain('teacher_id')
    expect(cols.teacher_programs).toContain('user_id')
  })

  it('con --borrar corta al primer error: no sigue a users', async () => {
    const vistos: string[] = []
    const r = await limpiar(async (texto) => {
      vistos.push(texto)
      if (texto.startsWith('DELETE FROM classrooms')) throw new Error('FK')
      return texto.startsWith('SELECT') ? [{ n: 1 }] : []
    }, true)
    expect(r.some((x) => x.error)).toBe(true)
    expect(vistos.some((t) => t.includes('FROM users'))).toBe(false)
  })

  it('en seco muestra hasta 5 ejemplos por paso', async () => {
    const r = await limpiar(async (texto) => (texto.includes('count(*)') ? [{ n: 9 }] : [{ m: 'a' }, { m: 'b' }]), false)
    expect(texto5(r)).toBe(true)
  })

  it('COM4b · el prefijo de la tanda COM toma stg-com<dígito> y nada más', () => {
    const matchea = (id: string) => PREFIJOS_DE_ID.some((p) => id.startsWith(p))
    for (const id of ['stg-com4b-x', 'stg-com1-1', 'stg-com3-alumna']) expect(matchea(id), id).toBe(true)
    for (const id of ['eqb-1', 'stg-user-0008', 'stg-demo-sofia', 'stg-comunidad-x']) expect(matchea(id), id).toBe(false)
  })

  it('equipo B · nada que empiece con eqb- o eqc- entra por id, por nombre ni por el creador de un programa', () => {
    expect(IDS_PROTEGIDOS).toContain('eqb-%')
    expect(IDS_PROTEGIDOS).toContain('eqc-%')
    for (const ejemplo of ['eqb-alumno-1a2b', 'eqb-monica-1', 'eqb-docente-x', 'eqc-a-alumna', 'eqc-e-nueva-1']) {
      expect(PREFIJOS_DE_ID.some((p) => ejemplo.startsWith(p))).toBe(false)
      expect(PREFIJOS_DE_NOMBRE.some((p) => ejemplo.startsWith(p))).toBe(false)
      expect(esProgramaDePrueba({ creadoPor: ejemplo, creadoEl: '2020-01-01T00:00:00Z' }, new Date())).toBe(false)
    }
    const usuarios = pasosDeLimpieza().find((p) => p.tabla === 'users')!
    expect(usuarios.parametros[2]).toContain('eqb-%')
    expect(usuarios.parametros[2]).toContain('eqc-%')
  })

  it('L9-0 · equipo B, segunda vuelta: nada que empiece con eqc- entra por id, por nombre ni por el creador de un programa', () => {
    expect(IDS_PROTEGIDOS).toContain('eqc-%')
    for (const ejemplo of ['eqc-alumna-1a2b', 'eqc-invitado-1', 'eqc-docente-x']) {
      expect(PREFIJOS_DE_ID.some((p) => ejemplo.startsWith(p))).toBe(false)
      expect(PREFIJOS_DE_NOMBRE.some((p) => ejemplo.startsWith(p))).toBe(false)
      expect(esProgramaDePrueba({ creadoPor: ejemplo, creadoEl: '2020-01-01T00:00:00Z' }, new Date())).toBe(false)
    }
    const usuarios = pasosDeLimpieza().find((p) => p.tabla === 'users')!
    expect(usuarios.parametros[2]).toContain('eqc-%')
  })

  it('antigüedad · usuarios, grupos, materias e invitaciones solo caen con más de 1 h (una corrida en curso no se toca)', () => {
    expect(HORAS_MINIMAS_DE_PRUEBA).toBe(1)
    const conEdad = pasosDeLimpieza().filter((p) => p.tabla !== 'programas_compartidos')
    expect(conEdad.map((p) => p.tabla).sort()).toEqual(['classroom_invitations', 'classrooms', 'teacher_programs', 'users'])
    for (const p of conEdad) expect(p.condicion).toContain("created_at < now() - interval '1 hours'")
  })
})

const texto5 = (r: { muestra?: string[] }[]) => r.every((x) => x.muestra && x.muestra.length <= 5 && x.muestra.length > 0)
