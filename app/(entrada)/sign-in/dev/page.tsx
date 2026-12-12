import Link from 'next/link'
import { notFound } from 'next/navigation'
import { sql } from '@/lib/db'
import { devLoginHabilitado } from '@/lib/dev-login'
import { TarjetaEntrada, TituloEntrada, BajadaEntrada } from '@/components/entrada/tarjeta-entrada'
import { EntrarComo } from './entrar-como'
import { limiteDelFiltro, rolDelFiltro, ROLES, textoDeConteo } from './filtro-de-roles'
import { ETIQUETAS_ACCESIBLES, TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.ingresar }

export const dynamic = 'force-dynamic'

/**
 * Ingreso de desarrollo. Fuera de `next dev` contra staging, esta página no
 * existe: responde 404 antes de tocar nada. Los candados están en
 * lib/dev-login.ts; el proveedor de Auth.js los vuelve a evaluar al entrar,
 * así que esta página no es la que protege — sólo evita mostrar un formulario
 * que no funcionaría.
 *
 * Los textos van acá y no en lib/textos.ts a propósito: no es interfaz del
 * producto y ningún usuario la ve.
 */
export default async function IngresoDeDesarrolloPage({ searchParams }: { searchParams: Promise<{ rol?: string | string[] }> }) {
  if (!(await devLoginHabilitado())) notFound()

  // `?rol=docente|alumno|sin-rol` muestra sólo ese rol (hasta 60); sin filtro, 25 de cada uno.
  const rol = rolDelFiltro((await searchParams).rol)
  const limite = limiteDelFiltro(rol)

  const usuarios = (await sql`
    WITH base AS (
      SELECT u.id, u.name, u.role,
             (SELECT COUNT(*)::int FROM teacher_programs p WHERE p.user_id = u.id AND p.status = 'active') AS materias,
             (SELECT COUNT(*)::int FROM classroom_members m WHERE m.user_id = u.id AND m.status = 'active') AS grupos
      FROM users u
      WHERE u.is_guest = false AND u.email IS NOT NULL
        AND (${rol}::text IS NULL OR COALESCE(u.role, 'sin rol') = ${rol})
    ), numerada AS (
      SELECT base.*,
             ROW_NUMBER() OVER (PARTITION BY COALESCE(role, 'sin rol') ORDER BY materias DESC, grupos DESC, id) AS n,
             COUNT(*) OVER () AS total
      FROM base
    )
    SELECT id, name, role, materias, grupos, total::int AS total
    FROM numerada
    WHERE n <= ${limite}
    ORDER BY (role = 'DOCENTE') DESC, materias DESC, grupos DESC, id
  `) as { id: string; name: string | null; role: string | null; materias: number; grupos: number; total: number }[]

  const total = usuarios[0]?.total ?? 0

  return (
    <TarjetaEntrada>
      <TituloEntrada>Ingreso de desarrollo</TituloEntrada>
      <BajadaEntrada>Base de staging, con datos anonimizados. No existe en producción.</BajadaEntrada>
      <nav aria-label={ETIQUETAS_ACCESIBLES.filtrarPorRol} className="flex flex-wrap items-center gap-3">
        <Link href="/sign-in/dev" aria-current={rol ? undefined : 'page'} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion">
          Todos
        </Link>
        {ROLES.map((r) => (
          <Link
            key={r.clave}
            href={`/sign-in/dev?rol=${r.clave}`}
            aria-current={rol === r.rol ? 'page' : undefined}
            className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion"
          >
            {r.etiqueta}
          </Link>
        ))}
        <p className="nota text-texto-suave" role="status">
          {textoDeConteo(usuarios.length, total)}
        </p>
      </nav>
      <EntrarComo
        usuarios={usuarios.map((u) => ({
          id: u.id,
          etiqueta: u.name ?? u.id,
          detalle: `${u.role ?? 'sin rol'} · ${u.materias} materias · ${u.grupos} grupos`,
        }))}
      />
    </TarjetaEntrada>
  )
}
