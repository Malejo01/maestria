import { describe, expect, it } from 'vitest'
import {
  cantidadDeDestinatarios,
  destinatarioDeFila,
  esDeVarios,
  esDelGrupo,
  listaDeFila,
  visibleParaAlumno,
  type DestinatarioDeAsignacion,
} from './destinatario'

const grupo: DestinatarioDeAsignacion = { soloUserId: null, soloInvitacionId: null }
const individual: DestinatarioDeAsignacion = { soloUserId: 'ana', soloInvitacionId: null }
const deInvitacion: DestinatarioDeAsignacion = { soloUserId: null, soloInvitacionId: 7 }
const varios: DestinatarioDeAsignacion = {
  soloUserId: null,
  soloInvitacionId: null,
  lista: { userIds: ['ana', 'beto'], invitacionIds: [9] },
}
const miembros = ['ana', 'beto', 'carla', 'dani', 'eva']

describe('AD3a · tarea para varios: quién la ve', () => {
  it('del grupo: la ven todos; no es de varios', () => {
    expect(esDelGrupo(grupo)).toBe(true)
    expect(esDeVarios(grupo)).toBe(false)
    expect(visibleParaAlumno(grupo, 'cualquiera')).toBe(true)
  })

  it('individual: solo su destinatario; no es de varios ni del grupo', () => {
    expect(esDelGrupo(individual)).toBe(false)
    expect(esDeVarios(individual)).toBe(false)
    expect(visibleParaAlumno(individual, 'ana')).toBe(true)
    expect(visibleParaAlumno(individual, 'beto')).toBe(false)
  })

  it('de varios: la ven los de la lista y no los demás', () => {
    expect(esDeVarios(varios)).toBe(true)
    expect(esDelGrupo(varios)).toBe(false)
    expect(visibleParaAlumno(varios, 'ana')).toBe(true)
    expect(visibleParaAlumno(varios, 'beto')).toBe(true)
    expect(visibleParaAlumno(varios, 'carla')).toBe(false)
  })

  it('un invitado que está en la lista (invitación sin reclamar) todavía no la ve nadie', () => {
    expect(visibleParaAlumno(varios, 'invitado-de-la-9')).toBe(false)
  })

  it('un invitado que ya reclamó su lugar (pasó a userIds) sí la ve', () => {
    const reclamada = { ...varios, lista: { userIds: ['ana', 'guest_9'], invitacionIds: [] } }
    expect(visibleParaAlumno(reclamada, 'guest_9')).toBe(true)
  })

  it('CASO CLAVE: con la marca para_varios y la lista vacía, NADIE la ve (no pasa a ser del grupo)', () => {
    const marcadaVacia: DestinatarioDeAsignacion = { soloUserId: null, soloInvitacionId: null, paraVarios: true }
    expect(esDelGrupo(marcadaVacia)).toBe(false)
    expect(esDeVarios(marcadaVacia)).toBe(true)
    for (const quien of ['ana', 'beto', 'carla', 'docente']) expect(visibleParaAlumno(marcadaVacia, quien)).toBe(false)
    const conListaVacia = { ...marcadaVacia, lista: { userIds: [], invitacionIds: [] } }
    expect(visibleParaAlumno(conListaVacia, 'ana')).toBe(false)
  })

  it('la marca con lista: la ven los de la lista', () => {
    expect(visibleParaAlumno({ ...varios, paraVarios: true }, 'ana')).toBe(true)
    expect(visibleParaAlumno({ ...varios, paraVarios: true }, 'carla')).toBe(false)
  })

  it('paraVarios false o ausente, y sin lista: es del grupo', () => {
    expect(esDelGrupo({ ...grupo, paraVarios: false })).toBe(true)
    expect(esDelGrupo(grupo)).toBe(true)
  })

  it('una individual con la marca (no debería pasar): sigue siendo de ese alumno', () => {
    const rara = { ...individual, paraVarios: true }
    expect(esDeVarios(rara)).toBe(false)
    expect(visibleParaAlumno(rara, 'ana')).toBe(true)
    expect(visibleParaAlumno(rara, 'beto')).toBe(false)
  })

  it('lista vacía o ausente, sin marca: es del grupo (así era antes de la 052)', () => {
    const vacia = { ...grupo, lista: { userIds: [], invitacionIds: [] } }
    expect(esDelGrupo(vacia)).toBe(true)
    expect(esDeVarios(vacia)).toBe(false)
    expect(visibleParaAlumno(vacia, 'carla')).toBe(true)
  })

  it('de una invitación sin reclamar (individual): no la ve nadie', () => {
    expect(visibleParaAlumno(deInvitacion, 'ana')).toBe(false)
  })
})

describe('AD3a · cantidadDeDestinatarios', () => {
  it('del grupo: los miembros activos', () => {
    expect(cantidadDeDestinatarios(grupo, miembros)).toBe(5)
    expect(cantidadDeDestinatarios(grupo, [])).toBe(0)
  })
  it('individual: uno, sea de cuenta o de invitación', () => {
    expect(cantidadDeDestinatarios(individual, miembros)).toBe(1)
    expect(cantidadDeDestinatarios(deInvitacion, miembros)).toBe(1)
  })
  it('de varios: los de la lista que siguen en el grupo, más las invitaciones sin usar', () => {
    expect(cantidadDeDestinatarios(varios, miembros)).toBe(3)
  })
  it('de varios: quien se fue del grupo ya no cuenta', () => {
    expect(cantidadDeDestinatarios(varios, ['beto', 'carla'])).toBe(2)
    expect(cantidadDeDestinatarios(varios, [])).toBe(1)
  })
  it('marcada para varios con la lista vacía: cero destinatarios, no los miembros del grupo', () => {
    expect(cantidadDeDestinatarios({ soloUserId: null, soloInvitacionId: null, paraVarios: true }, miembros)).toBe(0)
  })
  it('de varios, sin invitaciones y con todos fuera: cero', () => {
    const solo = { soloUserId: null, soloInvitacionId: null, lista: { userIds: ['x'], invitacionIds: [] } }
    expect(cantidadDeDestinatarios(solo, ['y'])).toBe(0)
  })
})

describe('AD3a · listaDeFila y destinatarioDeFila', () => {
  it('lee un arreglo de {user_id, invitation_id}, de cuenta e invitación', () => {
    const lista = listaDeFila({ destinatarios: [{ user_id: 'ana', invitation_id: null }, { user_id: null, invitation_id: '9' }] })
    expect(lista).toEqual({ userIds: ['ana'], invitacionIds: [9] })
  })
  it('lee el mismo arreglo como JSON en texto', () => {
    const texto = JSON.stringify([{ user_id: 'ana' }, { invitation_id: 4 }])
    expect(listaDeFila({ destinatarios: texto })).toEqual({ userIds: ['ana'], invitacionIds: [4] })
  })
  it('sin el campo (sin la 052), vacío, ilegible o basura: sin lista', () => {
    expect(listaDeFila({})).toBeUndefined()
    expect(listaDeFila({ destinatarios: [] })).toBeUndefined()
    expect(listaDeFila({ destinatarios: 'no es json' })).toBeUndefined()
    expect(listaDeFila({ destinatarios: 5 })).toBeUndefined()
    expect(listaDeFila({ destinatarios: [null, 3, {}, { user_id: '' }, { invitation_id: 'x' }] })).toBeUndefined()
  })
  it('destinatarioDeFila suma la lista sin romper las columnas de la 028', () => {
    const d = destinatarioDeFila({ solo_user_id: null, solo_invitacion_id: null, destinatarios: [{ user_id: 'ana' }] })
    expect(d).toEqual({ soloUserId: null, soloInvitacionId: null, lista: { userIds: ['ana'], invitacionIds: [] } })
    expect(esDeVarios(d)).toBe(true)
  })
  it('destinatarioDeFila lee la marca para_varios como booleano o como texto de Postgres', () => {
    for (const marca of [true, 't', 'true']) expect(destinatarioDeFila({ para_varios: marca }).paraVarios).toBe(true)
    for (const marca of [false, 'f', 'false', null, undefined, 0]) expect('paraVarios' in destinatarioDeFila({ para_varios: marca })).toBe(false)
  })
  it('destinatarioDeFila: la marca con lista vacía no es visible para nadie', () => {
    const d = destinatarioDeFila({ para_varios: true, destinatarios: [] })
    expect(visibleParaAlumno(d, 'ana')).toBe(false)
  })
  it('destinatarioDeFila sin destinatarios no agrega la clave lista', () => {
    expect(destinatarioDeFila({ solo_user_id: 'ana', solo_invitacion_id: null })).toEqual({ soloUserId: 'ana', soloInvitacionId: null })
    expect('lista' in destinatarioDeFila({})).toBe(false)
  })
})
