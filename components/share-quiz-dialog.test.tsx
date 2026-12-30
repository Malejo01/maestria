// @vitest-environment jsdom
import { cuerpoDeBloqueo } from '@/lib/planes'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { ShareQuizDialog } from './share-quiz-dialog'
import type { TeacherQuiz } from '@/lib/types'
import { olvidarLecturas } from '@/lib/pedir-json'
import { useAppStore } from '@/lib/store'
import { COMPARTIR_TAREA, MANDAR_A_ALUMNOS, TAREA_PARA_VARIOS } from '@/lib/textos'
import { fechaParaMensaje } from '@/lib/compartir-tarea'
import { fechaCortaAR, horaAR } from '@/lib/fecha-ar'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ classrooms: [], alumnos: [] }), { status: 200 })))
})
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar el diálogo: se le da un turno para que corra antes del teardown (ver vitest.setup.ts).
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const tarea = (status: TeacherQuiz['status']) =>
  ({ id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status, selectedTopics: [], questions: [], questionCount: 0 }) as unknown as TeacherQuiz

describe('ShareQuizDialog · AC2: la compuerta', () => {
  it('con una tarea sin aprobar no deja mandar: lleva a «Revisá y aprobá»', async () => {
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('pending_share')} />) // LS136b: el montaje lee por la red; que termine dentro de act
    })
    expect(screen.getByText('Antes de mandarla, revisala')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Revisá y aprobá' }).getAttribute('href')).toBe('/teacher?seccion=tareas&revisar=9')
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
  })
  it('con una tarea aprobada (guardada), el diálogo de mandar de siempre, sin pedir la revisión otra vez', async () => {
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />) // LS136b: el montaje lee por la red; que termine dentro de act
    })
    expect(screen.queryByText('Antes de mandarla, revisala')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Mandar la tarea' })).toBeTruthy()
  })
})

/** LS212: el radio «Elegir alumnos» existe antes de que termine de leerse la lista y mientras tanto está deshabilitado; se espera a que se habilite antes del clic. */
const elegirAlumnos = async () => {
  const radio = (await screen.findByLabelText('Elegir alumnos')) as HTMLInputElement
  await waitFor(() => expect(radio.disabled).toBe(false))
  fireEvent.click(radio)
}

/** AS7b · «Mandar la tarea»: no se manda mientras carga el grupo, y el éxito nombra a quién llegó. */
describe('ShareQuizDialog · AS7b', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const ALUMNOS = [
    { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false },
    { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Hugo Paz', pendiente: false },
  ]
  let soltar: () => void
  beforeEach(() => {
    const espera = new Promise<void>((r) => (soltar = r))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) {
          await espera
          return json({ disponible: true, permitido: true, alumnos: ALUMNOS })
        }
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  })

  it('con la lista cargando, el botón de mandar está deshabilitado y lo explica', async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    // BM2j: sin plan que diga lo contrario es un curso: «curso», no «grupo».
    expect(await screen.findByText('Un momento, cargando tu curso.')).toBeTruthy()
    soltar()
    await waitFor(() => expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('a uno solo: el éxito dice su nombre y el mensaje saluda «Hola Ana,»', async () => {
    soltar()
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await elegirAlumnos()
    fireEvent.click(await screen.findByLabelText('Mandarle la tarea a Ana Pérez'))
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea a 1 alumno' }))
    expect(await screen.findByText('La tarea ya está en la cuenta de Ana Pérez.')).toBeTruthy()
    const mensaje = screen.getByLabelText('Mensaje para WhatsApp') as HTMLTextAreaElement
    expect(mensaje.value.startsWith('Hola Ana, te dejo')).toBe(true)
  })

  it('EQD7.2 · una tarea traída de Moodle sin temas: el mensaje dice la materia, no «Importadas»', async () => {
    soltar()
    const traida = { ...tarea('saved'), subjectName: 'Matemática', selectedTopics: [{ id: 'importada', name: 'Importadas' }] } as unknown as TeacherQuiz
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={traida} />)
    await elegirAlumnos()
    fireEvent.click(await screen.findByLabelText('Mandarle la tarea a Ana Pérez'))
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea a 1 alumno' }))
    const mensaje = (await screen.findByLabelText('Mensaje para WhatsApp')) as HTMLTextAreaElement
    expect(mensaje.value).not.toContain('Importadas')
    expect(mensaje.value).toContain('Matemática')
  })

  it('a tres: «Ana Pérez y 2 más»', async () => {
    soltar()
    ALUMNOS.push({ clave: 'u:u3', userId: 'u3', invitacionId: null, nombre: 'Cleo Díaz', pendiente: false })
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await elegirAlumnos()
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir a todos los que se ven' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea a 3 alumnos' }))
    expect(await screen.findByText('La tarea ya está en la cuenta de Ana Pérez y 2 más.')).toBeTruthy()
    ALUMNOS.pop()
  })
})

/** EQB20.2 (H3) · Si queda programada, la confirmación y el mensaje dicen desde cuándo la ve. */
describe('ShareQuizDialog · EQB20.2: tarea programada', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const ana = { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false }
  const beto = { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Beto Paz', pendiente: false }
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [ana, beto] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  })

  const DESDE = '2099-12-29T09:00'
  const dia = fechaCortaAR(new Date(DESDE))
  const hora = horaAR(new Date(DESDE))

  const programar = async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    fireEvent.click(await screen.findByRole('button', { name: COMPARTIR_TAREA.mandar.opciones.mostrar }))
    fireEvent.change(screen.getByLabelText(COMPARTIR_TAREA.mandar.desde), { target: { value: DESDE } })
  }
  const mandar = async (nombre: string) => {
    const boton = (await screen.findByRole('button', { name: nombre })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    fireEvent.click(boton)
    return (await screen.findByLabelText('Mensaje para WhatsApp')) as HTMLTextAreaElement
  }

  it('a todos: dice que todavía no la ven, y el mensaje desde cuándo se abre', async () => {
    await programar()
    const mensaje = await mandar('Mandar la tarea')
    expect(screen.getByText(COMPARTIR_TAREA.lista.programada.varios(dia, hora), { exact: false })).toBeTruthy()
    expect(screen.queryByText(/la ve en Mis tareas/)).toBeNull()
    expect(mensaje.value).toContain(COMPARTIR_TAREA.seAbre(fechaParaMensaje(new Date(DESDE)), hora))
  })

  it('a una: «quedó mandada a», sin decir que ya está', async () => {
    await programar()
    await elegirAlumnos()
    fireEvent.click(await screen.findByLabelText('Mandarle la tarea a Ana Pérez'))
    await mandar('Mandar la tarea a 1 alumno')
    expect(screen.getByRole('dialog', { name: MANDAR_A_ALUMNOS.ficha.hechoProgramada('Ana Pérez') })).toBeTruthy()
    expect(screen.getByText(COMPARTIR_TAREA.lista.programada.uno(dia, hora), { exact: false })).toBeTruthy()
  })
})

/** LS229c · Si el diálogo se abrió con datos viejos (la tarea ya figuraba aprobada) y el servidor dice que sigue sin aprobar. */
describe('ShareQuizDialog · LS229c: el servidor dice «sin aprobar»', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
        // Sólo el POST de asignar da 409: «onboarding/grupo» (que también es POST) tiene que dar 200 para que el diálogo prepare el grupo.
        if (init?.method === 'POST' && url.includes('/assignments')) return json({ error: 'Antes de mandarla, revisala y aprobala.', codigo: 'sin_aprobar' }, 409)
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  })

  it('pasa a «Antes de mandarla, revisala» con el enlace a «Revisá y aprobá», sin mostrar un error suelto', async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    fireEvent.click(boton)
    expect(await screen.findByText('Antes de mandarla, revisala')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Revisá y aprobá' }).getAttribute('href')).toBe('/teacher?seccion=tareas&revisar=9')
  })

  it('abrir → 409 sin aprobar → cerrar → volver a abrir: el aviso no vuelve', async () => {
    const props = { onOpenChange: () => {}, onExportMoodle: () => {}, quiz: tarea('saved') }
    const { rerender } = render(<ShareQuizDialog open {...props} />)
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    fireEvent.click(boton)
    expect(await screen.findByText('Antes de mandarla, revisala')).toBeTruthy()

    rerender(<ShareQuizDialog open={false} {...props} />)
    rerender(<ShareQuizDialog open {...props} />)
    expect(await screen.findByRole('button', { name: 'Mandar la tarea' })).toBeTruthy()
    expect(screen.queryByText('Antes de mandarla, revisala')).toBeNull()
  })
})

/**
 * Cada camino que abre el diálogo de mandar pasa por la compuerta de arriba
 * (está adentro del diálogo). Este test lista los que hay hoy: si aparece uno
 * nuevo, falla hasta que alguien mire si respeta «Revisá y aprobá».
 */
describe('AC2 · los caminos que abren el diálogo de mandar', () => {
  const RAIZ = join(__dirname, '..')
  const archivos: string[] = []
  const recorrer = (dir: string) => {
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre)
      if (statSync(ruta).isDirectory()) recorrer(ruta)
      else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) archivos.push(ruta)
    }
  }
  recorrer(join(RAIZ, 'app'))
  recorrer(join(RAIZ, 'components'))

  it('son estos, y todos usan el mismo ShareQuizDialog (con la compuerta)', () => {
    const conDialogo = archivos
      .filter((ruta) => /<ShareQuizDialog\b/.test(readFileSync(ruta, 'utf8')))
      .map((ruta) => ruta.slice(RAIZ.length + 1).split(String.fromCharCode(92)).join('/'))
      .sort()
    expect(conDialogo).toEqual([
      'components/docente/grupo/mandar-tarea-al-grupo.tsx', // una tarea guardada, desde la página del grupo
      'components/docente/grupo/tareas-del-grupo.tsx', // duplicar una tarea ya mandada a otro grupo
      'components/docente/mis-tareas.tsx', // «Mandar a mi grupo» y «Duplicar y mandar» (sin aprobar → revisión)
      'components/subject-content.tsx', // «Compartir» después de generar → revisión → «Aprobar y mandar»
    ])
  })
})

/** AS8 · I3: «Mandar la tarea» sin alumnos y con la modalidad particular. */
describe('ShareQuizDialog · AS8', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 0 }
  const montar = (alumnos: unknown[], modalidad: string | null) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: (alumnos as { nombre: string }[]).map((a) => ({ nombre: a.nombre, materias: [{ id: 3 }] })) })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad }, renovar: null })
        return json({ ok: true })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
  }

  it('sin miembros ni invitaciones: no hay «A quién» y el subtítulo explica el link', async () => {
    montar([], 'curso')
    expect(await screen.findByText('Este curso todavía no tiene alumnos. Te damos un link para que entren con su nombre.')).toBeTruthy()
    expect(screen.queryByText('A quién')).toBeNull()
    expect(screen.queryByLabelText('Elegir alumnos')).toBeNull()
    expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(false)
  })

  const ana = { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false }
  const beto = { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Beto Gómez', pendiente: false }

  it('BM2b · particular con UN alumno: no hay «A quién» y el subtítulo dice «tu materia»', async () => {
    montar([ana], 'particular')
    await waitFor(() => expect(screen.getByText(/Va para Ana\. Después te damos el link y un mensaje para pasarle\./)).toBeTruthy())
    await waitFor(() => expect(screen.queryByText(/Buscando a los alumnos/)).toBeNull())
    expect(screen.queryByText('A quién')).toBeNull()
    expect(screen.queryByText('Todo el grupo')).toBeNull()
  })

  it('BM2b · particular con varios alumnos: «A quién» con «Todos mis alumnos»', async () => {
    montar([ana, beto], 'particular')
    expect(await screen.findByText('A quién')).toBeTruthy()
    expect(screen.getByLabelText('Todos mis alumnos')).toBeTruthy()
    expect(screen.queryByText('Todo el grupo')).toBeNull()
  })

  it('BM2b · curso: «Todo el curso (N)» con la cantidad', async () => {
    montar([ana, beto], 'curso')
    expect(await screen.findByLabelText('Todo el curso (2)')).toBeTruthy()
  })

  it('AU6c · particular con un solo alumno: «La tarea ya está para Ana», «Link de Ana»', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [{ nombre: 'Ana Pérez', materias: [{ id: 3 }] }] })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad: 'particular' }, renovar: null })
        return json({ ok: true })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await waitFor(() => expect(screen.getByText(/Va para Ana\. Después te damos el link y un mensaje para pasarle\./)).toBeTruthy())
    await waitFor(() => expect(screen.queryByText(/Preparando el grupo/)).toBeNull())
    // LS209: el botón existe antes de que termine de leerse a quién va (queda deshabilitado, «Un momento, cargando…») y un
    // clic sobre un botón deshabilitado no hace nada: con la suite cargada el clic caía ahí y el éxito nunca aparecía.
    // Se espera a que esté habilitado, sin subir ningún plazo.
    await waitFor(() => expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea' }))
    expect(await screen.findByText('La tarea ya está para Ana.')).toBeTruthy()
    expect(screen.getByText('Link de Ana')).toBeTruthy()
    expect(screen.queryByText(/en el grupo/)).toBeNull()
  })

  it('EQB19.3b · un nombre largo sin espacios corta renglón en el título y no empuja la X', async () => {
    const largo = 'Maximiliano'.repeat(6)
    montar([{ clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: largo, pendiente: false }], 'particular')
    await waitFor(() => expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea' }))
    const titulo = await screen.findByRole('heading', { name: `La tarea ya está para ${largo}.` })
    expect(titulo.className).toContain('min-w-0')
    expect(titulo.className).toContain('break-words')
    expect(document.querySelector('[data-encabezado-de-mandar]')!.contains(screen.getAllByRole('button', { name: 'Cerrar' })[0])).toBe(true)
  })

  it('LS22 · sin alumnos no hay radios: el foco inicial va a «Mandar la tarea»', async () => {
    montar([], 'curso')
    await screen.findByText(/Este curso todavía no tiene alumnos/)
    const mandar = screen.getByRole('button', { name: 'Mandar la tarea' })
    await waitFor(() => expect(document.activeElement).toBe(mandar))
  })

  it('LS17 · cuando aparecen los radios, el foco inicial va al marcado y no a «Exportar a Moodle»', async () => {
    montar([ana, beto], 'curso')
    const radio = await screen.findByLabelText('Todo el curso (2)')
    await waitFor(() => expect(document.activeElement).toBe(radio))
  })

  it('en curso, «tu grupo de»', async () => {
    montar([{ clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false }], 'curso')
    expect(await screen.findByText(/Va para tu curso de M\./)).toBeTruthy()
    // BM2j: ni «grupo» en lo que sigue del diálogo.
    expect(screen.queryByText(/grupo/i)).toBeNull()
  })
})

/** LS9 · Cada apertura arranca limpia y prepara el grupo UNA vez. */
describe('ShareQuizDialog · LS9', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  function ConApertura({ llamadas }: { llamadas: string[] }) {
    const [open, setOpen] = useState(true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        llamadas.push(`${init?.method ?? 'GET'} ${url}`)
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
    return (
      <>
        <button type="button" onClick={() => setOpen((v) => !v)}>alternar</button>
        <ShareQuizDialog open={open} onOpenChange={setOpen} onExportMoodle={() => {}} quiz={tarea('saved')} />
      </>
    )
  }
  it('se prepara una sola vez por apertura, al reabrir una vez más, y abrir no escribe nada', async () => {
    const llamadas: string[] = []
    render(<ConApertura llamadas={llamadas} />)
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    await waitFor(() => expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(false))
    expect(llamadas.filter((l) => l === 'GET /api/teacher/classrooms')).toHaveLength(1)
    fireEvent.click(screen.getByText('alternar'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull())
    fireEvent.click(screen.getByText('alternar'))
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    await waitFor(() => expect(llamadas.filter((l) => l === 'GET /api/teacher/classrooms')).toHaveLength(2))
    expect(llamadas.filter((l) => l.startsWith('POST'))).toEqual([])
  })
})

/** LS412 · El error de «intentos» es del campo. */
describe('ShareQuizDialog · LS412: intentos inválidos', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  })

  it('un 0: el error queda junto al campo (aria-invalid + aria-describedby, que conserva la ayuda), el foco va a él y no se manda nada', async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Poner fechas o límite de intentos' }))
    const campo = (await screen.findByLabelText('Cuántas veces la pueden hacer')) as HTMLInputElement
    fireEvent.change(campo, { target: { value: '0' } })
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    campo.blur()
    fireEvent.click(boton)
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    const ids = (campo.getAttribute('aria-describedby') ?? '').split(' ')
    expect(ids.length).toBe(2)
    expect(document.getElementById(ids[1])?.textContent).toBe('Escribí un número entero, de 1 a 1000.')
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST' && String(init && (init as RequestInit).body).includes('maxAttempts'))).toBe(false)
    fireEvent.change(campo, { target: { value: '2' } })
    expect(campo.getAttribute('aria-invalid')).toBeNull()
  })
})

/** CE4 · Los atajos de fecha y el orden de «Hasta». */
describe('ShareQuizDialog · CE4: fechas', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T15:00:00Z') }) // lunes
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  })
  afterEach(() => vi.useRealTimers())

  it('«Hasta» va antes que «Desde» y los 4 atajos llenan la fecha límite a las 23:59', async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Poner fechas o límite de intentos' }))
    const hasta = (await screen.findByLabelText('Hasta')) as HTMLInputElement
    const desde = screen.getByLabelText('Desde')
    expect(hasta.compareDocumentPosition(desde) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // CE7b · Cada atajo dice su fecha, y los atajos van antes del campo en el DOM.
    const esperado: Record<string, [string, string]> = {
      'Hoy 14/12': ['Hoy', '2026-12-14T23:59'],
      'En 3 días 17/12': ['En 3 días', '2026-12-17T23:59'],
      'El viernes 18/12': ['El viernes', '2026-12-18T23:59'],
      'En una semana 21/12': ['En una semana', '2026-12-21T23:59'],
    }
    const primerAtajo = screen.getByRole('button', { name: 'Hoy 14/12' })
    expect(primerAtajo.compareDocumentPosition(hasta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const [nombre, [, valor]] of Object.entries(esperado)) {
      fireEvent.click(screen.getByRole('button', { name: nombre }))
      expect(hasta.value).toBe(valor)
      expect(screen.getByRole('button', { name: nombre }).getAttribute('aria-pressed')).toBe('true')
    }
  })
})

/** CE2 · Al mandar, el alumno de la ficha deja de arrastrarse. */
describe('ShareQuizDialog · CE2: el alumno pedido no queda pegado', () => {
  it('después de mandar, tareaParaAlumno vuelve a null y se avisa para limpiar la URL', async () => {
    const { useAppStore } = await import('@/lib/store')
    const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
    useAppStore.getState().setTareaParaAlumno({ userId: 'u1', nombre: 'Bruno', materiaId: 3 })
    const avisos = vi.fn()
    window.addEventListener('maestria:tarea-mandada', avisos)
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const boton = await screen.findByRole('button', { name: 'Mandar la tarea' })
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton)
    await waitFor(() => expect(useAppStore.getState().tareaParaAlumno).toBeNull())
    expect(avisos).toHaveBeenCalled()
    window.removeEventListener('maestria:tarea-mandada', avisos)
  })
})

/** CG6 · Avisar antes de volver a mandar la tarea a un grupo que ya la tiene (el servidor no cambia). */
describe('ShareQuizDialog · CG6: ya está en el grupo', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const OTRO = { id: 5, name: '3.º B', join_code: 'DEF', status: 'open', teacher_program_id: 3, member_count: 2 }
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO, OTRO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  })
  // 26/12/2026 02:59Z = 25/12/2026 23:59 en Argentina.
  const conMandadas = { ...tarea('saved'), mandadas: [{ classroomId: 4, grupo: '3.º A', hasta: '2026-12-26T02:59:00.000Z', desde: null, alumnos: null }] } as TeacherQuiz

  it('con el grupo que ya la tiene: dice el grupo y la fecha real en hora argentina de 24 h', async () => {
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={conMandadas} grupoInicial={4} />)
    })
    const aviso = await screen.findByText(/^Ya está en 3\.º A/)
    expect(aviso.textContent).toBe('Ya está en 3.º A (hasta el 25/12/26, 23:59). Si la mandás de nuevo no se duplica: cambian sus fechas y su máximo de intentos.')
  })

  it('con aviso: borde y ícono de aviso, el botón dice «Volver a mandar la tarea» y las fechas se abren solas', async () => {
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={conMandadas} grupoInicial={4} />)
    })
    const aviso = await screen.findByText(/^Ya está en 3\.º A/)
    const caja = aviso.closest('[data-ya-esta-en-el-grupo]')!
    expect(caja.className).toContain('border-flojo')
    expect(caja.querySelector('svg')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver a mandar la tarea' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Sin fechas ni límite' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('con otro grupo, o una tarea nunca mandada: sin aviso', async () => {
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={conMandadas} grupoInicial={5} />)
    })
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    expect(screen.queryByText(/^Ya está en/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Volver a mandar la tarea' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Poner fechas o límite de intentos' }).getAttribute('aria-expanded')).toBe('false')
    cleanup()
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={{ ...tarea('saved'), mandadas: [] } as TeacherQuiz} grupoInicial={4} />)
    })
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    expect(screen.queryByText(/^Ya está en/)).toBeNull()
  })
})

/** EQB2.1 · El 402 del cupo trae su texto: el diálogo lo muestra, no el genérico. L28: el grupo se crea al confirmar. */
const confirmar = async () => {
  const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  await waitFor(() => expect(boton.disabled).toBe(false))
  fireEvent.click(boton)
}
describe('ShareQuizDialog · EQB2.1: error del servidor al crear el grupo', () => {
  it('con un 402 que trae «error», muestra ese texto', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/teacher/onboarding/grupo'
          ? new Response(JSON.stringify({ error: 'Ya usaste todos los cursos de tu plan.' }), { status: 402 })
          : new Response(JSON.stringify({ classrooms: [], alumnos: [] }), { status: 200 }),
      ),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await confirmar()
    expect(await screen.findByText('Ya usaste todos los cursos de tu plan.')).toBeTruthy()
  })
  it('sin texto del servidor, el genérico', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/teacher/onboarding/grupo'
          ? new Response('boom', { status: 500 })
          : new Response(JSON.stringify({ classrooms: [], alumnos: [] }), { status: 200 }),
      ),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await confirmar()
    expect(await screen.findByText(/No pudimos mandarla/)).toBeTruthy()
  })
})

describe('ShareQuizDialog · EQB15.2 · «Mandar de nuevo» una programada', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const dentroDe = (dias: number) => {
    const d = new Date()
    d.setDate(d.getDate() + dias)
    d.setHours(8, 30, 0, 0)
    return d
  }
  const dos = (n: number) => String(n).padStart(2, '0')
  const local = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`
  const conMandada = (desde: Date | null, hasta: Date | null) =>
    ({ ...tarea('saved'), mandadas: [{ classroomId: 4, grupo: '3.º A', alumnos: null, desde: desde?.toISOString() ?? null, hasta: hasta?.toISOString() ?? null }] }) as TeacherQuiz
  const abrir = async (quiz: TeacherQuiz) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        new Response(JSON.stringify(url === '/api/teacher/classrooms' ? { classrooms: [GRUPO] } : url.includes('/destinatarios') ? { disponible: true, permitido: true, alumnos: [] } : url.endsWith('/assignments') ? { assignments: (quiz.mandadas ?? []).map((m) => ({ teacher_quiz_id: 9, max_attempts: null, opens_at: m.desde, due_at: m.hasta })) } : { alumnos: [] }), { status: 200 }),
      ),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
    return { desde: (await screen.findByLabelText('Desde')) as HTMLInputElement, hasta: screen.getByLabelText('Hasta') as HTMLInputElement }
  }

  it('precarga «Desde» y «Hasta» con lo vigente y no ofrece atajos anteriores a «Desde»', async () => {
    const [abre, cierra] = [dentroDe(5), dentroDe(12)]
    const campos = await abrir(conMandada(abre, cierra))
    expect(campos.desde.value).toBe(local(abre))
    expect(campos.hasta.value).toBe(local(cierra))
    expect(screen.queryByRole('button', { name: /^Hoy / })).toBeNull()
    expect(screen.queryByRole('button', { name: /^En 3 días / })).toBeNull()
    expect(screen.getByRole('button', { name: /^En una semana / })).toBeTruthy()
    // Si la docente borra «Desde», queda vacío y vuelven todos los atajos.
    fireEvent.change(campos.desde, { target: { value: '' } })
    expect(campos.desde.value).toBe('')
    expect(screen.getByRole('button', { name: /^Hoy / })).toBeTruthy()
  })

  it('una ya abierta trae sus fechas y reenviarla sin tocar nada no las cambia', async () => {
    const [abrio, cierra] = [dentroDe(-3), dentroDe(3)]
    // Con segundos: el campo no los muestra, pero sin tocarlo viaja el instante original.
    cierra.setSeconds(45)
    const campos = await abrir(conMandada(abrio, cierra))
    expect(campos.desde.value).toBe(local(abrio))
    expect(campos.hasta.value).toBe(local(cierra))
    expect(screen.getByRole('button', { name: /^Hoy / })).toBeTruthy()
    const boton = (await screen.findByRole('button', { name: 'Volver a mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    fireEvent.click(boton)
    await screen.findByLabelText('Mensaje para WhatsApp')
    const [, pedido] = vi.mocked(fetch).mock.calls.find(([u, init]) => String(u).endsWith('/assignments') && init?.method === 'POST')!
    expect(JSON.parse(String(pedido!.body))).toMatchObject({ opensAt: abrio.toISOString(), dueAt: cierra.toISOString() })
  })

  it('una ya abierta sin cierre deja «Hasta» vacío', async () => {
    const campos = await abrir(conMandada(null, null))
    expect(campos.desde.value).toBe('')
    expect(campos.hasta.value).toBe('')
  })
})

describe('ShareQuizDialog · EQB15.2 · decisión 20: «la materia» y «tus otros alumnos» para la particular', () => {
  const GRUPO = { id: 4, name: 'Matemática', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const ALUMNOS = [
    { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false },
    { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Hugo Paz', pendiente: false },
  ]
  const mandarAUna = async (modalidad: 'particular' | 'curso') => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad }, renovar: null })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: ALUMNOS })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await elegirAlumnos()
    fireEvent.click(await screen.findByLabelText('Mandarle la tarea a Ana Pérez'))
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea a 1 alumno' }))
    await screen.findByLabelText('Mensaje para WhatsApp')
  }

  it('particular', async () => {
    await mandarAUna('particular')
    expect(screen.getByLabelText('Link de la materia')).toBeTruthy()
    expect(screen.getByText('Solo la ven los que elegiste. Tus otros alumnos no la ven ni les cuenta en «Quién falta».')).toBeTruthy()
  })

  it('con cursos, como siempre', async () => {
    await mandarAUna('curso')
    expect(screen.getByLabelText('Link del curso')).toBeTruthy()
    expect(screen.getByText('Solo la ven los que elegiste. Los demás del curso no la ven ni les cuenta en «Quién falta».')).toBeTruthy()
  })
})

describe('ShareQuizDialog · EQB15.2 · reenviar no cambia «Cuántas veces la pueden hacer»', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const mandada = { ...tarea('saved'), mandadas: [{ classroomId: 4, grupo: '3.º A', alumnos: null, desde: null, hasta: null }] } as TeacherQuiz
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
  const abrir = (asignaciones: () => Response | Promise<Response>) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url.endsWith('/assignments') && !init?.method) return asignaciones()
        return json({ alumnos: [] })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={mandada} />)
  }
  const boton = async () => (await screen.findByRole('button', { name: 'Volver a mandar la tarea' })) as HTMLButtonElement
  const campo = () => screen.getByLabelText('Cuántas veces la pueden hacer') as HTMLInputElement
  const mandado = async () => {
    fireEvent.click(await boton())
    await screen.findByLabelText('Mensaje para WhatsApp')
    const [, pedido] = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'POST' && String(init.body).includes('teacherQuizId'))!
    return JSON.parse(String(pedido!.body)) as { maxAttempts: number | null }
  }
  const vigente = () => json({ assignments: [{ teacher_quiz_id: 8, max_attempts: 9 }, { teacher_quiz_id: 9, max_attempts: 2 }] })

  it('precarga el límite vigente y lo vuelve a mandar igual', async () => {
    abrir(vigente)
    await waitFor(() => expect(campo().value).toBe('2'))
    expect((await mandado()).maxAttempts).toBe(2)
  })

  it('mientras no se leyó, no deja mandar', async () => {
    let soltar: (r: Response) => void = () => {}
    abrir(() => new Promise<Response>((r) => (soltar = r)))
    expect((await screen.findByText('Un momento, viendo cómo la mandaste.')).getAttribute('role')).toBe('status')
    expect((await boton()).disabled).toBe(true)
    await act(async () => soltar(vigente()))
    await waitFor(async () => expect((await boton()).disabled).toBe(false))
  })

  it('si la lectura falla, avisa, no deja mandar a ciegas y se puede reintentar', async () => {
    let falla = true
    abrir(() => (falla ? json({ error: 'x' }, 500) : vigente()))
    const reintentar = await screen.findByRole('button', { name: 'Volver a leer' })
    expect((await boton()).disabled).toBe(true)
    expect(screen.getByText(/^No pudimos ver cuántas veces/).getAttribute('role')).toBe('status')
    falla = false
    reintentar.focus()
    fireEvent.click(reintentar)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sin fechas ni límite' }))
    await waitFor(() => expect(campo().value).toBe('2'))
    expect((await boton()).disabled).toBe(false)
  })

  it('si la lectura falla y la docente escribe el número, manda ese', async () => {
    abrir(() => json({ error: 'x' }, 500))
    await screen.findByRole('button', { name: 'Volver a leer' })
    fireEvent.change(campo(), { target: { value: '3' } })
    expect((await mandado()).maxAttempts).toBe(3)
  })
})

describe('ShareQuizDialog · EQB15.2 · las fechas vigentes y una tarea ya cerrada', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString()
  const en = (dias: number) => hace(-dias)
  const abrir = async (enLaLista: string | null, leidoHasta: string | null) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url.endsWith('/assignments') && !init?.method) return json({ assignments: [{ teacher_quiz_id: 9, max_attempts: null, opens_at: null, due_at: leidoHasta }] })
        return json({ alumnos: [] })
      }),
    )
    const quiz = { ...tarea('saved'), mandadas: [{ classroomId: 4, grupo: '3.º A', alumnos: null, desde: null, hasta: enLaLista }] } as TeacherQuiz
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
    return (await screen.findByRole('button', { name: 'Volver a mandar la tarea' })) as HTMLButtonElement
  }
  const AVISO = 'Ya cerró: elegí un nuevo «Hasta» para volver a mandarla.'
  const posts = () => vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'POST' && String(init.body).includes('teacherQuizId'))

  it('cerrada y sin tocar «Hasta»: no se manda; con un «Hasta» nuevo, sí', async () => {
    const boton = await abrir(hace(2), hace(2))
    expect((await screen.findByText(AVISO)).getAttribute('role')).toBe('status')
    expect(boton.disabled).toBe(true)
    fireEvent.click(boton)
    expect(posts()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: /^En una semana / }))
    await waitFor(() => expect(boton.disabled).toBe(false))
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('manda la fecha leída, no la de la lista (que puede estar vieja)', async () => {
    const nueva = en(6)
    const boton = await abrir(hace(2), nueva)
    await waitFor(() => expect(boton.disabled).toBe(false))
    expect(screen.queryByText(AVISO)).toBeNull()
    fireEvent.click(boton)
    await screen.findByLabelText('Mensaje para WhatsApp')
    expect(JSON.parse(String(posts()[0][1]!.body)).dueAt).toBe(nueva)
  })
})

/** EQB16.2 · Desde la página del grupo la lista viene sin `mandadas`: el diálogo averigua en el grupo elegido. */
describe('ShareQuizDialog · EQB16.2 · mandar desde la página del grupo', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString()
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
  const abrir = (asignaciones: () => Response, leerSiYaEsta = true) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url.endsWith('/assignments') && !init?.method) return asignaciones()
        return json({ alumnos: [] })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} grupoInicial={4} leerSiYaEsta={leerSiYaEsta} />)
  }
  const asignada = (opens_at: string | null, due_at: string | null, max_attempts: number | null) => () =>
    json({ assignments: [{ teacher_quiz_id: 9, opens_at, due_at, max_attempts }] })
  const posts = () => vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'POST' && String(init.body).includes('teacherQuizId'))
  it('al mandar, pone al día las «mandadas» de la lista aunque la tarea haya llegado sin ellas', async () => {
    useAppStore.setState({ teacherQuizzes: [{ ...tarea('saved'), mandadas: [] } as TeacherQuiz] })
    abrir(() => json({ assignments: [] }))
    fireEvent.click(await habilitado('Mandar la tarea'))
    await screen.findByLabelText('Mensaje para WhatsApp')
    expect(useAppStore.getState().teacherQuizzes[0].mandadas).toMatchObject([{ classroomId: 4, grupo: '3.º A' }])
    useAppStore.setState({ teacherQuizzes: [] })
  })

  const lecturas = () => vi.mocked(fetch).mock.calls.filter(([u, init]) => String(u).endsWith('/assignments') && !init?.method)
  const habilitado = async (nombre: string) => {
    const boton = (await screen.findByRole('button', { name: nombre })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    return boton
  }

  it('ya mandada con «Hasta» e intentos: avisa y reenviarla sin tocar nada manda lo mismo', async () => {
    const [abre, cierra] = [enDias(-3), enDias(4)]
    abrir(asignada(abre, cierra, 2))
    fireEvent.click(await habilitado('Volver a mandar la tarea'))
    await screen.findByLabelText('Mensaje para WhatsApp')
    expect(JSON.parse(String(posts()[0][1]!.body))).toMatchObject({ opensAt: abre, dueAt: cierra, maxAttempts: 2 })
  })

  it('ya cerrada: pide un nuevo «Hasta»', async () => {
    abrir(asignada(null, enDias(-2), null))
    expect(await screen.findByText('Ya cerró: elegí un nuevo «Hasta» para volver a mandarla.')).toBeTruthy()
    const boton = screen.getByRole('button', { name: 'Volver a mandar la tarea' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /^En una semana / }))
    await waitFor(() => expect(boton.disabled).toBe(false))
  })

  it('que no está en el grupo: se manda como nueva, con una sola lectura', async () => {
    abrir(() => json({ assignments: [{ teacher_quiz_id: 8, max_attempts: 1, opens_at: null, due_at: enDias(-2) }] }))
    fireEvent.click(await habilitado('Mandar la tarea'))
    await screen.findByLabelText('Mensaje para WhatsApp')
    expect(JSON.parse(String(posts()[0][1]!.body))).toMatchObject({ opensAt: null, dueAt: null, maxAttempts: null })
    expect(lecturas()).toHaveLength(1)
  })

  it('si la lectura falla no deja mandar, ni escribiendo los intentos (borraría las fechas), y se puede reintentar', async () => {
    let falla = true
    abrir(() => (falla ? json({ error: 'x' }, 500) : asignada(null, enDias(4), 2)()))
    const reintentar = await screen.findByRole('button', { name: 'Volver a leer' })
    expect(screen.getByText('No pudimos ver si ya la mandaste. Volvé a leerlo.').getAttribute('role')).toBe('status')
    fireEvent.click(screen.getByRole('button', { name: 'Poner fechas o límite de intentos' }))
    fireEvent.change(screen.getByLabelText('Cuántas veces la pueden hacer'), { target: { value: '3' } })
    expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(true)
    falla = false
    fireEvent.click(reintentar)
    await habilitado('Volver a mandar la tarea')
  })

  it('EQB17.4 · «Queda hasta las 23:59.» sólo con un «Hasta» a esa hora, y el pie queda al ras del borde', async () => {
    abrir(() => json({ assignments: [] }))
    await habilitado('Mandar la tarea')
    fireEvent.click(screen.getByRole('button', { name: 'Poner fechas o límite de intentos' }))
    const campo = screen.getByLabelText('Hasta') as HTMLInputElement
    const ayuda = () => screen.queryByText('Queda hasta las 23:59.')
    expect(ayuda()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^En una semana / }))
    expect(campo.value.endsWith('T23:59')).toBe(true)
    expect(ayuda()).toBeTruthy()
    fireEvent.change(campo, { target: { value: '2027-01-05T20:00' } })
    expect(ayuda()).toBeNull()
    expect(document.querySelector('[data-pie-de-mandar]')!.className).toContain('sticky -bottom-6')
  })

  it('EQB19.3 · el título y la X van juntos en un encabezado fijo arriba', async () => {
    abrir(() => json({ assignments: [] }))
    await habilitado('Mandar la tarea')
    const encabezado = document.querySelector('[data-encabezado-de-mandar]') as HTMLElement
    expect(encabezado.className).toContain('sticky -top-6')
    expect(encabezado.contains(screen.getByRole('heading', { level: 2 }))).toBe(true)
    expect(encabezado.contains(screen.getByRole('button', { name: 'Cerrar' }))).toBe(true)
    expect(screen.getAllByRole('button', { name: 'Cerrar' })).toHaveLength(1)
  })

  it('sin pedirlo (otros caminos), no lee las asignaciones', async () => {
    abrir(asignada(null, null, null), false)
    await habilitado('Mandar la tarea')
    expect(lecturas()).toHaveLength(0)
  })
})

/** EQB16.2 · Decisión 20: la particular no tiene «grupo» en ningún paso del diálogo. */
describe('ShareQuizDialog · EQB16.2 · decisión 20 en todos los pasos', () => {
  const GRUPO = { id: 4, name: 'Matemática', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const ALUMNOS = [
    { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false },
    { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Hugo Paz', pendiente: false },
  ]
  const recorrer = async (modalidad: 'particular' | 'curso', textos: { preparando: string; cargando: string; titulo: string; detalle: string }) => {
    olvidarLecturas()
    let soltarGrupos: () => void = () => {}
    let soltarAlumnos: () => void = () => {}
    const grupos = new Promise<void>((r) => (soltarGrupos = r))
    const lista = new Promise<void>((r) => (soltarAlumnos = r))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad }, renovar: null })
        if (url.includes('/destinatarios')) {
          await lista
          return json({ disponible: true, permitido: true, alumnos: ALUMNOS })
        }
        if (url === '/api/teacher/classrooms') {
          await grupos
          return json({ classrooms: [GRUPO] })
        }
        // Dos en la materia: ni «sin alumnos» (EQB23.2) ni el caso de uno solo (AU6c).
        if (url === '/api/teacher/alumnos') return json({ alumnos: ALUMNOS.map((a) => ({ ...a, materias: [{ id: 3 }] })) })
        return json({ ok: true })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    expect(await screen.findByText(textos.preparando)).toBeTruthy()
    await act(async () => soltarGrupos())
    expect(await screen.findByText(textos.cargando)).toBeTruthy()
    await act(async () => soltarAlumnos())
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    fireEvent.click(boton)
    expect(await screen.findByText(textos.titulo)).toBeTruthy()
    expect(screen.getByText(textos.detalle)).toBeTruthy()
  }

  it('particular', async () => {
    await recorrer('particular', {
      preparando: 'Preparando la materia…',
      cargando: 'Un momento, cargando tus alumnos.',
      titulo: 'La tarea ya está en la materia.',
      detalle: 'Pasales el link para que entren. Quien ya está en la materia la ve en Mis tareas.',
    })
  })

  it('con cursos, como siempre', async () => {
    await recorrer('curso', {
      preparando: 'Preparando el curso…',
      cargando: 'Un momento, cargando tu curso.',
      titulo: 'La tarea ya está en el curso.',
      detalle: 'Pasales el link para que entren. Quien ya está en el curso la ve en Mis tareas.',
    })
  })
})

/** EQB23.2 (H2) · Mandar sin ningún alumno: el diálogo lo dice y ofrece el alta. */
describe('ShareQuizDialog · EQB23.2: el éxito sin ningún alumno', () => {
  const GRUPO = { id: 4, name: 'Matemática', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 0 }
  const S = COMPARTIR_TAREA.lista.sinAlumnos

  const mandar = async (modalidad: 'particular' | 'curso', alumnos: unknown[] | null) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad }, renovar: null })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return alumnos ? json({ alumnos }) : json({}, 500)
        return json({ ok: true })
      }),
    )
    const cerrar = vi.fn()
    render(<ShareQuizDialog open onOpenChange={cerrar} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    await waitFor(() => expect(screen.queryByText(/Preparando/)).toBeNull())
    fireEvent.click(boton)
    await screen.findByText(COMPARTIR_TAREA.lista[modalidad === 'curso' ? 'recordatorioEnCurso' : 'recordatorio'])
    return cerrar
  }

  it('particular sin alumnos ni invitaciones: texto propio y «Agregar alumno»', async () => {
    const cerrar = await mandar('particular', [])
    expect(screen.getByText(S.detalle)).toBeTruthy()
    const enlace = screen.getByRole('link', { name: S.agregar })
    expect(enlace.getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=alumnos&agregar=1')
    fireEvent.click(enlace)
    expect(cerrar).toHaveBeenCalledWith(false)
  })

  it.each([
    ['con un alumno', 'particular' as const, [{ nombre: 'Ana Pérez', materias: [{ id: 3 }] }]],
    ['en curso', 'curso' as const, []],
    ['si no se pudo leer la lista', 'particular' as const, null],
  ])('%s: como siempre', async (_, modalidad, alumnos) => {
    await mandar(modalidad, alumnos)
    expect(screen.queryByText(S.detalle)).toBeNull()
    expect(screen.queryByRole('link', { name: S.agregar })).toBeNull()
  })
})

/** EQB18.1 · Los rechazos del servidor que dicen «grupo», en las palabras de la particular. */
describe('ShareQuizDialog · EQB18.1: errores al mandar', () => {
  const GRUPO = { id: 4, name: 'Matemática', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const E = MANDAR_A_ALUMNOS.errores

  const mandarConError = async (modalidad: 'particular' | 'curso', cuerpo: { error: string; codigo?: string }) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
        if (init?.method === 'POST' && url.includes('/assignments')) return json(cuerpo, 409)
        if (url === '/api/teacher/plan') return json({ plan: { modalidad }, renovar: null })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    await waitFor(() => expect(screen.queryByText(/Preparando/)).toBeNull())
    fireEvent.click(boton)
    return screen.findByRole('alert')
  }

  it.each([
    ['yaAsignada', E.yaAsignadaParticular],
    ['alumnoAjeno', E.alumnoAjenoParticular],
    ['yaCerro', E.yaCerroParticular],
  ])('particular, %s: la variante sin «grupo», elegida por código', async (codigo, esperado) => {
    const alerta = await mandarConError('particular', { error: 'Un texto nuevo del grupo.', codigo })
    await waitFor(() => expect(alerta.textContent).toBe(esperado))
  })

  it('particular, yaMandada al mandar a todos: sin «grupo»', async () => {
    const alerta = await mandarConError('particular', { error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' })
    await waitFor(() => expect(alerta.textContent).toBe(TAREA_PARA_VARIOS.yaMandadaParticular))
  })

  it('particular, servidor sin código: se reconoce el texto', async () => {
    const alerta = await mandarConError('particular', { error: E.yaAsignada })
    await waitFor(() => expect(alerta.textContent).toBe(E.yaAsignadaParticular))
  })

  it('con cursos: el texto del servidor', async () => {
    const alerta = await mandarConError('curso', { error: E.yaAsignada, codigo: 'yaAsignada' })
    expect(alerta.textContent).toBe(E.yaAsignada)
  })
})

/** EQB18.2b · Mandar «a todos» una tarea que hoy tiene un solo alumno: se avisa antes. */
describe('ShareQuizDialog · EQB18.2b: hoy la tiene un solo alumno', () => {
  const GRUPO = { id: 4, name: 'Matemática', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const ALUMNOS = [
    { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Ana Pérez', pendiente: false },
    { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Hugo Paz', pendiente: false },
  ]
  const C = COMPARTIR_TAREA.mandar

  const abrir = async (modalidad: 'particular' | 'curso', destinatario: Record<string, unknown>, extra: Partial<TeacherQuiz> = {}) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad }, renovar: null })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: ALUMNOS })
        if (url === '/api/teacher/classrooms/4/assignments') return json({ assignments: [{ teacher_quiz_id: 9, max_attempts: null, opens_at: null, due_at: null, ...destinatario }] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
    // `alumnos: 1` a propósito: el aviso no se decide por la lista, sino por lo leído de la asignación.
    const quiz = { ...tarea('saved'), mandadas: [{ classroomId: 4, grupo: 'Matemática', alumnos: 1, desde: null, hasta: null }], ...extra } as TeacherQuiz
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
    const boton = (await screen.findByRole('button', { name: C.volverAMandar })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    return boton
  }

  it.each([
    ['particular', { solo_user_id: 'u1' }, C.eraIndividualParticular],
    ['curso', { solo_invitacion_id: '12' }, 'Hoy la tiene un solo alumno. Al mandarla, la va a ver todo el curso.'],
  ] as const)('%s: se avisa junto al botón, y no al elegir alumnos', async (modalidad, destinatario, texto) => {
    const boton = await abrir(modalidad, destinatario)
    const aviso = await screen.findByText(texto)
    expect(boton.getAttribute('aria-describedby')).toContain(aviso.id)
    await elegirAlumnos()
    expect(screen.queryByText(texto)).toBeNull()
  })

  it.each([
    ['del grupo o lista', { solo_user_id: null, solo_invitacion_id: null }, {}],
    // El servidor no lo abre: no se promete que lo va a ver todo el grupo.
    ['un diagnóstico', { solo_user_id: 'u1' }, { tipo: 'diagnostico' as const }],
  ])('%s: sin aviso', async (_caso, destinatario, extra) => {
    await abrir('curso', destinatario, extra)
    await act(async () => {})
    expect(screen.queryByText(/Hoy la tiene un solo alumno/)).toBeNull()
  })
})

/** EQB26.2 (N2, N3) · Sin saber la modalidad no se nombra «grupo»; la particular con 0 o 1 alumno habla en singular. */
describe('ShareQuizDialog · EQB26.2', () => {
  const GRUPO = { id: 4, name: 'Matemática', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 0 }
  const C = COMPARTIR_TAREA.mandar

  it('mientras no llega el plan: «Preparando el envío…», sin «grupo» ni «materia»', async () => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    await act(async () => {
      render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    })
    expect(screen.getByText('Preparando el envío…')).toBeTruthy()
    expect(screen.queryByText(/Preparando (el grupo|la materia|el curso)/)).toBeNull()
  })

  it('el pedido de mandar: singular para la particular, plural con varios o con cursos', () => {
    expect(C.detalle('M', 'particular')).toBe('Va para tu materia M. Después te damos el link y un mensaje para pasarle.')
    expect(C.detalle('M', 'particular', null, true)).toBe('Va para tu materia M. Después te damos el link y un mensaje para pasarles.')
    expect(C.detalle('M', 'curso')).toBe('Va para tu grupo de M. Después te damos el link y un mensaje para pasarles.')
    expect(C.detalle('M', null)).toBe('Va para M. Después te damos el link y un mensaje para pasarles.')
  })

  it.each([
    ['ninguno', [], 'pasarle.'],
    ['dos', ['Ana Pérez', 'Beto Gómez'], 'pasarles.'],
  ])('particular con %s: el número del subtítulo', async (_, nombres, final) => {
    olvidarLecturas()
    // Con alumnos en la materia pero sin poder elegir (la lista de destinatarios no llega): se ve el subtítulo de siempre.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/plan') return json({ plan: { modalidad: 'particular' }, renovar: null })
        if (url.includes('/destinatarios')) return new Promise<Response>(() => {})
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: nombres.map((nombre) => ({ nombre, materias: [{ id: 3 }] })) })
        return json({ ok: true })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    await waitFor(() => expect(screen.queryByText(/Preparando/)).toBeNull())
    expect(screen.getByText(`Va para tu materia M. Después te damos el link y un mensaje para ${final}`)).toBeTruthy()
  })
})

/** EQB28.1 · Con dos cursos o más abiertos, la app no elige por la docente. */
describe('ShareQuizDialog · EQB28.1: elegir el curso', () => {
  const A = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  const B = { id: 5, name: '3.º B', join_code: 'DEF', status: 'open', teacher_program_id: 3, member_count: 0 }
  const montar = (grupos: unknown[], grupoInicial?: number) => {
    const f = vi.fn(async (url: string) => {
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
      if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
      if (url === '/api/teacher/classrooms') return json({ classrooms: grupos })
      if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
      return json({ ok: true })
    })
    vi.stubGlobal('fetch', f)
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} grupoInicial={grupoInicial} />)
    return f
  }
  const boton = async () => (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  const curso = (nombre: RegExp) => screen.getByRole('button', { name: nombre })

  it('2 cursos: ninguno elegido, «Mandar la tarea» deshabilitado con «Elegí el curso»; al elegir se habilita', async () => {
    montar([B, A])
    const mandar = await boton()
    expect(mandar.disabled).toBe(true)
    expect(screen.getByText('Elegí el curso')).toBeTruthy()
    expect(curso(/3\.º A/).getAttribute('aria-pressed')).toBe('false')
    expect(curso(/3\.º B/).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(curso(/3\.º A/))
    await waitFor(async () => expect((await boton()).disabled).toBe(false))
    expect(curso(/3\.º A/).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByText('Elegí el curso')).toBeNull()
  })

  it('EQB28.1b: la región viva está antes que el texto, y «Elegí el curso» queda asociado al selector', async () => {
    montar([B, A])
    const region = screen.getByRole('dialog').querySelector('[id$="-sin-grupo"]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await boton()
    expect(screen.getByText('Elegí el curso')).toBe(region)
    const selector = screen.getByRole('dialog').querySelector('fieldset') as HTMLElement
    expect(selector.getAttribute('aria-describedby')).toBe(region.id)
    fireEvent.click(curso(/3\.º A/))
    expect(selector.hasAttribute('aria-describedby')).toBe(false)
  })

  it('desde un curso, ese curso viene elegido', async () => {
    montar([B, A], 4)
    await waitFor(async () => expect((await boton()).disabled).toBe(false))
    expect(curso(/3\.º A/).getAttribute('aria-pressed')).toBe('true')
  })

  it('un curso de otra materia o cerrado no cuenta: con uno solo abierto, como antes', async () => {
    montar([A, { ...B, status: 'closed' }, { ...B, id: 6, teacher_program_id: 99 }])
    await waitFor(async () => expect((await boton()).disabled).toBe(false))
    expect(screen.queryByText('Elegí el curso')).toBeNull()
  })
})

/** EQB28.1b (verif. EQB27, N2) · El selector cuenta lo mismo que la página del curso: miembros más invitados. */
describe('ShareQuizDialog · EQB28.1b: cuántos alumnos dice cada curso', () => {
  it('suma los invitados; un curso con sólo invitados no figura vacío y sigue sin preselección', async () => {
    const base = { status: 'open', teacher_program_id: 3 }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/classrooms')
          return json({
            classrooms: [
              { ...base, id: 4, name: '3.º A', join_code: 'ABC', member_count: 1, student_count: 3 },
              { ...base, id: 5, name: '3.º B', join_code: 'DEF', member_count: 0, student_count: 2 },
            ],
          })
        return json({ alumnos: [] })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const a = await screen.findByRole('button', { name: /3\.º A/ })
    const b = screen.getByRole('button', { name: /3\.º B/ })
    expect(a.textContent).toContain('3 alumnos')
    expect(b.textContent).toContain('2 alumnos')
    expect(a.getAttribute('aria-pressed')).toBe('false')
    expect(b.getAttribute('aria-pressed')).toBe('false')
    expect((screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

/** EQB28.2b · Mandar a un curso vacío que no recibe por link (plan gratis). */
describe('ShareQuizDialog · el curso que no recibe por link', () => {
  const base = { status: 'open', teacher_program_id: 3, member_count: 0 }
  const AVISO = 'Con el plan gratis, el link recibe alumnos en un solo curso: 3.º A. Para sumar este curso, mirá los planes.'
  const simular = (student_count: number) => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        // El que recibe es de otra materia: igual se nombra.
        if (url === '/api/teacher/classrooms')
          return json({
            classrooms: [
              { ...base, id: 5, name: '3.º B', join_code: 'DEF456', student_count, recibePorLink: false },
              { ...base, id: 4, name: '3.º A', join_code: 'ABC234', teacher_program_id: 8, student_count: 3, recibePorLink: true },
            ],
          })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ ok: true })
      }),
    )
  }
  const abrir = async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    return boton
  }

  it('vacío: antes de mandar no promete el link; muestra el aviso y «Ver los planes»', async () => {
    simular(0)
    const boton = await abrir()
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver los planes' }).getAttribute('href')).toBe('/precios')
    expect(screen.getByText('Este curso todavía no tiene alumnos.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/te damos (el|un) link/i)
    // LS22 · El foco sigue yendo a «Mandar la tarea».
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('vacío: después de mandar no hay link, ni «Copiar el link», ni mensaje con el link', async () => {
    simular(0)
    fireEvent.click(await abrir())
    expect(await screen.findByRole('dialog', { name: 'La tarea ya está en el curso.' })).toBeTruthy()
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Copiar el link' })).toBeNull()
    expect(screen.queryByLabelText('Mensaje para WhatsApp')).toBeNull()
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull()
    expect(screen.queryByDisplayValue(/\/aula\//)).toBeNull()
    expect(document.body.textContent).not.toMatch(/Pasales el link|DEF456/)
  })

  it('con cargados por nombre, el link y el mensaje quedan', async () => {
    simular(2)
    fireEvent.click(await abrir())
    expect(await screen.findByRole('button', { name: 'Copiar el link' })).toBeTruthy()
    expect((screen.getByLabelText('Mensaje para WhatsApp') as HTMLTextAreaElement).value).toContain('/aula/DEF456')
    expect(screen.queryByText(AVISO)).toBeNull()
  })
})

/** EQB28.2c · Con dos cursos, el aviso llega al elegir: después del selector y en una región que ya estaba. */
describe('ShareQuizDialog · elegir el curso que no recibe', () => {
  it('lo anuncia la región status montada antes de elegir, sin mover el foco', async () => {
    const base = { status: 'open', teacher_program_id: 3, member_count: 0 }
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms')
          return json({
            classrooms: [
              { ...base, id: 4, name: '3.º A', join_code: 'ABC234', student_count: 3, recibePorLink: true },
              { ...base, id: 5, name: '3.º B', join_code: 'DEF456', student_count: 0, recibePorLink: false },
            ],
          })
        return json({ alumnos: [] })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    const elegir = await screen.findByRole('button', { name: /3\.º B/ })
    const region = document.querySelector('[data-aviso-del-link]')!
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    elegir.focus()
    fireEvent.click(elegir)
    await waitFor(() => expect(region.textContent).toContain('en un solo curso: 3.º A.'))
    expect(elegir.closest('fieldset')!.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(elegir))
  })
})

describe('ShareQuizDialog · EQC12.1: un «Hasta» que ya pasó', () => {
  const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T15:00:00Z') })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
        if (url === '/api/teacher/alumnos') return json({ alumnos: [] })
        return json({ assignments: [] })
      }),
    )
  })
  afterEach(() => vi.useRealTimers())

  it('lo dice, apaga el botón y no manda nada', async () => {
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Poner fechas o límite de intentos' }))
    const hasta = (await screen.findByLabelText('Hasta')) as HTMLInputElement
    const mandar = screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement
    await waitFor(() => expect(mandar.disabled).toBe(false))
    fireEvent.change(hasta, { target: { value: '0202-12-20T23:59' } })
    expect(screen.queryByText('Esa fecha ya pasó. Elegí una de ahora en adelante.')).toBeNull()
    expect(mandar.disabled).toBe(true)
    fireEvent.change(hasta, { target: { value: '2026-12-13T23:59' } })
    expect(screen.getAllByText('Esa fecha ya pasó. Elegí una de ahora en adelante.').length).toBeGreaterThan(0)
    expect(mandar.disabled).toBe(true)
    expect(hasta.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(hasta, { target: { value: '2026-12-15T23:59' } })
    expect(screen.queryByText('Esa fecha ya pasó. Elegí una de ahora en adelante.')).toBeNull()
    expect(mandar.disabled).toBe(false)
  })
})

/** L28 (C447) · Abrir no escribe: el grupo nace al confirmar. Con curso del instituto, se dice adónde no llega. */
describe('ShareQuizDialog · L28', () => {
  const GRUPO = { id: 4, name: 'M', join_code: 'ABC234', status: 'open', teacher_program_id: 3, member_count: 0 }
  const OTRO = { id: 8, name: '3.º A', join_code: 'XYZ789', status: 'open', teacher_program_id: 8, member_count: 3, student_count: 3, recibePorLink: true }
  const SIN_LINK = 'Con el plan gratis, el link recibe alumnos en un solo curso: 3.º A. Para sumar este curso, mirá los planes.'
  const AVISO = /No les llega a los alumnos de tu curso del instituto/
  const simular = ({ curso = false, miembros = 0, invitados = 0, sinId = false, existe = false, fallaAsignar = false, delGet = {} as object, fallaRelectura = false, fallaElGet = false, fallanLosGrupos = false, materias = [] as number[] } = {}) => {
    olvidarLecturas()
    let creado = existe
    const llamadas: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const metodo = init?.method ?? 'GET'
        llamadas.push(`${metodo} ${url}`)
        const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
        if (url.startsWith('/api/teacher/onboarding/grupo')) {
          if (metodo === 'GET') return fallaElGet ? json({}, 500) : json({ cursoDelInstituto: curso, ...delGet })
          creado = true
          return json({ grupo: { id: 4, nombre: 'M', codigo: 'ABC234' } })
        }
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url.includes('/assignments')) return fallaAsignar ? json({ error: 'No se pudo asignar.' }, 500) : json({ ok: true, ...(curso && !sinId ? { assignment: { id: 55 } } : {}) })
        if (url === '/api/teacher/classrooms') {
          if (fallanLosGrupos) return json({}, 500)
          if (creado && !existe && fallaRelectura) return json({}, 500)
          return json({ classrooms: creado ? [{ ...GRUPO, member_count: miembros, student_count: miembros + invitados }, OTRO] : [OTRO] })
        }
        if (url === '/api/teacher/grupos-del-curso') return json({ codigos: curso ? [GRUPO.join_code] : [], materias })
        if (url.includes('/assignments') === false && url.startsWith('/api/teacher/grupos')) return json({})
        return json({ alumnos: [] })
      }),
    )
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea('saved')} />)
    return llamadas
  }
  const boton = async () => {
    const b = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(b.disabled).toBe(false))
    return b
  }
  const escrituras = (llamadas: string[]) => llamadas.filter((l) => l.startsWith('POST'))

  it('abrir no hace ningún POST; «Mandar» crea el grupo y manda, en ese orden, con el link del grupo nuevo', async () => {
    const llamadas = simular()
    const b = await boton()
    expect(escrituras(llamadas)).toEqual([])
    expect(screen.getByText('Este curso todavía no tiene alumnos. Te damos un link para que entren con su nombre.')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(b))
    fireEvent.click(b)
    expect(((await screen.findByLabelText('Mensaje para WhatsApp')) as HTMLTextAreaElement).value).toContain('/aula/ABC234')
    expect(escrituras(llamadas)).toEqual(['POST /api/teacher/onboarding/grupo', 'POST /api/teacher/classrooms/4/assignments'])
  })

  it('si falla al asignar, el grupo ya creado queda y el reintento no crea otro', async () => {
    const llamadas = simular({ fallaAsignar: true })
    fireEvent.click(await boton())
    expect(await screen.findByText('No se pudo asignar.')).toBeTruthy()
    fireEvent.click(await boton())
    await waitFor(() => expect(escrituras(llamadas).filter((l) => l.includes('/assignments'))).toHaveLength(2))
    expect(escrituras(llamadas).filter((l) => l.includes('onboarding/grupo'))).toHaveLength(1)
  })

  const AVISO_SIN_LINK = 'No les llega a los alumnos de tu curso del instituto. Podés exportarla a Moodle o imprimirla.'

  // ux74 (L63) · Ese grupo frena a quien no vino por el link del curso (K9) y las tareas no llegan al curso: no se ofrece mandar.
  it.each([
    ['sin grupo', {}],
    ['con un grupo sin nadie ya creado', { existe: true }],
    ['con el plan gratis', { delGet: { recibePorLink: false } }],
    ['con el plan frenando', { delGet: { bloqueo: 'Ya usaste todos los cursos de tu plan.' } }],
  ])('con curso del instituto, %s: dice que no le llega, con Moodle e imprimir, sin mandar ni crear grupo', async (_, extra) => {
    const llamadas = simular({ curso: true, ...extra })
    expect(await screen.findByText(AVISO_SIN_LINK)).toBeTruthy()
    expect(llamadas).toContain('GET /api/teacher/onboarding/grupo?teacherProgramId=3')
    expect(screen.getByRole('dialog', { name: 'Imprimir o exportar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Moodle/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Imprimir para los alumnos' }).getAttribute('href')).toMatch(/^\/teacher\/tareas\/\d+\/imprimir-una$/)
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    expect(screen.queryByRole('button', { name: /fechas/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/Va para|otro link|Te damos (el|un) link|Pasales el link/)
    expect(escrituras(llamadas)).toEqual([])
  })

  it('con curso del instituto y un grupo con alumnos: se manda a ese grupo, y dice a cuál y que no es el curso del instituto', async () => {
    const llamadas = simular({ curso: true, existe: true, miembros: 2 })
    const b = await boton()
    expect(screen.getByText('Va a M (2 alumnos), no a los de tu curso del instituto.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Imprimir para los alumnos' })).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Mandar la tarea' })).toBeTruthy()
    fireEvent.click(b)
    expect(await screen.findByRole('dialog', { name: 'La tarea ya está en M.' })).toBeTruthy()
    expect(screen.getByText('Pasales el link: entran con la cuenta con la que ya están adentro.')).toBeTruthy()
    const mensaje = (screen.getByLabelText('Mensaje para WhatsApp') as HTMLTextAreaElement).value
    expect(mensaje).toContain('/aulas?tarea=')
    expect(mensaje).toContain('Entrá con la cuenta de siempre.')
    expect(document.body.textContent).not.toMatch(/se sumaron al curso|en el curso\./)
    expect(escrituras(llamadas)).toEqual(['POST /api/teacher/classrooms/4/assignments'])
  })

  it('el número del texto es el mismo del selector: cuenta también a los invitados', async () => {
    simular({ curso: true, existe: true, miembros: 2, invitados: 1 })
    await boton()
    expect(screen.getByText('Va a M (3 alumnos), no a los de tu curso del instituto.')).toBeTruthy()
  })

  it('a una sola persona, el texto de después va en singular', async () => {
    simular({ curso: true, existe: true, miembros: 1 })
    fireEvent.click(await boton())
    expect(await screen.findByText('Pasale el link: entra con la cuenta con la que ya está adentro.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Pasales/)
  })

  it('sin el id de la tarea no manda a buscar el link del curso: dice lo de la materia del instituto', async () => {
    simular({ curso: true, existe: true, miembros: 2, sinId: true })
    fireEvent.click(await boton())
    expect(await screen.findByRole('dialog', { name: 'La tarea ya está en M.' })).toBeTruthy()
    expect(screen.getByText(AVISO_SIN_LINK)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/link del curso|Pasales?/)
  })

  it.each([
    ['falla el GET del grupo y los cursos dicen que es del instituto', { fallaElGet: true, materias: [3] }],
    ['falla la lectura de los grupos en una materia del instituto', { curso: true, fallanLosGrupos: true }],
    ['fallan los grupos y solo los cursos lo saben', { materias: [3], fallanLosGrupos: true }],
  ])('ux79 · %s: queda en «Imprimir o exportar», sin mandar', async (_n, opciones) => {
    const llamadas = simular(opciones)
    expect(await screen.findByText(AVISO_SIN_LINK)).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Imprimir o exportar' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Imprimir para los alumnos' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(escrituras(llamadas)).toEqual([])
  })

  it('el límite del plan al abrir no tapa imprimir ni exportar', async () => {
    const limite = cuerpoDeBloqueo({ estado: 'vencido', tipo: 'particular', nivel: 1, alumnos: 3, cupo: 2, cupoGratis: 2, cuestionarios: null, topeCuestionarios: 10 } as never, 'vencido', {})
    simular({ existe: true, delGet: { bloqueo: limite.error, limite } })
    expect(await screen.findByRole('dialog', { name: 'Tu plan venció' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Imprimir para los alumnos' }).getAttribute('href')).toMatch(/imprimir-una$/)
    expect(screen.getByRole('button', { name: /Moodle/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
  })

  it('sin curso del instituto, como siempre', async () => {
    simular({ existe: true })
    await boton()
    expect(screen.queryByText(AVISO)).toBeNull()
  })
  it('plan gratis con otro curso que recibe: antes de confirmar avisa y no promete un link', async () => {
    const llamadas = simular({ delGet: { recibePorLink: false } })
    await boton()
    expect(screen.getByText(SIN_LINK)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver los planes' }).getAttribute('href')).toBe('/precios')
    expect(screen.getByText('Este curso todavía no tiene alumnos.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/te damos (el|un) link/i)
    expect(escrituras(llamadas)).toEqual([])
  })

  it('si falla la relectura después de crear, el grupo de reserva tampoco muestra el link', async () => {
    simular({ delGet: { recibePorLink: false }, fallaRelectura: true })
    fireEvent.click(await boton())
    expect(await screen.findByRole('dialog', { name: 'La tarea ya está en el curso.' })).toBeTruthy()
    expect(screen.getByText(SIN_LINK)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Copiar el link' })).toBeNull()
    expect(screen.queryByDisplayValue(/\/aula\//)).toBeNull()
  })

  it('cupo lleno: el texto se ve antes de confirmar, sin botón de mandar ni escrituras', async () => {
    const llamadas = simular({ delGet: { bloqueo: 'Ya usaste todos los cursos de tu plan.' } })
    expect(await screen.findByText('Ya usaste todos los cursos de tu plan.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    expect(screen.getByRole('button', { name: /Moodle/ })).toBeTruthy()
    expect(escrituras(llamadas)).toEqual([])
  })
})

