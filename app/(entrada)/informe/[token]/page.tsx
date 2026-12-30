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

function Lista({ titulo, temas, clase, maximo, nivel = 2 }: { titulo: string; temas: string[]; clase: string; maximo?: number; nivel?: 2 | 3 }) {
  const Titulo = nivel === 3 ? 'h3' : 'h2'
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
      <Titulo className="cuerpo font-bold text-texto">{titulo}</Titulo>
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

function Listas({ dominados, aReforzar, enCamino, nivel }: { dominados: string[]; aReforzar: string[]; enCamino: string[]; nivel?: 2 | 3 }) {
  const sinNada = dominados.length + aReforzar.length + enCamino.length === 0
  return (
    <>
      {enCamino.length > 0 && <Lista nivel={nivel} titulo={T.enCamino} temas={enCamino} clase="border-borde-fuerte text-texto" />}
      {/* EQH4 · Con algo para mostrar, una lista vacía no se nombra: «Todavía sin datos» al lado del tema que está trabajando confundía. */}
      {(dominados.length > 0 || sinNada) && <Lista nivel={nivel} titulo={T.dominados} temas={dominados} clase="border-logrado text-logrado" />}
      {(aReforzar.length > 0 || sinNada) && <Lista nivel={nivel} titulo={T.aReforzar} temas={aReforzar} clase="border-flojo bg-flojo-fondo text-flojo print:bg-superficie-tarjeta" maximo={5} />}
    </>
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

      {/* EQD1.3 · Con más de una materia, cada lista dice de cuál es. */}
      {informe.porMateria && informe.porMateria.length > 0 ? (
        informe.porMateria.map((m) => (
          <section key={m.materia ?? ''} className="space-y-4" data-materia-del-informe>
            <h2 className="titulo-m text-texto">{m.materia ?? T.otrosTemas}</h2>
            <Listas {...m} nivel={3} />
          </section>
        ))
      ) : (
        <Listas {...informe} />
      )}

      <ImprimirInforme />

      <p className="nota text-texto-suave">{T.pie(fecha(informe.venceEl))}</p>
    </article>
  )
}
