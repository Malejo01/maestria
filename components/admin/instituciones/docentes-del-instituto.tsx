'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { InvitarDocente } from '@/components/institucion/invitar-docente'
import { ADMIN_EL_PILOTO, INSTITUCION as T } from '@/lib/textos'

export interface InvitacionDelInstitutoVista {
  id: number
  creada: string
  vence: string
  vencida: boolean
}

/** CY2 · Solo conteos: sin nombres de alumnas ni ningún id. */
export interface CursosDeLaDocenteVista {
  abiertos: number
  conLinkVigente: number
  seSumaron: number
  comparten: number
}

export interface DocenteDelInstitutoVista {
  nombre: string
  esCoordinacion: boolean
  /** Sin esta prop (llaves apagadas o lectura fallida) se dibuja lo de siempre. */
  cursos?: CursosDeLaDocenteVista
}

/** CY6 · El recuadro chico «flojo» de `app/admin/ai-usage/page.tsx`: lo que falta se ve sin depender solo del color. */
const AVISO_FLOJO = 'nota mt-1 inline-block rounded-lg border border-flojo bg-flojo-fondo px-2 py-1 text-flojo'

/** CY2 · Bajo el nombre: qué armó la docente. Texto plano, sin color que cargue el significado. */
function LineaDeCursos({ cursos }: { cursos: CursosDeLaDocenteVista }) {
  const c = ADMIN_EL_PILOTO.cursos
  if (cursos.abiertos === 0) {
    return <p className={AVISO_FLOJO} data-docente-cursos="sin-cursos">{c.sinCursos}</p>
  }
  return (
    <>
      <p className="nota mt-1 text-texto-suave" data-docente-cursos="resumen">{c.resumen(cursos.abiertos, cursos.seSumaron, cursos.comparten)}</p>
      {cursos.conLinkVigente === 0 && <p className={AVISO_FLOJO} data-docente-cursos="sin-link">{c.sinLinkVigente}</p>}
    </>
  )
}

/**
 * CW1 · La ficha del instituto del portal: quién lo integra, las invitaciones sin usar (revocar, con confirmación) y el botón
 * que genera un link nuevo. Sin «Quitar»: solo la coordinación quita (supuesto 12). Nunca recibe un token ni un hash, y no
 * muestra cursos ni alumnos. Sin movimiento propio: no hay animaciones que atender para `useReducedMotion`.
 */
export function DocentesDelInstituto({
  institucionId,
  invitaciones,
  docentes,
}: {
  institucionId: number
  invitaciones: InvitacionDelInstitutoVista[]
  docentes: DocenteDelInstitutoVista[]
}) {
  const router = useRouter()
  const idDelTitulo = useId()
  const base = `/api/admin/instituciones/portal/${institucionId}/invitaciones`
  const g = T.gestion
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [fallo, setFallo] = useState(false)
  const [porRevocar, setPorRevocar] = useState<{ id: number; creada: string } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // CW7 · Con un link nuevo a la vista no se dice «No hay invitaciones sin usar», aunque la lista tarde en recargar.
  const [hayLinkNuevo, setHayLinkNuevo] = useState(false)

  async function revocar(id: number) {
    setOcupado(id)
    setFallo(false)
    try {
      const res = await fetch(`${base}/${id}`, { method: 'DELETE' })
      if (res.status === 404) {
        // Ya no existe (se usó o la revocó otra persona): se recarga la lista.
        router.refresh()
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      setAviso(g.pendientes.revocarDialogo.listo)
      setHayLinkNuevo(false)
      router.refresh()
    } catch {
      setFallo(true)
    } finally {
      setOcupado(null)
      setPorRevocar(null)
    }
  }

  return (
    <section aria-labelledby={idDelTitulo} className="space-y-6" data-docentes-del-instituto>
      <div className="space-y-3">
        <h2 id={idDelTitulo} className="titulo-m text-texto">{g.docentes.titulo}</h2>
        {docentes.length === 0 ? null : (
          <ul role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta" data-docentes-lista>
            {docentes.map((d, i) => (
              <li key={i} className="px-4 py-3">
                <span className="cuerpo-s font-semibold text-texto">
                  {d.nombre}
                  {d.esCoordinacion && <span className="nota ml-2 font-normal text-texto-suave">{g.docentes.coordinacion}</span>}
                </span>
                {d.cursos && !d.esCoordinacion && <LineaDeCursos cursos={d.cursos} />}
              </li>
            ))}
          </ul>
        )}
      </div>

      <InvitarDocente
        endpoint={base}
        idDelTitulo={`${idDelTitulo}-invitar`}
        alGenerar={() => {
          setHayLinkNuevo(true)
          router.refresh()
        }}
      />

      <div className="space-y-3" data-invitaciones-pendientes>
        <h3 className="cuerpo-l text-texto">{g.pendientes.titulo}</h3>
        <p className="cuerpo-s text-texto-suave">{g.pendientes.detalle}{invitaciones.length > 0 && ` ${g.pendientes.revocarAviso}`}</p>
        {invitaciones.length === 0 ? (
          hayLinkNuevo ? null : <p className="cuerpo-s text-texto-suave">{g.pendientes.vacio}</p>
        ) : (
          <ul role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
            {invitaciones.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-invitacion={inv.id}>
                <div className="space-y-0.5">
                  <p className="cuerpo-s font-semibold text-texto">{inv.vencida ? g.pendientes.vencida : g.pendientes.vigente}</p>
                  <p className="nota text-texto-suave">{g.pendientes.creada(inv.creada)}, {g.pendientes.vence(inv.vence)}.</p>
                </div>
                <Boton variante="secundario" disabled={ocupado !== null} onClick={() => setPorRevocar({ id: inv.id, creada: inv.creada })}>
                  {ocupado === inv.id ? g.pendientes.revocando : g.pendientes.revocar}
                </Boton>
              </li>
            ))}
          </ul>
        )}
        {fallo && <p role="alert" className="cuerpo-s text-texto">{g.pendientes.error}</p>}
      </div>

      <Anuncio texto={aviso} />
      <ConfirmarAccion
        abierto={porRevocar !== null}
        titulo={g.pendientes.revocarDialogo.titulo(porRevocar?.creada ?? '')}
        detalle={g.pendientes.revocarDialogo.detalle}
        textoConfirmar={g.pendientes.revocarDialogo.si}
        textoCancelar={g.pendientes.revocarDialogo.no}
        textoOcupado={g.pendientes.revocando}
        ocupado={ocupado !== null}
        alCancelar={() => setPorRevocar(null)}
        alConfirmar={() => porRevocar && void revocar(porRevocar.id)}
      />
    </section>
  )
}
