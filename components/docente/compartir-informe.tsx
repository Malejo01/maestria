'use client'

import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy, Share2 } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { linkDeWhatsApp } from '@/lib/compartir-tarea'
import { pedirJson } from '@/lib/pedir-json'
import { LARGO_MAXIMO_PROXIMOS_PASOS, nombreCorto, primerasPalabras } from '@/lib/informe-familia'
import { CONFIRMAR, INFORME_FAMILIA as T } from '@/lib/textos'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { fechaCortaAR, fechaLargaDeDiaAR, horaAR } from '@/lib/fecha-ar'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

interface LinkActivo {
  id: number
  venceEl: string
  vistoEl: string | null
  creadoEl?: string
  proximosPasos?: string
}

/** AO7 · El examen que va en el informe, tal como lo devuelve la lectura. */
interface ExamenDelInforme {
  fecha: string
  materia: string | null
}

const fechaLarga = fechaLargaDeDiaAR

const hora = (iso: string) => horaAR(iso)

const fecha = (iso: string) => fechaCortaAR(iso)

/**
 * Ronda V · V4 — "Compartir informe" en la ficha: los próximos pasos, el link
 * (se ve una sola vez), Copiar y WhatsApp sin número; abajo, los links activos
 * con "Revocar". Sin la 047, el botón no aparece.
 */
export function CompartirInforme({ userId, nombre }: { userId: string; nombre: string }) {
  const [disponible, setDisponible] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const [pasos, setPasos] = useState('')
  const [armando, setArmando] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const apagarAviso = useAvisoTemporal(2000)
  // BM2b: el link se ve una sola vez; si se cierra sin copiarlo ni mandarlo, se pide confirmación.
  const [aSalvo, setASalvo] = useState(false)
  // BM2k: se armó uno en esta sesión: el más nuevo de la lista lleva «recién armado».
  const [armoUno, setArmoUno] = useState(false)
  const [confirmandoCierre, setConfirmandoCierre] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activos, setActivos] = useState<LinkActivo[]>([])
  const [examen, setExamen] = useState<ExamenDelInforme | null>(null)
  const url = `/api/teacher/alumnos/${encodeURIComponent(userId)}/informes`
  // LS446 · Con el diálogo abierto, algo escrito en «próximos pasos» y el link todavía sin armar: cerrar la pestaña lo pierde.
  useCambiosSinGuardar(abierto && !link && !armando && pasos.trim() !== '')
  // AG5: dejar de compartir no se deshace (el link deja de abrir), así que primero se pregunta.
  const [porRevocar, setPorRevocar] = useState<number | null>(null)
  const [errorAlRevocar, setErrorAlRevocar] = useState<string | null>(null)
  // LS444 · Al terminar se avisa por voz: el foco vuelve a la lista, que es donde quedó el cambio.
  const [seRevoco, setSeRevoco] = useState(false)
  // El foco vuelve al botón que abrió la confirmación (o, si el link ya no está, a la lista).
  const disparadores = useRef(new Map<number, HTMLButtonElement>())
  const lista = useRef<HTMLElement>(null)
  const devolverFoco = useRef<number | 'lista' | null>(null)
  // LS359: un segundo clic en «Sí, dejar de compartir» no manda otro DELETE.
  const [revocando, setRevocando] = useState(false)
  useEffect(() => {
    if (porRevocar !== null || devolverFoco.current === null) return
    const destino = devolverFoco.current === 'lista' ? lista.current : (disparadores.current.get(devolverFoco.current) ?? lista.current)
    devolverFoco.current = null
    destino?.focus()
  }, [porRevocar, activos])
  const cancelarRevocar = (id: number) => {
    devolverFoco.current = id
    setPorRevocar(null)
  }

  const leer = useCallback(async (v?: Vigencia) => {
    const res = await pedirJson<{ disponible: boolean; links: LinkActivo[]; examen?: ExamenDelInforme | null }>(url)
    if ('error' in res || !sigueVigente(v)) return
    setDisponible(res.data.disponible)
    setActivos(res.data.links)
    setExamen(res.data.examen ?? null)
  }, [url])

  useCargaInicial(leer)

  if (!disponible) return null
  // El link más nuevo de la lista (por fecha de creación), para marcarlo.
  const masNuevo = activos.reduce<LinkActivo | null>((m, a) => (a.creadoEl && (!m || (m.creadoEl ?? '') < a.creadoEl) ? a : m), null)?.id

  async function armar(e: React.FormEvent) {
    e.preventDefault()
    setArmando(true)
    setError(null)
    const res = await pedirJson<{ link: string }>(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proximosPasos: pasos }),
    })
    setArmando(false)
    if ('error' in res) {
      setError(T.noSePudo)
      return
    }
    setLink(res.data.link)
    setArmoUno(true)
    setASalvo(false)
    setConfirmandoCierre(false)
    void leer()
  }

  async function copiar() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setASalvo(true)
      setConfirmandoCierre(false)
      setCopiado(true)
      apagarAviso(() => setCopiado(false))
    } catch {
      // Sin portapapeles: el link igual se ve.
    }
  }

  async function revocar(id: number) {
    if (revocando) return
    setRevocando(true)
    setErrorAlRevocar(null)
    setSeRevoco(false)
    const respuesta = await pedirJson(`/api/teacher/informes/${id}`, { method: 'DELETE' })
    setRevocando(false)
    devolverFoco.current = 'error' in respuesta ? id : 'lista'
    setPorRevocar(null)
    if ('error' in respuesta) setErrorAlRevocar(CONFIRMAR.revocarInforme.fallo)
    else setSeRevoco(true)
    void leer()
  }

  return (
    <>
      <Boton variante="secundario" className="shrink-0" onClick={() => setAbierto(true)}>
        <Share2 className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {T.compartir}
      </Boton>
      <Dialog
        open={abierto}
        onOpenChange={(v) => {
          // BM2b: con el link a la vista y sin copiar ni mandar, no se cierra de una: se pregunta.
          if (!v && link && !aSalvo) {
            setConfirmandoCierre(true)
            return
          }
          setAbierto(v)
          if (!v) {
            setLink(null)
            setPasos('')
            setConfirmandoCierre(false)
          }
        }}
      >
        <DialogContent
          className="max-w-lg"
          // Escape cierra sólo la confirmación, no todo el cuadro.
          onEscapeKeyDown={(e) => {
            if (confirmandoCierre) {
              e.preventDefault()
              setConfirmandoCierre(false)
              return
            }
            if (porRevocar !== null) {
              e.preventDefault()
              cancelarRevocar(porRevocar)
            }
          }}
        >
          <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalle}</DialogDescription>
          <Anuncio texto={seRevoco ? CONFIRMAR.revocarInforme.listo(nombreCorto(nombre)) : link ? T.listo : null} />
          {link ? (
            <div className="space-y-3" data-link-del-informe>
              <p className="cuerpo-s text-texto" aria-hidden="true">
                {T.listo}
              </p>
              <p className="nota break-all rounded-md bg-superficie-suave p-3 text-texto">{link}</p>
              <div className="flex flex-wrap gap-2">
                <Boton variante="secundario" onClick={copiar}>
                  {copiado ? <Check className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
                  {copiado ? T.copiado : T.copiar}
                </Boton>
                <Boton asChild variante="secundario">
                  <EnlaceExterno href={linkDeWhatsApp(T.mensaje(nombreCorto(nombre), link))} onClick={() => setASalvo(true)}>
                    {T.whatsapp}
                  </EnlaceExterno>
                </Boton>
              </div>
              {confirmandoCierre && (
                <div className="space-y-2 rounded-md border border-borde-fuerte bg-superficie-suave p-3" role="alert" data-confirmar-cierre>
                  <p className="cuerpo-s text-texto">{T.confirmarCierre.pregunta}</p>
                  <div className="flex flex-wrap gap-2">
                    <Boton onClick={copiar}>{T.confirmarCierre.copiar}</Boton>
                    <Boton
                      variante="secundario"
                      onClick={() => {
                        setAbierto(false)
                        setLink(null)
                        setPasos('')
                        setConfirmandoCierre(false)
                      }}
                    >
                      {T.confirmarCierre.cerrarIgual}
                    </Boton>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={armar} className="space-y-3">
              <label className="block space-y-1">
                <span className="cuerpo-s font-semibold text-texto">{T.proximosPasos}</span>
                <textarea autoComplete="off"
                  className="min-h-24 w-full rounded-md border border-borde-control bg-superficie-tarjeta p-3 cuerpo-s text-texto"
                  value={pasos}
                  maxLength={LARGO_MAXIMO_PROXIMOS_PASOS}
                  placeholder={T.proximosPasosAyuda}
                  onChange={(e) => setPasos(e.target.value)}
                />
                <ContadorDeCaracteres largo={pasos.length} max={LARGO_MAXIMO_PROXIMOS_PASOS} />
              </label>
              {/* AO7: de dónde sale el examen que lleva el informe. */}
              <p className="nota text-texto-suave" data-examen-del-informe>
                {examen ? (
                  T.enElInforme(examen.materia, fechaLarga(examen.fecha))
                ) : (
                  <>
                    {T.sinExamen}{' '}
                    <a href="#ficha-prepara" onClick={() => setAbierto(false)} className="inline-flex min-h-11 items-center font-semibold text-accion underline">
                      {T.cargarExamen}
                    </a>
                  </>
                )}
              </p>
              <Boton type="submit" disabled={armando}>
                {armando ? T.armando : T.armar}
              </Boton>
              {error && (
                <p className="cuerpo-s text-flojo" role="alert">
                  {error}
                </p>
              )}
            </form>
          )}
          <section ref={lista} tabIndex={-1} className="space-y-2 border-t border-borde pt-3 outline-none">
            <h3 className="cuerpo-s font-bold text-texto">{T.activos}</h3>
            {activos.length === 0 ? (
              <p className="nota text-texto-suave">{T.sinActivos}</p>
            ) : (
              <ul role="list" className="space-y-1">
                {activos.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="nota min-w-0 break-words text-texto-suave">
                      {a.creadoEl ? `${T.creadoEl(fecha(a.creadoEl), hora(a.creadoEl))} · ` : ''}
                      {armoUno && a.id === masNuevo ? `${T.recienArmado} · ` : ''}
                      {a.proximosPasos && primerasPalabras(a.proximosPasos) ? `«${primerasPalabras(a.proximosPasos)}» · ` : ''}
                      {T.venceEl(fecha(a.venceEl))} · {a.vistoEl ? T.visto : T.noVisto}
                    </span>
                    {porRevocar === a.id ? null : (
                      <button
                        type="button"
                        ref={(el) => {
                          if (el) disparadores.current.set(a.id, el)
                          else disparadores.current.delete(a.id)
                        }}
                        onClick={() => setPorRevocar(a.id)}
                        className="nota inline-flex min-h-11 items-center font-semibold text-accion hover:text-accion-hover"
                      >
                        {T.revocar}
                      </button>
                    )}
                    {porRevocar === a.id && (
                      <div role="alertdialog" aria-label={T.revocar} aria-describedby={`revocar-${a.id}-pregunta`} className="flex w-full flex-col gap-2 rounded-md border border-borde bg-superficie-suave p-3">
                        <p className="nota font-semibold text-texto">{CONFIRMAR.revocarInforme.titulo(nombreCorto(nombre))}</p>
                        <p id={`revocar-${a.id}-pregunta`} className="nota text-texto">{CONFIRMAR.revocarInforme.pregunta}</p>
                        <div className="flex flex-wrap gap-2">
                          <Boton variante="secundario" autoFocus onClick={() => cancelarRevocar(a.id)}>
                            {CONFIRMAR.revocarInforme.no}
                          </Boton>
                          <Boton variante="destructivo" disabled={revocando} aria-busy={revocando} onClick={() => void revocar(a.id)}>{CONFIRMAR.revocarInforme.si}</Boton>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {errorAlRevocar && (
              <p role="alert" className="nota text-flojo">
                {errorAlRevocar}
              </p>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </>
  )
}
