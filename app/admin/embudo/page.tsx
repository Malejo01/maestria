import { formatearPesosConCentavos } from '@/lib/numeros'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { notFound } from 'next/navigation'
import { getAdminViewer } from '@/lib/auth-session'
import { conteoPorPaso, PASOS, type DocenteEnElEmbudo } from '@/lib/embudo'
import { embudoDeDocentes } from '@/lib/embudo-server'
import { personasConOrigen } from '@/lib/origen-server'
import { NOMBRE_DEL_CANAL, porcentaje, resumenPorCanal } from '@/lib/origen'
import { ORIGEN, CRITERIO_DE_VERIFICACION as CV, etiquetaDeTabla } from '@/lib/textos'
import { contarCriterio, META_ACTIVADOS, META_PAGANDO, resumenDeMeta, type DocenteParaElCriterio } from '@/lib/criterio-de-verificacion'
import { docentesParaElCriterio } from '@/lib/criterio-de-verificacion-server'
import { EMBUDO as T } from '@/lib/textos'
import { medirMailsDelEmbudo } from '@/lib/embudo-mails-server'
import { porcentajeDe, type ResumenDeMails } from '@/lib/embudo-mails'
import { cn } from '@/lib/utils'
import { GastoDeIA } from '@/components/admin/gasto-ia'
import { gastoPorDia } from '@/lib/gasto-ia-server'
import { diaArgentino } from '@/lib/autodidacta'
import { docentesConHitos, gastosCargados, gastosListados, idsDelFiltro, opcionesDelFiltro, type OpcionesDelFiltro } from '@/lib/embudo-hitos-server'
import { filtrarPorIds, filtroDeLaUrl, hayFiltro, type FiltroDelEmbudo } from '@/lib/embudo-filtro'
import { canalDeCohorte, cohortesPorSemanaYCanal, formatearConversion, semanaCorta, type FilaDeCohorte, type GastoListado } from '@/lib/embudo-hitos'
import { HITOS } from '@/lib/hitos'
import { lunesDe } from '@/lib/aviso-semanal'
import { CargarGasto } from '@/components/admin/gasto-anuncios'
import { EmbudoPorAngulo } from '@/components/admin/embudo-por-angulo'
import { EmbudoDePublico, PublicoSinFiltro } from '@/components/admin/embudo-publicos'
import { PASOS_AUTODIDACTA, PASOS_DE_CURSO } from '@/lib/embudo-publicos'
import { autodidactasDelEmbudo, docentesDeCursoDelEmbudo } from '@/lib/embudo-publicos-server'
import { tieneLa067 } from '@/lib/hitos-server'
import { EMBUDO_HITOS as H, EMBUDO_FILTRO as F, EMBUDO_ANGULOS, EMBUDO_PUBLICOS, GASTO_IA } from '@/lib/textos'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

/**
 * O12: /admin/embudo (FASE 2, activación). En qué paso del camino de un
 * docente nuevo está cada uno y desde cuándo; los trabados más de 3 días van
 * arriba, con su email. Como /admin/planes: sólo ADMIN_EMAILS (al resto, 404).
 */
export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.embudo) }

export const dynamic = 'force-dynamic'

function Fila({ d }: { d: DocenteEnElEmbudo }) {
  return (
    <li className="flex flex-col gap-0.5 border-b border-borde px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="cuerpo-s font-semibold text-texto">{d.nombre || T.sinNombre}</p>
        {d.email &&
          // L42 (C548): a los trabados se les escribe desde acá.
          (d.trabado ? (
            <a href={`mailto:${encodeURIComponent(d.email).replace(/%40/g, '@')}`} className="nota inline-flex min-h-11 items-center break-all text-accion underline underline-offset-2">
              {d.email}
            </a>
          ) : (
            <p className="nota break-all text-texto-suave">{d.email}</p>
          ))}
      </div>
      <p className={cn('nota shrink-0', d.trabado ? 'font-semibold text-flojo' : d.terminado ? 'text-logrado' : 'text-texto-suave')}>
        {d.terminado ? T.terminado : T.enPaso(T.pasos[d.paso], d.dias)}
      </p>
    </li>
  )
}

export default async function EmbudoAdminPage({ searchParams = Promise.resolve({}) }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await getAdminViewer()
  if (!admin) notFound()
  // BF3: el filtro por campaña y anuncio (UTM) viaja por la URL.
  const filtro = filtroDeLaUrl(await searchParams)
  const [idsFiltrados, opciones] = await Promise.all([
    idsDelFiltro(filtro).catch(() => null),
    opcionesDelFiltro().catch(() => ({ campanas: null, anuncios: null }) as OpcionesDelFiltro),
  ])

  const [todosLosDocentes, todasLasPersonas, paraElCriterio, mails, todosLosHitos, gastos, listado, gasto, conLa067] = await Promise.all([
    embudoDeDocentes(),
    personasConOrigen().catch(() => []),
    // AA2: si la consulta falla, las dos secciones nuevas no aparecen; el resto del embudo sí.
    docentesParaElCriterio().catch(() => null as DocenteParaElCriterio[] | null),
    // AI5: null = falta la migración 054; undefined = falló la consulta (la sección no aparece).
    medirMailsDelEmbudo().catch((error) => {
      console.error('[embudo] no se pudo medir los mails', error instanceof Error ? error.message : 'error')
      return undefined
    }),
    // AW2: null = falta la 064; undefined = falló la consulta (la sección no aparece).
    docentesConHitos().catch(() => undefined),
    gastosCargados().catch(() => undefined),
    gastosListados().catch(() => null as GastoListado[] | null),
    // BA1: si la consulta falla, el cuadro no aparece; el resto sí.
    gastoPorDia().catch(() => null),
    // BU3: sin la 067 no hay utm_content y la tabla por ángulo solo avisa.
    tieneLa067().catch(() => false),
  ])
  // L60-4: los otros dos públicos; si una consulta falla, su cuadro no aparece.
  const [autodidactas, deCurso] = await Promise.all([autodidactasDelEmbudo().catch(() => null), docentesDeCursoDelEmbudo().catch(() => null)])
  const docentes = filtrarPorIds(todosLosDocentes, (d) => d.id, idsFiltrados)
  const personas = filtrarPorIds(todasLasPersonas, (p) => (p as { id?: string }).id, idsFiltrados)
  const hitos = todosLosHitos && idsFiltrados ? filtrarPorIds(todosLosHitos, (h) => h.id, idsFiltrados) : todosLosHitos
  // V1: por canal, con el paso del embudo de cada docente (la conversión).
  const indice = new Map(docentes.map((d) => [d.id, d.indice]))
  const porCanal = resumenPorCanal(personas.map((p) => ({ ...p, pasoDelEmbudo: indice.get((p as { id?: string }).id ?? '') })))
  const trabados = docentes.filter((d) => d.trabado)
  const resto = docentes.filter((d) => !d.trabado)
  const conteo = conteoPorPaso(docentes)
  const total = docentes.length || 1
  // ux65-c (L60): un link por cuadro, con la misma condición con la que se dibuja y en el mismo orden.
  const hay = docentes.length > 0
  const cuadros: [boolean, string, string][] = [
    [hay, 'embudo-pasos', T.indice.pasos],
    [hay, 'embudo-trabados', T.trabados(trabados.length)],
    [hay, 'embudo-por-canal', ORIGEN.porCanal],
    [hay && !!paraElCriterio, 'embudo-criterio', CV.titulo],
    [hay && !!paraElCriterio, 'embudo-meta', CV.meta.titulo],
    [hay && resto.length > 0, 'embudo-resto', T.resto],
    [hitos !== undefined && gastos !== undefined, 'embudo-cohortes', H.titulo],
    [!!hitos && gastos !== undefined, 'embudo-angulos', EMBUDO_ANGULOS.titulo],
    [!!autodidactas, 'embudo-autodidacta', EMBUDO_PUBLICOS.publicos.autodidacta.titulo],
    [!!deCurso, 'embudo-curso', EMBUDO_PUBLICOS.publicos.curso.titulo],
    [mails !== undefined, 'embudo-mails', T.mails.titulo],
    [gasto !== null, 'gasto-ia', GASTO_IA.panel.titulo],
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 [&_[id]]:scroll-mt-28 md:[&_[id]]:scroll-mt-4">
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>

      <FiltroDelEmbudoForm filtro={filtro} opciones={opciones} aplicado={idsFiltrados !== null} />

      <nav aria-label={T.indice.titulo} data-indice>
        <ul role="list" className="flex flex-wrap gap-x-4">
          {cuadros.filter(([seDibuja]) => seDibuja).map(([, id, texto]) => (
            <li key={id}>
              <a href={`#${id}`} className="cuerpo-s inline-flex min-h-11 items-center text-accion underline underline-offset-2">{texto}</a>
            </li>
          ))}
        </ul>
      </nav>

      {docentes.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{idsFiltrados !== null ? F.sinResultados : T.vacio}</p>
      ) : (
        <>
          <section aria-labelledby="embudo-pasos" className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <h2 id="embudo-pasos" className="cuerpo font-bold text-texto">{T.indice.pasos}</h2>
            <ol role="list" className="flex flex-col gap-2">
              {PASOS.map((p) => (
                <li key={p} className="flex items-center gap-3">
                  <span className="nota w-44 shrink-0 text-texto sm:w-56">{T.pasos[p]}</span>
                  <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-base">
                    <span className="block h-full rounded-full bg-accion" style={{ width: `${(conteo[p] / total) * 100}%` }} />
                  </span>
                  <span className="nota w-8 shrink-0 text-right tabular-nums text-texto">{conteo[p]}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-lg border border-borde bg-superficie-tarjeta">
            <h2 id="embudo-trabados" className="cuerpo border-b border-borde px-4 py-3 font-bold text-texto">{T.trabados(trabados.length)}</h2>
            {trabados.length === 0 ? (
              <p className="cuerpo-s px-4 py-3 text-texto-suave">{T.sinTrabados}</p>
            ) : (
              <ul role="list">{trabados.map((d) => <Fila key={d.id} d={d} />)}</ul>
            )}
          </section>

          <section aria-labelledby="embudo-por-canal" className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-por-canal>
            <h2 id="embudo-por-canal" className="cuerpo font-bold text-texto">{ORIGEN.porCanal}</h2>
            <p className="nota text-texto-suave">{ORIGEN.porCanalDetalle}</p>
            {porCanal.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{ORIGEN.vacio}</p>
            ) : (
              <TablaConScroll etiqueta={etiquetaDeTabla(ORIGEN.porCanal)}>
                <table className="w-full min-w-[32rem] text-left">
                  <caption className="sr-only">{ORIGEN.porCanal}</caption>
                  <thead>
                    <tr className="nota text-texto-suave">
                      <th scope="col" className="py-2 pr-3 font-semibold">{ORIGEN.columnas.canal}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">{ORIGEN.columnas.docentes}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">{ORIGEN.columnas.conTarea}</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">{ORIGEN.columnas.conAlumnos}</th>
                      <th scope="col" className="py-2 text-right font-semibold">{ORIGEN.columnas.alumnos}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porCanal.map((f) => (
                      <tr key={f.canal} className="cuerpo-s border-t border-borde text-texto">
                        <th scope="row" className="py-2 pr-3 font-semibold">{f.canal === 'sin-dato' ? ORIGEN.sinDato : NOMBRE_DEL_CANAL[f.canal]}</th>
                        <td className="py-2 pr-3 text-right tabular-nums">{f.docentes}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {f.conTarea} <span className="nota text-texto-suave">({porcentaje(f.conTarea, f.docentes)})</span>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {f.conAlumnos} <span className="nota text-texto-suave">({porcentaje(f.conAlumnos, f.docentes)})</span>
                        </td>
                        <td className="py-2 text-right tabular-nums">{f.alumnos}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TablaConScroll>
            )}
          </section>

          {paraElCriterio && <CriterioDeVerificacion docentes={paraElCriterio} />}
          {paraElCriterio && <AnuncioDeMeta docentes={paraElCriterio} />}

          {resto.length > 0 && (
            <section className="rounded-lg border border-borde bg-superficie-tarjeta">
              <h2 id="embudo-resto" className="cuerpo border-b border-borde px-4 py-3 font-bold text-texto">{T.resto}</h2>
              <ul role="list">{resto.map((d) => <Fila key={d.id} d={d} />)}</ul>
            </section>
          )}
        </>
      )}
      {hitos !== undefined && gastos !== undefined && <CohortesPorCanal filas={hitos === null ? null : cohortesPorSemanaYCanal(hitos, gastos ?? [])} cargados={listado ?? []} hoy={lunesDe(new Date())} />}
      {hitos && gastos !== undefined && <EmbudoPorAngulo docentes={hitos} gastos={gastos ?? []} tieneLa067={conLa067} conFiltro={idsFiltrados !== null} />}
      {/* Los ids del filtro salen de los hitos de docente: a un autodidacta no lo alcanzan. */}
      {autodidactas && (idsFiltrados === null ? <EmbudoDePublico publico="autodidacta" pasos={PASOS_AUTODIDACTA} personas={autodidactas} /> : <PublicoSinFiltro publico="autodidacta" />)}
      {deCurso && <EmbudoDePublico publico="curso" pasos={PASOS_DE_CURSO} personas={filtrarPorIds(deCurso, (p) => p.id, idsFiltrados)} />}
      {mails !== undefined && <MailsDelEmbudo resumen={mails} />}
      {gasto !== null && <GastoDeIA filas={gasto} hoy={diaArgentino(new Date())} />}
    </div>
  )
}

/** BF3: el filtro por campaña y anuncio. Un formulario GET: sin JavaScript, y el link se comparte. */
function FiltroDelEmbudoForm({ filtro, opciones, aplicado }: { filtro: FiltroDelEmbudo; opciones: OpcionesDelFiltro; aplicado: boolean }) {
  const campanas = opciones.campanas === null ? null : [...new Set([...opciones.campanas, ...(filtro.campana ? [filtro.campana] : [])])]
  const anuncios = opciones.anuncios === null ? null : [...new Set([...opciones.anuncios, ...(filtro.anuncio ? [filtro.anuncio] : [])])]
  return (
    <section aria-labelledby="embudo-filtro" className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-filtro>
      <h2 id="embudo-filtro" className="cuerpo font-bold text-texto">{F.titulo}</h2>
      {campanas === null ? (
        <p className="cuerpo-s text-texto-suave">{F.sinLa064}</p>
      ) : (
        <>
          <p className="nota text-texto-suave">{F.detalle}</p>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="nota text-texto-suave">{F.campana}</span>
              <select name="campana" defaultValue={filtro.campana ?? ''} className="cuerpo-s rounded-md border border-borde-control bg-superficie-base px-2 py-2 text-texto">
                <option value="">{F.todas}</option>
                {campanas.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            {anuncios !== null && (
              <label className="flex flex-col gap-1">
                <span className="nota text-texto-suave">{F.anuncio}</span>
                <select name="anuncio" defaultValue={filtro.anuncio ?? ''} className="cuerpo-s rounded-md border border-borde-control bg-superficie-base px-2 py-2 text-texto">
                  <option value="">{F.todos}</option>
                  {anuncios.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </label>
            )}
            <button type="submit" className="cuerpo-s min-h-11 rounded-md bg-accion px-4 font-semibold text-texto-sobre-accion">{F.aplicar}</button>
            {hayFiltro(filtro) && <a href="/admin/embudo" className="cuerpo-s min-h-11 content-center text-texto underline">{F.quitar}</a>}
          </form>
          {anuncios === null && <p className="nota text-texto-suave">{F.sinLa067}</p>}
          {campanas.length === 0 && <p className="nota text-texto-suave">{F.sinCampanas}</p>}
          {aplicado && <p className="nota font-semibold text-texto" data-filtro-activo>{F.activo(filtro.campana, anuncios === null ? null : filtro.anuncio)}</p>}
        </>
      )}
    </section>
  )
}

/** AI5: por tipo de mail, lo mandado, lo abierto y lo que los docentes hicieron en 48 h. */
function MailsDelEmbudo({ resumen }: { resumen: ResumenDeMails | null }) {
  const M = T.mails
  return (
    <section aria-labelledby="embudo-mails" className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-mails>
      <h2 id="embudo-mails" className="cuerpo font-bold text-texto">{M.titulo}</h2>
      {resumen === null ? (
        <p className="cuerpo-s text-texto-suave">{M.sinTabla}</p>
      ) : (
        <>
          <p className="nota text-texto-suave">{M.detalle}</p>
          {resumen.total === 0 ? (
            <p className="cuerpo-s text-texto-suave">{M.sinMails}</p>
          ) : (
            <TablaConScroll etiqueta={etiquetaDeTabla(M.titulo)}>
              <table className="w-full min-w-[32rem] text-left">
                <caption className="sr-only">{M.titulo}</caption>
                <thead>
                  <tr className="nota text-texto-suave">
                    <th scope="col" className="py-2 pr-3 font-semibold">{M.columnas.tipo}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{M.columnas.enviados}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{M.columnas.conError}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{M.columnas.abiertos}</th>
                    <th scope="col" className="py-2 text-right font-semibold">{M.columnas.conAccion}</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.filas.map((f) => (
                    <tr key={f.tipo} className="cuerpo-s border-t border-borde text-texto" data-mail={f.tipo}>
                      <th scope="row" className="py-2 pr-3 font-semibold">{M.tipos[f.tipo]}</th>
                      <td className="py-2 pr-3 text-right tabular-nums">{f.enviados}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{f.conError}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {resumen.hayAperturas ? (
                          <>
                            {f.abiertos} <span className="nota text-texto-suave">({porcentajeDe(f.abiertos, f.enviados)})</span>
                          </>
                        ) : (
                          <span className="nota text-texto-suave">{M.sinAperturas}</span>
                        )}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {f.conAccion} <span className="nota text-texto-suave">({porcentajeDe(f.conAccion, f.enviados)})</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaConScroll>
          )}
          <p className="nota text-texto-suave">{M.acciones}</p>
          <p className="nota text-texto-suave" data-bajas>{M.bajas(resumen.bajas)}</p>
        </>
      )}
    </section>
  )
}

/** AA2: «≥ 15 activados y ≥ 5 pagando al 31/1», con lo que ya hay en la base. */
function CriterioDeVerificacion({ docentes }: { docentes: DocenteParaElCriterio[] }) {
  const c = contarCriterio(docentes)
  return (
    <section aria-labelledby="embudo-criterio" className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-criterio>
      <h2 id="embudo-criterio" className="cuerpo font-bold text-texto">{CV.titulo}</h2>
      <p className="nota text-texto-suave">{CV.detalle(META_ACTIVADOS, META_PAGANDO)}</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['docentes', c.docentes, null],
            ['activados', c.activados, META_ACTIVADOS],
            ['conTercerAlumno', c.conTercerAlumno, null],
            ['pagando', c.pagando, META_PAGANDO],
          ] as const
        ).map(([clave, valor, meta]) => (
          <div key={clave} className="rounded-lg border border-borde p-3">
            <dt className="nota text-texto-suave">{CV.columnas[clave]}</dt>
            <dd className="titulo-m tabular-nums text-texto" data-dato={clave}>
              {valor}
              {meta !== null && <span className="nota font-normal text-texto-suave"> / {meta}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="nota text-texto-suave">{CV.activadoEs}</p>
    </section>
  )
}

/** AA2: la fila del canal Meta (y una por anuncio). Visitas: sin dato, la app no las registra. */
function AnuncioDeMeta({ docentes }: { docentes: DocenteParaElCriterio[] }) {
  const { total, porCampana } = resumenDeMeta(docentes)
  const T = CV.meta
  return (
    <section aria-labelledby="embudo-meta" className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-meta>
      <h2 id="embudo-meta" className="cuerpo font-bold text-texto">{T.titulo}</h2>
      <p className="nota text-texto-suave">{T.detalle}</p>
      <TablaConScroll etiqueta={etiquetaDeTabla(T.titulo)}>
        <table className="w-full min-w-[32rem] text-left">
          <caption className="sr-only">{T.titulo}</caption>
          <thead>
            <tr className="nota text-texto-suave">
              <th scope="col" className="py-2 pr-3 font-semibold">{T.columnas.anuncio}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.visitas}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.registros}</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.conAlumno}</th>
              <th scope="col" className="py-2 text-right font-semibold">{T.columnas.pagando}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="cuerpo-s border-t border-borde font-semibold text-texto">
              <th scope="row" className="py-2 pr-3">{T.total}</th>
              <td className="py-2 pr-3 text-right text-texto-suave">—</td>
              <td className="py-2 pr-3 text-right tabular-nums">{total.docentes}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{total.conAlumno}</td>
              <td className="py-2 text-right tabular-nums">{total.pagando}</td>
            </tr>
            {porCampana.map((f) => (
              <tr key={f.campana ?? 'sin-anuncio'} className="cuerpo-s border-t border-borde text-texto">
                <th scope="row" className="py-2 pr-3 font-normal">{f.campana ?? T.sinAnuncio}</th>
                <td className="py-2 pr-3 text-right text-texto-suave">—</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.docentes}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.conAlumno}</td>
                <td className="py-2 text-right tabular-nums">{f.pagando}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaConScroll>
      {total.docentes === 0 && <p className="cuerpo-s text-texto-suave">{T.vacio}</p>}
      <p className="nota text-texto-suave">{T.visitasSinDato}</p>
    </section>
  )
}

/** AW2: cohortes por semana de registro × canal (y campaña), con conversión entre hitos y costos. */
function CohortesPorCanal({ filas, cargados, hoy }: { filas: FilaDeCohorte[] | null; cargados: GastoListado[]; hoy: string }) {
  return (
    <section aria-labelledby="embudo-cohortes" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-cohortes>
      <h2 id="embudo-cohortes" className="cuerpo font-bold text-texto">{H.titulo}</h2>
      {filas === null ? (
        <p className="cuerpo-s text-texto-suave" data-sin-064>{H.sinLa064}</p>
      ) : (
        <>
          <p className="nota text-texto-suave">{H.detalle}</p>
          {filas.length === 0 ? (
            <p className="cuerpo-s text-texto-suave">{H.vacio}</p>
          ) : (
            <TablaConScroll etiqueta={etiquetaDeTabla(H.titulo)}>
              <table className="w-full min-w-[64rem] border-separate border-spacing-0 text-left">
                <caption className="sr-only">{H.titulo}</caption>
                <thead>
                  <tr className="nota text-texto-suave">
                    <th scope="col" className="sticky left-0 z-10 bg-superficie-tarjeta py-2 pr-3 font-semibold">{H.columnas.semanaYCanal}</th>
                    {HITOS.map((h) => (
                      <th key={h} scope="col" className="py-2 pr-3 text-right font-semibold">{H.hitos[h]}</th>
                    ))}
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{H.columnas.gasto}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{H.columnas.costoPorRegistro}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{H.columnas.costoPorActivado}</th>
                    <th scope="col" className="py-2 text-right font-semibold">{H.columnas.costoPorPago}</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={`${f.semana}|${f.canal}|${f.campana ?? ''}`} className={cn('cuerpo-s [&>*]:border-t [&>*]:border-borde text-texto', f.campana === null && 'font-semibold')} data-cohorte={`${f.semana}|${f.canal}|${f.campana ?? ''}`}>
                      <th scope="row" className="sticky left-0 z-10 bg-superficie-tarjeta py-2 pr-3 text-left font-normal">
                        {f.campana === null ? (
                          <>
                            <time dateTime={f.semana} title={H.semanaDesde(f.semana)} className="block nota tabular-nums text-texto-suave">{semanaCorta(f.semana)}</time>
                            <span className="font-semibold">{f.canal === 'sin-dato' ? H.sinDato : NOMBRE_DEL_CANAL[canalDeCohorte(f.canal) as keyof typeof NOMBRE_DEL_CANAL]}</span>
                          </>
                        ) : (
                          <>
                            <span className="sr-only">{semanaCorta(f.semana)}, {f.canal === 'sin-dato' ? H.sinDato : NOMBRE_DEL_CANAL[canalDeCohorte(f.canal) as keyof typeof NOMBRE_DEL_CANAL]}</span>
                            <span className="pl-3">{f.campana}</span>
                          </>
                        )}
                      </th>
                      {HITOS.map((h, i) => (
                        <td key={h} className="py-2 pr-3 text-right tabular-nums" data-hito={h}>
                          {f.conteos[h]}
                          {i > 0 && <span className="nota font-normal text-texto-suave"> ({formatearConversion(f.conversiones[i - 1].valor)})</span>}
                        </td>
                      ))}
                      <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(f.gasto)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(f.costoPorRegistro)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(f.costoPorActivado)}</td>
                      <td className="py-2 text-right tabular-nums">{formatearPesosConCentavos(f.costoPorPago)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaConScroll>
          )}
          <p className="nota text-texto-suave">{H.costosNota}</p>
          <CargarGasto hoy={hoy} cargados={cargados} />
        </>
      )}
    </section>
  )
}
