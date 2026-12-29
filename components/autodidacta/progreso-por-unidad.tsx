'use client'

import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { EsperaDePreguntas } from '@/components/autodidacta/espera-de-preguntas'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'
import { progresoPorUnidad, type CambioDeTema, type EstadoConConteo, type NivelDeTema } from '@/lib/autodidacta-progreso'
import { listaEnFrase } from '@/lib/elegir-alumnos'
import { ofrecidosPorElCambio, paraReforzarDeLaPractica } from '@/lib/que-cambio'
import { cn } from '@/lib/utils'

const ROTULO: Record<NivelDeTema, string> = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-tarjeta text-texto',
  flojo: 'bg-flojo-fondo text-flojo',
  sin_datos: 'border border-borde bg-superficie-tarjeta text-texto-suave',
}
/** LS23 · cuántos temas a reforzar se ven sin desplegar. */
const TEMAS_A_REFORZAR_VISIBLES = 3
const RELLENO: Record<NivelDeTema, string> = { bien: 'bg-logrado', regular: 'bg-accion', flojo: 'bg-flojo', sin_datos: 'bg-borde' }

function textoDelCambio(c: CambioDeTema): string {
  if (c.de === 'sin_datos') return P.cambioConDatos(c.tema, P.niveles[c.a])
  return c.mejoro ? P.cambioSube(c.tema, P.niveles[c.de], P.niveles[c.a]) : P.cambioBaja(c.tema, P.niveles[c.de], P.niveles[c.a])
}

/**
 * BI2/BI7d · Lo que cambió con la práctica que acaba de hacer, justo debajo del
 * encabezado de la materia. La región `role="status"` está siempre montada
 * (vacía sin cambios): un aviso que aparece en una región ya presente se anuncia.
 * L18-c (C397): si todo salía de «Sin datos», es una sola línea con los temas a reforzar y su botón.
 */
export function QueCambio({
  cambios,
  temasActuales,
  onPracticar,
  ocupado = false,
  cuentaComoGratis = false,
  sinNivelTodavia = false,
}: {
  cambios: CambioDeTema[] | null
  /** Los temas que la materia tiene hoy: los que se quitaron no se piden. */
  temasActuales?: readonly string[]
  /** Arma la práctica con esos temas. Sin ella (no queda cupo) no hay botón. */
  onPracticar?: (temas: string[]) => void
  ocupado?: boolean
  /** Sin pase: esta práctica es una de las gratis. */
  cuentaComoGratis?: boolean
  /** C436: ningún tema tiene nivel todavía, así que no hay nada que «siga igual». */
  sinNivelTodavia?: boolean
}) {
  const aReforzar = cambios && paraReforzarDeLaPractica(cambios)
  const vigentes = ofrecidosPorElCambio(cambios, temasActuales)
  // La envoltura está siempre: así la región de aviso es el mismo nodo antes y después de saber qué cambió.
  return (
    <div className={cn(aReforzar && 'mt-2 space-y-2 rounded-lg border-2 border-accion bg-accion-tenue p-3')}>
      <div role="status" className={cn(cambios && !aReforzar && 'mt-2 space-y-1 rounded-lg border-2 border-accion bg-accion-tenue p-3')} data-que-cambio="">
        {aReforzar ? (
          <p className="cuerpo-s break-words text-texto">{P.cambioParaReforzar(listaEnFrase(vigentes.length > 0 ? vigentes : aReforzar))}</p>
        ) : (
          cambios && (
            <>
              <p className="etiqueta text-accion">{P.queCambioTitulo}</p>
              {cambios.length === 0 ? (
                <p className="cuerpo-s text-texto">{sinNivelTodavia ? P.sinNivelTodavia : P.sinCambios}</p>
              ) : (
                <ul role="list" className="cuerpo-s space-y-0.5 text-texto">
                  {cambios.map((c) => (
                    <li key={c.tema} className="break-words">{textoDelCambio(c)}</li>
                  ))}
                </ul>
              )}
            </>
          )
        )}
      </div>
      {onPracticar && vigentes.length > 0 && (
        <>
          <Boton variante="secundario" disabled={ocupado} onClick={() => onPracticar(vigentes)}>
            {vigentes.length === 1 ? P.practicarTema : P.practicarEstos}
          </Boton>
          {cuentaComoGratis && <p className="nota text-texto">{AUTODIDACTA.cuentaComoGratis}</p>}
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
  encabezado = true,
  niveles = P.niveles,
}: {
  unidades: readonly { id: string; name: string; topics: readonly { name: string }[] }[]
  estados: readonly EstadoConConteo[]
  /** BX5 · `false` dentro de una tarjeta que ya tiene su propio título (así no se repite el h2 ni su id). */
  encabezado?: boolean
  /** EQD1.1 · En Mi progreso el alumno lee «A reforzar» (F3). Sin esto, los de «Me preparo solo». */
  niveles?: Record<NivelDeTema, string>
}) {
  const grupos = progresoPorUnidad(unidades, estados)
  return (
    <section aria-labelledby={encabezado ? 'progreso-unidades' : undefined} className="space-y-3" data-progreso-unidades="">
      {encabezado && (
        <div>
          <h2 id="progreso-unidades" className="titulo-m scroll-mt-24 text-texto">
            {P.titulo}
          </h2>
          <p className="cuerpo-s text-texto-suave">{P.detalle}</p>
        </div>
      )}
      {grupos.length === 0 && <p className="cuerpo-s text-texto-suave">{P.sinUnidades}</p>}
      {grupos.map((u) => (
        <details key={u.id} className="group rounded-lg border border-borde bg-superficie-tarjeta p-3" data-unidad={u.id}>
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="cuerpo-s block break-words font-bold text-texto">{u.nombre}</span>
              <span className="nota block text-texto-suave">
                {P.resumen(u.resumen.bien, u.resumen.total)}
                {u.resumen.sinDatos > 0 ? ` · ${P.resumenSinDatos(u.resumen.sinDatos)}` : ''}
              </span>
            </span>
            <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-texto motion-safe:transition-transform group-open:rotate-180" />
          </summary>
          <ul role="list" className="mt-2 space-y-3">
            {u.temas.map((t) => (
              <li key={t.tema} className="space-y-1" data-tema={t.tema} data-nivel={t.nivel}>
                <div className="flex items-start justify-between gap-2">
                  <span className="cuerpo-s min-w-0 break-words text-texto">{t.tema}</span>
                  <span className={cn('nota shrink-0 rounded-sm px-2 py-0.5 font-semibold', ROTULO[t.nivel])}>{niveles[t.nivel]}</span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-sm bg-superficie-suave">
                  <div className={cn('h-full', RELLENO[t.nivel])} style={{ width: `${Math.round(t.proporcion * 100)}%` }} />
                </div>
                {t.faltan > 0 && <p className="nota text-texto-suave">{P.faltan(t.faltan)}</p>}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}

/**
 * BI2 · «Lo que tenés que reforzar», con «Practicar este tema» en cada uno. L20-b (C407): un solo botón por tema,
 * así que los que ya ofrece «Qué cambió» van como texto; sin cupo no hay botones ni se repite el motivo.
 */
export function TemasAReforzar({
  temas,
  puedePracticar,
  ocupado,
  onPracticar,
  temaEnEspera = null,
  yaOfrecidos = [],
}: {
  temas: readonly string[]
  /** Temas con botón en otra parte de la pantalla: acá solo se nombran. */
  yaOfrecidos?: readonly string[]
  puedePracticar: boolean
  ocupado: boolean
  onPracticar: (tema: string) => void
  /** BI7d: el tema cuyo botón se apretó; la espera sale debajo. */
  temaEnEspera?: string | null
}) {
  const visibles = temas.slice(0, TEMAS_A_REFORZAR_VISIBLES)
  const resto = temas.slice(TEMAS_A_REFORZAR_VISIBLES)
  // Si el tema apretado quedó en el resto, el desplegable arranca abierto para que se vea la espera.
  const restoAbierto = temaEnEspera !== null && resto.includes(temaEnEspera)
  // Se abre una sola vez y nunca se cierra solo: si la persona lo abrió a mano, se queda así.
  const otrosRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (restoAbierto && otrosRef.current) otrosRef.current.open = true
  }, [restoAbierto])
  const fila = (tema: string) => (
    <li key={tema} className="flex flex-col items-start gap-1 py-2">
      <p className="min-w-0 flex-1 break-words">{tema}</p>
      {puedePracticar && !yaOfrecidos.includes(tema) && (
        <Boton variante="secundario" className="shrink-0 px-3 py-1.5" disabled={ocupado} aria-label={P.practicarTemaDe(tema)} onClick={() => onPracticar(tema)}>
          {P.practicarTema}
        </Boton>
      )}
      {/* C435: sin botón acá porque ya se ofrece arriba. `text-texto` por el contraste (LS6). */}
      {puedePracticar && yaOfrecidos.includes(tema) && <span className="nota text-texto">{P.yaArriba}</span>}
      {temaEnEspera === tema && (
        <div className="w-full">
          <EsperaDePreguntas />
        </div>
      )}
    </li>
  )
  // LS6: va sobre `bg-flojo-fondo`: el texto suave no llega a 4,5:1 ahí (4,45); `text-texto` sí.
  if (temas.length === 0) return <p className="cuerpo-s text-texto">{P.ningunoFlojo}</p>
  return (
    <>
      <ul role="list" className="cuerpo-s divide-y divide-borde-fuerte text-texto">{visibles.map(fila)}</ul>
      {resto.length > 0 && (
        <details ref={otrosRef} className="group" data-otros-temas="">
          <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-texto">
            {P.verOtrosTemas(resto.length)}
            <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
          </summary>
          <ul role="list" className="cuerpo-s mt-1 divide-y divide-borde-fuerte text-texto">{resto.map(fila)}</ul>
        </details>
      )}
    </>
  )
}
