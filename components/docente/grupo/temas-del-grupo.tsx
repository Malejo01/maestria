'use client'

import { AccuracyBar } from '@/components/classroom-report-parts'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { ChipTema } from '@/components/sistema/chip-tema'
import { OrigenDelTema } from '@/components/docente/origen-del-tema'
import { UMBRAL_TEMA_FLOJO_DEL_GRUPO } from '@/lib/origen-del-tema'
import { CHIP_TEMA, ORIGEN_DEL_TEMA, PAGINA_DEL_GRUPO, vocabularioDe, type Vocabulario } from '@/lib/textos'
import type { TemaDelGrupo } from './use-informe-del-grupo'

const T = PAGINA_DEL_GRUPO.temas

/** M3: la pestaña Temas. Los temas del grupo de peor a mejor. */
export function TemasDelGrupo({
  temas,
  alMandarTarea,
  cerrado = false,
  particular = false,
  vocabulario: v = vocabularioDe(null),
}: {
  temas: TemaDelGrupo[]
  alMandarTarea?: () => void
  cerrado?: boolean
  /** EQB19.1 · Docente particular: «la materia» o «tus alumnos» en lugar de «grupo». */
  particular?: boolean
  /** EQB19.1 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
}) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <h2 className="cuerpo font-bold text-texto">{particular ? T.tituloParticular : v(T.titulo)}</h2>
      {temas.length === 0 ? (
        <EstadoVacio
          nivel="h3"
          className="border-0 p-0"
          titulo={T.vacio.titulo}
          detalle={cerrado ? (particular ? T.vacio.cerradoParticular : v(T.vacio.cerrado)) : particular ? T.vacio.detalleParticular : v(T.vacio.detalle)}
          accion={alMandarTarea && <Boton onClick={alMandarTarea}>{T.vacio.mandar}</Boton>}
        />
      ) : (
        <ul role="list" className="flex flex-col gap-3">
          {temas.map((tema) => (
            <li key={tema.topicName} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 flex-wrap items-start gap-2">
                  <span className="cuerpo-s min-w-0 break-words text-texto">{tema.topicName}</span>
                  <OrigenDelTema
                    origen={tema.origen}
                    estado={tema.accuracy < UMBRAL_TEMA_FLOJO_DEL_GRUPO ? CHIP_TEMA.flojo : ORIGEN_DEL_TEMA.estadoDelGrupo.sinMarca}
                  >
                    <ChipTema
                      tema={tema.accuracy < UMBRAL_TEMA_FLOJO_DEL_GRUPO ? CHIP_TEMA.flojo : ORIGEN_DEL_TEMA.estadoDelGrupo.sinMarca}
                      estado={tema.accuracy < UMBRAL_TEMA_FLOJO_DEL_GRUPO ? 'flojo' : 'sin_datos'}
                      anuncio={null}
                    />
                  </OrigenDelTema>
                </span>
                <span className="nota shrink-0 whitespace-nowrap text-texto-suave">
                  {T.detalle(tema.correct, tema.total, tema.studentCount)}
                </span>
              </div>
              <AccuracyBar accuracy={tema.accuracy} />
            </li>
          ))}
        </ul>
      )}
      <p className="nota text-texto-suave">{T.pie}</p>
    </section>
  )
}
