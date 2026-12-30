'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MandarElLinkDelCurso, useGruposDelCurso } from '@/components/docente/grupo-del-curso'
import { AccionesDelLink, useCursosAbiertos } from '@/components/docente/acciones-del-link'
import { AvisoSinLink } from '@/components/docente/aviso-sin-link'
import { cursoQueRecibe } from '@/lib/recibe-por-link'
import { DialogoDeLimite } from '@/components/docente/pantalla-de-limite'
import { armarVista, esArchivoDeExcel, leerLista, TOPE_POR_PEDIDO, type EstadoDeFila } from '@/lib/importar-alumnos'
import { CURSOS_GRATIS, MENSAJE_SOLO_PARTICULAR, type CuerpoDeBloqueo } from '@/lib/planes'
import { pedirJson } from '@/lib/pedir-json'
import { CURSO_POR_LINK, IMPORTAR_ALUMNOS as T, vocabularioDe, type Vocabulario } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { idDelError, propsDeError } from '@/lib/campo-con-error'

export interface GrupoParaImportar {
  id: number
  name: string
}

interface LecturaDelGrupo {
  existentes: string[]
  libres: number | null
  limite: CuerpoDeBloqueo | null
  /** LS1: qué tope frena, y el número si es el del curso. */
  frena?: 'curso' | 'plan' | null
  topeCurso?: number | null
}

interface Resultado {
  creados: number
  saltados: { nombre: string; motivo: string }[]
  /** LS18: si frenó el tope del curso (pasa en una carrera), se dice con su número. */
  frena?: 'curso' | 'plan' | null
  topeCurso?: number | null
}

const etiquetaDeEstado = (estado: EstadoDeFila, particular: boolean, v: Vocabulario) => {
  if (estado === 'sobre_el_tope') return T.estados.sobre_el_tope(TOPE_POR_PEDIDO)
  if (estado === 'ya_esta') return particular ? T.estados.ya_estaParticular : v(T.estados.ya_esta)
  return T.estados[estado]
}

/**
 * AP1 · Importar alumnos de una lista. Se pega o se sube un CSV, se ve una
 * vista previa (duplicados, filas vacías, cupo) y se crean de una vez como
 * invitaciones del grupo. Con varios grupos, se elige a cuál van. Si la lista
 * pasa el cupo, se dice antes y se ofrece el muro con evidencia (AA).
 */
const TOPE_DE_ARCHIVO = 1024 * 1024

export function ImportarAlumnos({
  grupoId,
  nombreDelGrupo,
  otrosGrupos = [],
  alImportar,
  particular = false,
  vocabulario: v = vocabularioDe(null),
}: {
  /** EQB19.1b · Docente particular: «la materia» en lugar de «el grupo». */
  particular?: boolean
  /** EQB19.1b · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
  grupoId: number
  nombreDelGrupo: string
  otrosGrupos?: GrupoParaImportar[]
  /** Cuántos se crearon, para releer el grupo. */
  alImportar: (resultado: { creados: number }) => void
}) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [destino, setDestino] = useState(grupoId)
  const [texto, setTexto] = useState('')
  const [archivo, setArchivo] = useState<string | null>(null)
  const [avisoDeArchivo, setAvisoDeArchivo] = useState<string | null>(null)
  const campoDelArchivo = useRef<HTMLInputElement>(null)
  const [lectura, setLectura] = useState<LecturaDelGrupo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  // AR0: después de pegar o subir, la página va suave a «Vista previa» (queda detrás del teclado y del pie si no).
  const previaRef = useRef<HTMLElement>(null)
  const verLaVista = useRef(false)
  const sinMovimiento = useReducedMotion()
  const [limiteAbierto, setLimiteAbierto] = useState<CuerpoDeBloqueo | null>(null)
  // EQB20.1: el 404 de la ruta es «ese grupo no es tuyo»; se dice según la modalidad.
  // EQB21.1: igual el 400 de id inválido y el 500 de lectura, reconocidos por su `codigo`. El resto, como llega.
  const noEsTuyo = particular ? T.errores.noEsTuyoParticular : v(T.errores.noEsTuyo)
  const grupoInvalido = particular ? T.errores.grupoParticular : v(T.errores.grupo)

  const grupos = useMemo(
    () => [{ id: grupoId, name: nombreDelGrupo }, ...otrosGrupos.filter((g) => g.id !== grupoId)],
    [grupoId, nombreDelGrupo, otrosGrupos],
  )
  const nombreDestino = grupos.find((g) => g.id === destino)?.name ?? nombreDelGrupo
  // L59 (K9): a un grupo de un curso del instituto no se cargan nombres (esa invitación casi no se puede usar).
  const esDelCurso = Boolean(useGruposDelCurso(abierto)?.grupos.includes(destino))
  // EQB20.2 · El plan no suma alumnos sueltos: no es falta de cupo. Llega en la lectura (`limite`) o en el 402 al importar,
  // del que `pedirJson` sólo deja el `error`: se compara con la misma constante que manda el servidor.
  const soloConLink = lectura?.limite?.plan?.motivo === 'solo_particular' || error === MENSAJE_SOLO_PARTICULAR

  useEffect(() => {
    if (!abierto) return
    let vigente = true
    void pedirJson<LecturaDelGrupo>(`/api/teacher/grupos/${destino}/importar`).then((r) => {
      if (!vigente) return
      if ('error' in r) {
        // '' = no se pudo leer: la vista pone su texto de la modalidad.
        setError(r.noEncontrado ? noEsTuyo : r.codigo === 'grupo_invalido' ? grupoInvalido : r.codigo === 'no_se_pudo_leer' ? '' : r.error || '')
        return
      }
      setError(null)
      setLectura({ existentes: r.data.existentes ?? [], libres: r.data.libres ?? null, limite: r.data.limite ?? null, frena: r.data.frena ?? null, topeCurso: r.data.topeCurso ?? null })
    })
    return () => {
      vigente = false
    }
  }, [abierto, destino, noEsTuyo, grupoInvalido])

  const lista = useMemo(() => leerLista(texto), [texto])
  const vista = useMemo(() => (lectura ? armarVista(lista.nombres, lectura.existentes, lectura.libres) : null), [lista, lectura])
  useEffect(() => {
    if (!verLaVista.current || !vista || vista.filas.length === 0) return
    verLaVista.current = false
    previaRef.current?.scrollIntoView?.({ block: 'start', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [vista, sinMovimiento])
  const excedeElCupo = Boolean(vista && lectura && lectura.libres !== null && vista.sinCupo.length > 0)

  // EQB27.1 · Curso en el plan gratis: lo que no entra es la carga por nombre; el curso entra completo por su link.
  const planDelLimite = lectura?.limite?.plan
  const porLink =
    excedeElCupo && planDelLimite?.motivo === 'sin_cupo' && planDelLimite.estado === 'gratis' && planDelLimite.modalidad === 'curso' && planDelLimite.tipo !== 'aula'
      ? planDelLimite
      : null
  const cursos = useCursosAbiertos(porLink !== null)
  const cursoDestino = cursos?.find((c) => c.id === destino)
  // EQB28.2 · Si el destino no recibe, no se copia su link: se dice cuál sí.
  const sinLink = porLink !== null && cursoDestino?.recibePorLink === false
  const codigoDelCurso = sinLink ? undefined : cursoDestino?.join_code
  const algunoSinLink = Boolean(cursos?.some((c) => c.recibePorLink === false))

  function reiniciar() {
    setTexto('')
    setArchivo(null)
    setAvisoDeArchivo(null)
    setLectura(null)
    setError(null)
    setResultado(null)
    setDestino(grupoId)
  }

  function abrirOCerrar(abre: boolean) {
    if (importando) return
    setAbierto(abre)
    if (!abre) reiniciar()
  }

  async function leerArchivo(archivoElegido: File | undefined) {
    if (!archivoElegido) return
    setAvisoDeArchivo(null)
    if (esArchivoDeExcel(archivoElegido.name)) {
      setArchivo(null)
      setAvisoDeArchivo(T.excel)
      campoDelArchivo.current?.focus()
      return
    }
    if (archivoElegido.size > TOPE_DE_ARCHIVO) {
      setArchivo(null)
      setAvisoDeArchivo(T.archivoGrande)
      campoDelArchivo.current?.focus()
      return
    }
    try {
      verLaVista.current = true
      setTexto(await archivoElegido.text())
      setArchivo(archivoElegido.name)
    } catch {
      setAvisoDeArchivo(T.archivoIlegible)
      campoDelArchivo.current?.focus()
    }
  }

  async function importar() {
    if (!vista || vista.entran.length === 0) return
    setImportando(true)
    setError(null)
    const r = await pedirJson<Resultado & { limite: CuerpoDeBloqueo | null }>(`/api/teacher/grupos/${destino}/importar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombres: vista.entran.map((f) => f.nombre) }),
    })
    setImportando(false)
    if ('error' in r) {
      setError(r.noEncontrado ? noEsTuyo : r.codigo === 'grupo_invalido' ? grupoInvalido : errorParaMostrar(r))
      return
    }
    setResultado({ creados: Number(r.data.creados ?? 0), saltados: r.data.saltados ?? [], frena: r.data.frena ?? null, topeCurso: r.data.topeCurso ?? null })
    alImportar({ creados: Number(r.data.creados ?? 0) })
  }

  const campo = 'cuerpo-s min-h-11 w-full min-w-0 rounded-md border border-borde-control bg-superficie-tarjeta px-2 text-texto'
  const selectorDeGrupo = grupos.length > 1 && (
          <label className="flex flex-col gap-1">
            <span className="nota font-semibold text-texto-suave">{particular ? T.grupoParticular : v(T.grupo)}</span>
            <select
              className={campo}
              value={destino}
              onChange={(e) => {
                setLectura(null)
                setDestino(Number(e.target.value))
              }}
            >
              {grupos.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        )

  return (
    <>
      <Boton variante="secundario" onClick={() => abrirOCerrar(true)}>
        {T.boton}
      </Boton>
      <Dialog open={abierto} onOpenChange={abrirOCerrar}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto overflow-x-hidden sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="break-words">{T.titulo(nombreDestino)}</DialogTitle>
            {esDelCurso ? (
              <DialogDescription asChild>
                <div>
                  <MandarElLinkDelCurso />
                </div>
              </DialogDescription>
            ) : (
              <DialogDescription>{soloConLink ? T.soloConLink : T.detalle}</DialogDescription>
            )}
          </DialogHeader>

          {/* LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el resultado entra adentro: una región que nace con el texto no se anuncia. */}
          <div role="status" className="empty:sr-only">
            {resultado && (
            <div className="flex flex-col gap-3">
              {resultado.creados === 0 && resultado.frena === 'curso' && resultado.topeCurso ? (
                <p className="cuerpo-s text-texto" data-curso-lleno>
                  {T.cupo.cursoLleno(resultado.topeCurso)}
                </p>
              ) : null}
              <p className="cuerpo font-bold text-texto">{T.resultado.creados(resultado.creados)}</p>
              {resultado.saltados.length > 0 && (
                <div>
                  <p className="cuerpo-s text-texto-suave">{T.resultado.saltados(resultado.saltados.length)}</p>
                  <ul className="cuerpo-s mt-1 max-h-40 list-disc overflow-auto pl-5 text-texto">
                    {resultado.saltados.map((s, i) => (
                      <li key={`${s.nombre}-${i}`}>
                        {s.nombre} <span className="nota text-texto-suave">· {etiquetaDeEstado(s.motivo as EstadoDeFila, particular, v)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <DialogFooter>
                <Boton onClick={() => abrirOCerrar(false)}>{T.cerrar}</Boton>
              </DialogFooter>
            </div>
            )}
          </div>
          {!resultado && (soloConLink || esDelCurso) && (
            <DialogFooter>
              <Boton onClick={() => abrirOCerrar(false)}>{T.cerrar}</Boton>
            </DialogFooter>
          )}
          {!resultado && !soloConLink && selectorDeGrupo}
          {!resultado && !soloConLink && !esDelCurso && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-lista`} className="nota font-semibold text-texto-suave">
                  {T.pegar.etiqueta}
                </label>
                <textarea autoComplete="off"
                  id={`${id}-lista`}
                  rows={5}
                  value={texto}
                  onPaste={() => {
                    verLaVista.current = true
                  }}
                  onChange={(e) => {
                    setTexto(e.target.value)
                    setArchivo(null)
                  }}
                  aria-describedby={`${id}-ayuda`}
                  placeholder={T.pegar.ejemplo}
                  className="cuerpo-s w-full min-w-0 rounded-md border border-borde-control bg-superficie-tarjeta p-3 text-texto placeholder:text-texto-suave"
                />
                <p id={`${id}-ayuda`} className="nota text-texto-suave">
                  {T.pegar.ayuda}
                </p>
                <details className="nota text-texto-suave">
                  <summary className="min-h-11 cursor-pointer py-2 font-semibold text-texto">{T.comoSeLee}</summary>
                  <p>{T.notaColumnas}</p>
                  <p className="mt-1">{T.notaPreparacion}</p>
                </details>
              </div>

              <div className="flex flex-col gap-1">
                <span id={`${id}-subir`} className="nota font-semibold text-texto-suave">
                  {T.subir}
                </span>
                {/* El selector nativo sale en inglés: el input se oculta y la etiqueta hace de botón (el foco se ve en la etiqueta). */}
                <input
                  ref={campoDelArchivo}
                  id={`${id}-archivo`}
                  type="file"
                  accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/plain"
                  onChange={(e) => {
                    void leerArchivo(e.target.files?.[0])
                    e.target.value = ''
                  }}
                  disabled={importando}
                  {...propsDeError(`${id}-archivo`, avisoDeArchivo, `${id}-subir`)}
                  className="peer sr-only"
                />
                <label
                  htmlFor={`${id}-archivo`}
                  className="cuerpo-s inline-flex min-h-11 w-fit cursor-pointer items-center rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto hover:border-texto peer-focus-visible:ring-2 peer-focus-visible:ring-foco peer-disabled:pointer-events-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                >
                  {T.subirBoton}
                </label>
                {archivo && <p className="nota text-texto-suave">{T.archivo(archivo)}</p>}
                {avisoDeArchivo && (
                  <p id={idDelError(`${id}-archivo`)} className="cuerpo-s text-texto" role="alert" data-aviso-archivo>
                    {avisoDeArchivo}
                  </p>
                )}
              </div>

              {!lectura && error === null && (
                <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
                  <Cargando /> {particular ? T.buscandoParticular : v(T.buscando)}
                </p>
              )}

              {vista && lectura && (
                <section ref={previaRef} aria-labelledby={`${id}-previa`} className="flex scroll-mt-4 flex-col gap-2">
                  <h3 id={`${id}-previa`} className="cuerpo font-bold text-texto">
                    {T.vistaPrevia}
                  </h3>
                  {vista.filas.length === 0 ? (
                    <p className="cuerpo-s text-texto-suave">{T.sinNombres}</p>
                  ) : (
                    <>
                      <p className="cuerpo-s font-semibold text-texto" data-resumen-titular>{T.resumen.crean(vista.entran.length)}</p>
                      {sinLink && (
                        <div role="alert" data-cupo>
                          <AvisoSinLink cursoQueRecibe={cursoQueRecibe(cursos ?? [])} vocabulario={v} conInvitados={(cursoDestino?.student_count ?? cursoDestino?.member_count ?? 0) > 0} alIr={() => abrirOCerrar(false)} />
                        </div>
                      )}
                      {porLink && !sinLink && (
                        <div className="rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3" role="alert" data-cupo data-por-link>
                          <p className="cuerpo font-bold text-texto">{CURSO_POR_LINK.titulo}</p>
                          <p className="cuerpo-s mt-1 text-texto">{CURSO_POR_LINK.texto(porLink.cupoGratis, porLink.alumnosPorCurso)}</p>
                          {cursos && cursos.length > CURSOS_GRATIS && (
                            <p className="cuerpo-s mt-1 text-texto">
                              {algunoSinLink ? CURSO_POR_LINK.unSoloCurso(cursoQueRecibe(cursos)) : CURSO_POR_LINK.unSoloCursoElPrimero}
                            </p>
                          )}
                          {(cursos === null || (cursos && !codigoDelCurso)) && <p className="cuerpo-s mt-1 text-texto">{CURSO_POR_LINK.noSeLeyo}</p>}
                        </div>
                      )}
                      {!porLink && excedeElCupo && lectura.libres !== null && (
                        <div className="rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3" role="alert" data-cupo>
                          <p className="cuerpo-s text-texto">
                            {lectura.frena === 'curso' && lectura.topeCurso
                              ? lectura.libres === 0
                                ? T.cupo.cursoLleno(lectura.topeCurso)
                                : T.cupo.cursoQuedan(lectura.topeCurso, lectura.libres)
                              : T.cupo.aviso(vista.entran.length, vista.entran.length + vista.sinCupo.length, lectura.libres)}
                          </p>
                          <p className="cuerpo-s mt-1 text-texto">
                            {T.cupo.faltan(vista.entran.length + vista.sinCupo.length, vista.sinCupo.length)}
                          </p>
                          {lectura.limite && (
                            <Boton variante="secundario" className="mt-2" onClick={() => setLimiteAbierto(lectura.limite)}>
                              {T.cupo.ver}
                            </Boton>
                          )}
                        </div>
                      )}

                      <ul role="list" className="cuerpo-s text-texto" data-resumen>
                        {vista.repetidos.length > 0 && <li>{T.resumen.repetidos(vista.repetidos.length)}</li>}
                        {vista.yaEstan.length > 0 && <li>{particular ? T.resumen.yaEstanParticular(vista.yaEstan.length) : v(T.resumen.yaEstan(vista.yaEstan.length))}</li>}
                        {lista.vacias > 0 && <li>{T.resumen.vacias(lista.vacias)}</li>}
                        {vista.sinCupo.length > 0 && <li>{T.resumen.sinCupo(vista.sinCupo.length)}</li>}
                      </ul>

                      <TablaConScroll etiqueta={T.tablaDescripcion} className="max-h-64 overflow-auto rounded-md border border-borde">
                        <table className="w-full border-separate border-spacing-0 cuerpo-s">
                          <caption className="sr-only">{T.tablaDescripcion}</caption>
                          <thead>
                            <tr>
                              <th scope="col" className="sticky top-0 border-b border-borde bg-superficie-tarjeta px-3 py-2 text-left font-semibold text-texto">
                                {T.columnas.nombre}
                              </th>
                              <th scope="col" className="sticky top-0 border-b border-borde bg-superficie-tarjeta px-3 py-2 text-left font-semibold text-texto">
                                {T.columnas.estado}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {vista.filas.map((f, i) => (
                              <tr key={`${f.nombre}-${i}`} data-estado={f.estado}>
                                <th scope="row" className="break-words border-b border-borde px-3 py-2 text-left font-normal text-texto">
                                  {f.nombre}
                                </th>
                                <td className={`border-b border-borde px-3 py-2 ${f.estado === 'nuevo' ? 'text-texto' : 'text-texto-suave'}`}>
                                  {etiquetaDeEstado(f.estado, particular, v)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </TablaConScroll>
                    </>
                  )}
                </section>
              )}

              {error !== null && (
                <p className="cuerpo-s text-flojo" role="alert">
                  {error || (particular ? T.noSePudoLeerElGrupoParticular : v(T.noSePudoLeerElGrupo))}
                </p>
              )}

              <DialogFooter className="sticky bottom-0 gap-2 bg-superficie-tarjeta pt-2">
                <Boton variante="secundario" disabled={importando} onClick={() => abrirOCerrar(false)}>
                  {T.cancelar}
                </Boton>
                {/* EQB27.1 · Sin lugar por nombre no queda nada que cargar: solo el link. */}
                {(!porLink || (vista?.entran.length ?? 0) > 0) && (
                  <Boton
                    variante={porLink ? 'secundario' : 'principal'}
                    className="h-auto min-h-11 whitespace-normal py-2"
                    disabled={importando || !vista || vista.entran.length === 0}
                    onClick={() => void importar()}
                  >
                    {importando ? T.importando : porLink ? CURSO_POR_LINK.soloPorNombre(vista?.entran.length ?? 0) : T.confirmar(vista?.entran.length ?? 0)}
                  </Boton>
                )}
                {porLink && codigoDelCurso && <AccionesDelLink key={codigoDelCurso} nombre={nombreDestino} codigo={codigoDelCurso} soloCopiar={{ etiqueta: CURSO_POR_LINK.copiar }} />}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      <DialogoDeLimite bloqueo={limiteAbierto} onCerrar={() => setLimiteAbierto(null)} />
    </>
  )
}
