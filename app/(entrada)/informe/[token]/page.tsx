import type { Metadata } from 'next'
import { Logo } from '@/components/sistema/logo'
import { formatearNotaDeTareas } from '@/lib/dos-poblaciones'
import { partirTemas } from '@/lib/informe-familia'
import { leerInformePublico } from '@/lib/informe-familia-server'
import { INFORME_FAMILIA } from '@/lib/textos'
import { NOTA_PARCIAL_EN_DETALLE } from '@/lib/textos'
import { ImprimirInforme } from './imprimir-informe'
import { fechaLargaAR, fechaLargaDeDiaAR } from '@/lib/fecha-ar'

/**
 * Ronda V · V4 — El informe del alumno para él y su familia: sólo lectura,
 * sin login, con el token del link. Se arma en el momento (muestra cómo viene
 * hoy). Nunca la indexa un buscador.
 */
export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

export const metadata: Metadata = {
  title: 'Informe',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

const T = INFORME_FAMILIA.pagina
const fecha = (iso: string) => fechaLargaAR(iso)

const fechaDia = fechaLargaDeDiaAR

function Lista({ titulo, temas, clase, maximo }: { titulo: string; temas: string[]; clase: string; maximo?: number }) {
  const { visibles, resto } = maximo ? partirTemas(temas, maximo) : { visibles: temas, resto: [] as string[] }
  const chips = (lista: string[]) => (
    <ul role="list" className="flex flex-wrap gap-2">
      {lista.map((t) => (
        <li key={t} className={`cuerpo-s break-words rounded-md border px-3 py-1 ${clase}`}>
          {t}
        </li>
      ))}
    </ul>
  )
  return (
    <section className="space-y-2">
      <h2 className="cuerpo font-bold text-texto">{titulo}</h2>
      {temas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.nada}</p>
      ) : (
        <>
          {chips(visibles)}
          {resto.length > 0 && (
            <details className="space-y-2">
              <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center font-semibold text-accion print:hidden">{T.verLosOtros(resto.length)}</summary>
              {chips(resto)}
            </details>
          )}
        </>
      )}
    </section>
  )
}

export default async function InformePage({ params }: { params: Promise<{ token: string }> }) {
  const informe = await leerInformePublico((await params).token)

  if (!informe) {
    return (
      <div className="w-full max-w-md space-y-4 text-center">
        <Logo className="mx-auto" />
        <h1 className="titulo-m text-texto">{T.noExiste}</h1>
        <p className="cuerpo-s text-texto-suave">{T.noExisteDetalle}</p>
      </div>
    )
  }

  return (
    <article className="w-full max-w-xl space-y-6 rounded-lg border border-borde bg-superficie-tarjeta p-6 print:max-w-none print:border-0 print:bg-superficie-tarjeta print:p-0" data-informe-familia>
      <header className="space-y-2">
        <Logo />
        <h1 className="titulo-l text-texto">{T.titulo(informe.nombre)}</h1>
        {informe.materias.length > 0 && <p className="cuerpo-s text-texto-suave">{T.materias(informe.materias.join(' · '))}</p>}
      </header>

      {/* AO7: lo que viene (examen y próximos pasos) va primero: es lo que la familia puede hacer. */}
      {(informe.examen || informe.proximosPasos) && (
        <section className="space-y-3">
          <h2 className="titulo-m text-texto">{T.loQueViene}</h2>
          {informe.examen && (
            <p className="cuerpo font-semibold text-texto" data-examen>
              {T.examen(fechaDia(informe.examen.fecha), informe.examen.materia, informe.examen.dias)}
            </p>
          )}
          {informe.proximosPasos && (
            <div className="space-y-2 rounded-md bg-superficie-suave p-4 print:border print:border-borde print:bg-superficie-tarjeta">
              <h3 className="cuerpo font-bold text-texto">{T.proximosPasos}</h3>
              <p className="cuerpo-s whitespace-pre-line text-texto">{informe.proximosPasos}</p>
            </div>
          )}
        </section>
      )}

      <section className="space-y-1">
        {/* EQB39.3 · Con todo por corregir, la línea de abajo ya dice que entregó. */}
        {informe.tareas > 0 && !(informe.notaDeTareas === null && informe.porCorregir > 0) && <p className="cuerpo text-texto">{T.hizoTareas(informe.tareas)}</p>}
        <p className="cuerpo text-texto">{T.practico(informe.practicas)}</p>
        {informe.ultimaVez && <p className="cuerpo-s text-texto-suave">{T.ultimaVez(fecha(informe.ultimaVez))}</p>}
        {informe.notaDeTareas !== null ? (
          <>
            <p className="cuerpo-s text-texto-suave">{T.tareas(formatearNotaDeTareas(informe.notaDeTareas))}</p>
            {informe.respuestasPorCorregir ? <p className="cuerpo-s text-texto-suave">{NOTA_PARCIAL_EN_DETALLE.paraLaFamilia(informe.respuestasPorCorregir)}</p> : null}
          </>
        ) : informe.porCorregir > 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.porCorregir(informe.porCorregir)}</p>
        ) : (
          informe.tareas === 0 && <p className="cuerpo-s text-texto-suave">{T.sinTareas}</p>
        )}
        {informe.practica.ejercicios > 0 && <p className="cuerpo-s text-texto-suave">{T.practicaPropia(informe.practica.ejercicios, informe.practica.mejora)}</p>}
      </section>

      {informe.enCamino.length > 0 && <Lista titulo={T.enCamino} temas={informe.enCamino} clase="border-borde-fuerte text-texto" />}
      <Lista titulo={T.dominados} temas={informe.dominados} clase="border-logrado text-logrado" />
      <Lista titulo={T.aReforzar} temas={informe.aReforzar} clase="border-flojo bg-flojo-fondo text-flojo print:bg-superficie-tarjeta" maximo={5} />

      <ImprimirInforme />

      <p className="nota text-texto-suave">{T.pie(fecha(informe.venceEl))}</p>
    </article>
  )
}
