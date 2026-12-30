import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { Boton } from '@/components/sistema/boton'
import { Logo } from '@/components/sistema/logo'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'
import { INSTITUTOS_LANDING as T } from '@/lib/textos'

/**
 * L61-3 (M2) · El cuerpo de /institutos, para directivos, con el molde de /profes y /alumnos. Sin píxel. `whatsapp` es null sin
 * el número de contacto (entonces el botón escribe al mail de contacto: el alta de docente no lleva a nada del instituto, ux68); `pilotoHasta`, cuando no hay fecha o ya pasó.
 */
export function PaginaInstitutos({ whatsapp, pilotoHasta }: { whatsapp: string | null; pilotoHasta: string | null }) {
  return (
    <div className="flex w-full max-w-xl flex-col gap-6" data-institutos>
      <header className="flex flex-col items-center gap-3 text-center">
        <Logo />
        <h1 className="titulo-l text-balance text-texto">{T.titulo}</h1>
        <p className="cuerpo-l font-semibold text-texto">{T.bajada}</p>
      </header>

      <ul role="list" className="flex flex-col gap-3" aria-label={T.queIncluye}>
        {T.puntos.map((punto) => (
          <li key={punto} className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <p className="cuerpo-s text-texto">{punto}</p>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2">
        {whatsapp ? (
          <Boton asChild ancho className="gap-1.5">
            <EnlaceExterno href={whatsapp} destino="WhatsApp">
              {T.escribinos}
            </EnlaceExterno>
          </Boton>
        ) : (
          // ux68: el mismo canal que la coordinación usa para activar su portal. La dirección a la vista, para quien no tiene correo configurado.
          <>
            <Boton asChild ancho>
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}?subject=${encodeURIComponent(T.asuntoDelEmail)}`}>{T.escribinosPorEmail}</a>
            </Boton>
            <p className="nota select-all break-all text-center text-texto">{LEGAL_CONTACT_EMAIL}</p>
          </>
        )}
        {pilotoHasta && <p className="nota text-center text-texto">{T.piloto(pilotoHasta)}</p>}
      </div>
    </div>
  )
}
