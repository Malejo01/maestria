import { describe, expect, it } from 'vitest'
import { pedidosEnCurso, reservarPedido } from './pedidos-en-curso'

describe('pedidos-en-curso', () => {
  it('cuenta los reservados por invitado y por instituto, y los libera una sola vez', () => {
    expect(pedidosEnCurso(7, 'guest_a')).toEqual({ delInstituto: 0, delInvitado: 0 })
    const a = reservarPedido(7, 'guest_a')
    const b = reservarPedido(7, 'guest_b')
    expect(pedidosEnCurso(7, 'guest_a')).toEqual({ delInstituto: 2, delInvitado: 1 })
    a()
    a()
    expect(pedidosEnCurso(7, 'guest_a')).toEqual({ delInstituto: 1, delInvitado: 0 })
    b()
    expect(pedidosEnCurso(7, 'guest_b')).toEqual({ delInstituto: 0, delInvitado: 0 })
  })
})
