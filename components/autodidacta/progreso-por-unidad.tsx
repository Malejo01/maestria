import { Boton } from '@/components/sistema/boton'
import { EsperaDePreguntas } from '@/components/autodidacta/espera-de-preguntas'
import { AUTODIDACTA as T, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'
import { progresoPorUnidad, type CambioDeTema, type EstadoConConteo, type NivelDeTema } from '@/lib/autodidacta-progreso'
import { cn } from '@/lib/utils'

const ROTULO: Record<NivelDeTema, string> = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-tarjeta text-texto',
  flojo: 'bg-flojo-fondo text-flojo',
  sin_datos: 'border border-borde bg-superficie-tarjeta text-texto-suave',
}
const RELLENO: Record<NivelDeTema, string> = { bien: 'bg-logrado', regular: 'bg-accion', flojo: 'bg-flojo', sin_datos: 'bg-borde' }

function textoDelCambio(c: CambioDeTema): string {
  if (c.de === 'sin_datos') return P.cambioConDatos(c.tema, P.niveles[c.a])
  return c.mejoro ? P.cambioSube(c.tema, P.niveles[c.de], P.niveles[c.a]) : P.cambioBaja(c.tema, P.niveles[c.de], P.niveles[c.a])
}

/**
 * BI2/BI7d · Lo que cambió con la práctica que acaba de hacer, justo debajo del
 * encabezado de la materia. La región `role="status"` está siempre montada
 * (vacía sin cambios): un aviso que aparece en una región ya presente se anuncia.
 */
export function QueCambio({ cambios }: { cambios: CambioDeTema[] | null }) {
  return (
    <div role="status" className={cn(cambios && 'mt-2 space-y-1 rounded-lg border-2 border-accion bg-accion-tenue p-3')} data-que-cambio="">
      {cambios && (
        <>
          <p className="etiqueta text-accion">{P.queCambioTitulo}</p>
          {cambios.length === 0 ? (
            <p className="cuerpo-s text-texto">{P.sinCambios}</p>
          ) : (
            <ul className="cuerpo-s space-y-0.5 text-texto">
              {cambios.map((c) => (
                <li key={c.tema} className="break-words">{textoDelCambio(c)}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

/**
 * BI2 · Cómo va el alumno en cada unidad y en cada tema de su materia: una
 * barra y un rótulo (Bien / Regular / Flojo / Sin datos), sin nota. Arriba, lo
 * que cambió con la práctica que acaba de hacer. El mapeo está en
 * lib/autodidacta-progreso.ts.
 */
export function ProgresoPorUnidad({
  unidades,
  estados,
  sinEvaluar = 0,
}: {
  unidades: readonly { id: string; name: string; topics: readonly { name: string }[] }[]
  estados: readonly EstadoConConteo[]
  /** BI7d: temas que el diagnóstico no alcanzó a evaluar. */
  sinEvaluar?: number
}) {
  const grupos = progresoPorUnidad(unidades, estados)
  return (
    <section aria-labelledby="progreso-unidades" className="space-y-3" data-progreso-unidades="">
      <div>
        <h2 id="progreso-unidades" className="titulo-m text-texto">
          {P.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{P.detalle}</p>
        {sinEvaluar > 0 && (
          <p className="cuerpo-s mt-1 text-texto" data-sin-evaluar="">
            {T.noEvaluados(sinEvaluar)}
          </p>
        )}
      </div>
      {grupos.map((u) => (
        <div key={u.id} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-3" data-unidad={u.id}>
          <div>
            <h3 className="cuerpo-s font-bold text-texto">{u.nombre}</h3>
            <p className="nota text-texto-suave">
              {P.resumen(u.resumen.bien, u.resumen.total)}
              {u.resumen.sinDatos > 0 ? ` · ${P.resumenSinDatos(u.resumen.sinDatos)}` : ''}
            </p>
          </div>
          <ul className="space-y-3">
            {u.temas.map((t) => (
              <li key={t.tema} className="space-y-1" data-tema={t.tema} data-nivel={t.nivel}>
                <div className="flex items-start justify-between gap-2">
                  <span className="cuerpo-s min-w-0 break-words text-texto">{t.tema}</span>
                  <span className={cn('nota shrink-0 rounded-sm px-2 py-0.5 font-semibold', ROTULO[t.nivel])}>{P.niveles[t.nivel]}</span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-sm bg-superficie-suave">
                  <div className={cn('h-full', RELLENO[t.nivel])} style={{ width: `${Math.round(t.proporcion * 100)}%` }} />
                </div>
                {t.faltan > 0 && <p className="nota text-texto-suave">{P.faltan(t.faltan)}</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

/** BI2 · «Lo que tenés que reforzar», con «Practicar este tema» en cada uno. */
export function TemasAReforzar({
  temas,
  puedePracticar,
  ocupado,
  onPracticar,
  temaEnEspera = null,
}: {
  temas: readonly string[]
  puedePracticar: boolean
  ocupado: boolean
  onPracticar: (tema: string) => void
  /** BI7d: el tema cuyo botón se apretó; la espera sale debajo. */
  temaEnEspera?: string | null
}) {
  if (temas.length === 0) return <p className="cuerpo-s text-texto-suave">{P.ningunoFlojo}</p>
  return (
    <>
      <ul className="cuerpo-s space-y-2 text-texto">
        {temas.map((tema) => (
          <li key={tema} className="space-y-1">
            <p className="break-words">{tema}</p>
            <Boton variante="secundario" disabled={ocupado || !puedePracticar} aria-label={P.practicarTemaDe(tema)} onClick={() => onPracticar(tema)}>
              {P.practicarTema}
            </Boton>
            {temaEnEspera === tema && <EsperaDePreguntas />}
          </li>
        ))}
      </ul>
      {!puedePracticar && <p className="nota text-texto-suave">{P.sinPracticaGratis}</p>}
    </>
  )
}
