import { ALUMNOS_DEL_PROGRAMA as T } from '@/lib/textos'
import type { NivelDeProgreso, VistaDelPrograma } from '@/lib/progreso-compartido'

const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : null)

function Numero({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <dt className="nota text-texto-suave">{etiqueta}</dt>
      <dd className="titulo-l mt-1 tabular-nums text-texto">{valor}</dd>
    </div>
  )
}

/** Primero los que se frenaron: lo que más le sirve a quien mira. */
const ORDEN_DE_NIVEL: Record<NivelDeProgreso, number> = { flojo: 0, regular: 1, bien: 2, sin_datos: 3 }

const CLASE_NIVEL: Record<NivelDeProgreso, string> = { bien: 'text-logrado', regular: 'text-texto', flojo: 'text-flojo', sin_datos: 'text-texto-suave' }

/**
 * BR3 · Los alumnos de un programa compartido: los números de todos (sin nombre) y el detalle SOLO de quienes
 * aceptaron compartir (la vista ya viene filtrada por `armarVistaDelPrograma`). Progreso en palabras, sin nota numérica.
 */
export function AlumnosDelPrograma({ vista }: { vista: VistaDelPrograma }) {
  const { numeros, alumnos } = vista
  const sufijo = numeros.sobre === 'aceptaron' ? T.soloAceptaronEtiqueta : ''
  return (
    <section className="space-y-6" aria-labelledby="alumnos-programa" data-alumnos-del-programa>
      <h2 id="alumnos-programa" className="titulo-m text-texto">{T.titulo}</h2>
      <div className="space-y-3">
        <h3 className="cuerpo font-semibold text-texto">{T.numeros}</h3>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Numero etiqueta={T.entraron} valor={numeros.entraron} />
          {numeros.sobre === 'aceptaron' && <Numero etiqueta={T.aceptaronNumero} valor={numeros.aceptaron} />}
          <Numero etiqueta={T.diagnostico + sufijo} valor={numeros.hicieronElDiagnostico} />
          <Numero etiqueta={T.practicaron + sufijo} valor={numeros.practicaronDosOMas} />
          <Numero etiqueta={T.rindieron + sufijo} valor={numeros.rindieron} />
        </dl>
        <p className="nota text-texto-suave">{numeros.sobre === 'aceptaron' ? T.soloAceptaron(numeros.aceptaron) : T.embudo(numeros.aceptaron, numeros.entraron)}</p>
        {numeros.sobre === 'todos' && numeros.rindieron > 0 && <p className="nota text-texto-suave">{T.rindieronAclaracion}</p>}
      </div>

      <div className="space-y-3">
        <h3 className="cuerpo font-semibold text-texto">{T.detalle}</h3>
        {alumnos.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.ninguno}</p>
        ) : (
          <ul role="list" className="space-y-3">
            {alumnos.map((a, i) => (
              <li key={`${a.nombre || 'sin-nombre'}-${i}`} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                <p className="cuerpo font-bold text-texto">{a.nombre || T.sinNombre}</p>
                <p className="nota text-texto-suave">
                  {[
                    `${T.columnas.examen}: ${fecha(a.fechaExamen) ?? T.sinFecha}`,
                    `${T.columnas.practicas}: ${a.practicas}`,
                    `${T.columnas.ultimoUso}: ${fecha(a.ultimoUso) ?? T.sinDato}`,
                    `${T.columnas.resultado}: ${T.resultadoValor[a.comoTeFue ?? 'todaviaNoRindio']}`,
                  ].join(' · ')}
                </p>
                <ul role="list" className="space-y-1" aria-label={T.columnas.progreso}>
                  {[...a.progreso].sort((x, y) => ORDEN_DE_NIVEL[x.nivel] - ORDEN_DE_NIVEL[y.nivel]).map((u) => (
                    <li key={u.unidad} className="space-y-1 cuerpo-s">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-texto">{u.unidad}</span>
                        <span className={`rounded-full border border-borde px-2 nota font-semibold ${CLASE_NIVEL[u.nivel]}`}>{T.nivel[u.nivel]}</span>
                      </p>
                      <ul role="list" className="nota space-y-0.5 pl-4 text-texto-suave">
                        {u.temas.map((t) => (
                          <li key={t.tema}>{`${t.tema} (${T.nivel[t.nivel]})`}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
