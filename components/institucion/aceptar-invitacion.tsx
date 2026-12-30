'use client'

import { useEffect, useRef, useState } from 'react'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { Boton } from '@/components/sistema/boton'
import { YaSosDocente } from '@/components/institucion/ya-sos-docente'
import { CUENTA, INSTITUCION as T } from '@/lib/textos'

/**
 * BC2 · El botón «Sumarme» de la invitación.
 * CW7 · Con `nombre`, dibuja también el encabezado de la invitación (h1 y párrafo de privacidad), que desaparece al sumarse:
 * el h1 pasa a ser el aviso «Listo, ya sos docente de …».
 */
export function AceptarInvitacion({ token, nombre, coordinacion = false, conTotales = false }: { /** L59 (K5): la coordinación ve totales de los cursos con link. */ conTotales?: boolean; token: string; /** El instituto al que invitan: si falta, no se dibuja el encabezado. */ nombre?: string; /** L57 (C681): el link suma como coordinación. */ coordinacion?: boolean }) {
  const k = T.unirse.coordinacion
  const [quedoCoordinando, setQuedoCoordinando] = useState(false)
  const [estado, setEstado] = useState<'quieto' | 'sumando' | 'error' | 'ya_integra' | 'invalida' | 'cuenta_de_alumno' | 'ya_tiene_coordinacion'>('quieto')
  const [institucion, setInstitucion] = useState<string | null>(null)
  const [conCursos, setConCursos] = useState(false)
  const refrescarSesion = useRefrescarSesion()
  const tituloDelAviso = useRef<HTMLHeadingElement>(null)
  // CW7 · Al sumarse desaparece el botón que tenía el foco: el foco pasa al h1 del aviso (no cae a body).
  useEffect(() => {
    if (institucion) tituloDelAviso.current?.focus()
  }, [institucion])

  async function sumarme() {
    setEstado('sumando')
    try {
      const res = await fetch('/api/teacher/institucion/unirse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      if (res.ok) {
        const datos = (await res.json()) as { institucion: string; cursos?: boolean; coordinacion?: boolean }
        // CW2 · La docente nueva tenía el rol en NULL: se refresca la sesión antes de navegar para que el JWT lo relea.
        // Se usa el hook y no `update()` pelado, que no dispara el POST (ver hooks/use-refrescar-sesion.ts).
        try {
          await refrescarSesion()
        } catch {
          // Si el refresco falla, la docente igual quedó sumada, pero el JWT queda viejo (sin rol) hasta su próxima sesión.
        }
        setConCursos(datos.cursos === true)
        setQuedoCoordinando(datos.coordinacion === true)
        setInstitucion(datos.institucion)
        setEstado('quieto')
        return
      }
      // L10-2 · 403 es «tu cuenta está como alumno»: lo responde la ruta o, si la sesión ya lo dice, el proxy antes que ella.
      if (res.status === 409 && ((await res.json().catch(() => null)) as { error?: string } | null)?.error === 'ya_tiene_coordinacion') {
        setEstado('ya_tiene_coordinacion')
        return
      }
      setEstado(res.status === 409 ? 'ya_integra' : res.status === 410 ? 'invalida' : res.status === 403 ? 'cuenta_de_alumno' : 'error')
    } catch {
      setEstado('error')
    }
  }

  // LS118c · La región `aria-live` está siempre montada (y sin estilos) y el «listo» entra adentro cuando se acepta: si naciera junto con su texto, no se anunciaría.
  // Los avisos de error (`role="alert"`) quedan afuera de ella para no anunciarse dos veces.
  // `empty:sr-only` la saca del flujo mientras no tiene texto: en un `space-y` un hijo vacío sumaría su margen y correría lo de abajo.
  return (
    <>
      {!institucion && nombre !== undefined && (
        <header className="space-y-2">
          <h1 className="titulo-l text-texto">{coordinacion ? k.titulo(nombre) : T.unirse.titulo(nombre)}</h1>
          <p className="cuerpo-s text-texto-suave">{coordinacion ? k.detalle : conTotales ? `${T.unirse.detalle} ${T.unirse.detalleTotales}` : T.unirse.detalle}</p>
        </header>
      )}
      <div aria-live="polite" className="empty:sr-only" data-aviso-union>
        {institucion && <YaSosDocente institucion={institucion} conCursos={conCursos} coordinacion={quedoCoordinando} tituloRef={tituloDelAviso} />}
      </div>
      {!institucion && (
        <div className="space-y-3">
          <Boton variante="principal" onClick={sumarme} disabled={estado === 'sumando'}>
            {estado === 'sumando' ? T.unirse.sumando : T.unirse.boton}
          </Boton>
          {estado === 'error' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.error}</p>}
          {estado === 'ya_tiene_coordinacion' && <p role="alert" className="cuerpo-s text-texto">{k.yaTiene}</p>}
          {estado === 'ya_integra' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.yaIntegra}</p>}
          {estado === 'invalida' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.invalida.detalle}</p>}
          {estado === 'cuenta_de_alumno' && <p role="alert" className="cuerpo-s text-texto">{T.unirse.comoAlumno(CUENTA.cambiar.aDocente.item)}</p>}
        </div>
      )}
    </>
  )
}
