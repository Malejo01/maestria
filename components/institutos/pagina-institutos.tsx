import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { Boton } from '@/components/sistema/boton'
import { EmpezarInstitutos } from '@/components/institutos/empezar-institutos'
import { Logo } from '@/components/sistema/logo'
import { INSTITUTOS_LANDING as T } from '@/lib/textos'

/**
 * L61-3 (M2) · El cuerpo de /institutos, para directivos, con el molde de /profes y /alumnos. Sin píxel. `whatsapp` es null sin
 * el número de contacto (entonces el botón va al alta de docente: la página nunca queda sin llamada); `pilotoHasta`, cuando no hay fecha o ya pasó.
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
          <>
            <EmpezarInstitutos texto={T.probar} />
            {/* ux68: el alta de docente no crea la página del instituto. */}
            <p className="nota text-center text-texto">{T.loActivamosNosotros}</p>
          </>
        )}
        {pilotoHasta && <p className="nota text-center text-texto">{T.piloto(pilotoHasta)}</p>}
      </div>
    </div>
  )
}
