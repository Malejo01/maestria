import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { InvitacionConCuentaDeAlumno } from './invitacion-con-cuenta-de-alumno'
import { CUENTA, INSTITUCION as T, NO_ENCONTRADA } from '@/lib/textos'

describe('InvitacionConCuentaDeAlumno (CX2)', () => {
  const html = renderToStaticMarkup(<InvitacionConCuentaDeAlumno nombre="Instituto Ejemplo" />)
  it('el h1 es el título de la invitación y el detalle nombra el cambio que ya existe en el menú', () => {
    expect(html).toMatch(/<h1[^>]*>Te invitaron a Instituto Ejemplo<\/h1>/)
    expect(html).toContain(T.unirse.comoAlumno(CUENTA.cambiar.aDocente.item))
  })
  it('sin botones de cambiar ni de aceptar; un enlace secundario al inicio', () => {
    expect(html).not.toContain('<button')
    expect(html).not.toContain(T.unirse.boton)
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al inicio<\/a>/)
    expect(html).toContain(NO_ENCONTRADA.irAlInicio)
  })
})
