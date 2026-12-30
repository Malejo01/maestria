import { leerCookiesDelRegistro, registrarOrigen } from '@/lib/origen-server'
import { marcarRegistroDespues } from '@/lib/hitos-server'
import { registrarReferido } from '@/lib/referidos-server'
import NextAuth, { type DefaultSession } from 'next-auth'
import Google from 'next-auth/providers/google'
import Credentials from 'next-auth/providers/credentials'
import { CredentialsSignin } from 'next-auth'
import { randomUUID } from 'node:crypto'
import { EMAIL_PROVIDER_ID, emailDisponible, googleConEmailVerificado, normalizarCodigo, normalizarEmail } from '@/lib/ingreso-email'
import { resolverIdDeUsuario, verificarCodigo } from '@/lib/ingreso-email-server'
import { secretoDeAuth } from '@/lib/secreto-servidor'
import { DEV_LOGIN_PROVIDER_ID, devLoginConfigurado, usuarioDeDesarrollo } from '@/lib/dev-login'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'

// ─── NextAuth type augmentation ───────────────────────────────────────────────
// Extends the built-in Session and JWT types with our custom fields.
declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      role: 'ALUMNO' | 'DOCENTE' | null
      isOnboarded: boolean
      nivel: string | null
      grado: string | null
    } & DefaultSession['user']
  }
}

// In NextAuth v5 (Auth.js), JWT type augmentation lives in @auth/core/jwt
declare module '@auth/core/jwt' {
  interface JWT {
    id: string
    role: 'ALUMNO' | 'DOCENTE' | null
    isOnboarded: boolean
    nivel: string | null
    grado: string | null
  }
}

/** Errores del ingreso con código: el cliente lee `code` para decir qué hacer. */
class CodigoVencido extends CredentialsSignin { code = 'codigo_vencido' }
class CodigoIncorrecto extends CredentialsSignin { code = 'codigo_incorrecto' }
class CodigoSinIntentos extends CredentialsSignin { code = 'codigo_sin_intentos' }

// ─── NextAuth configuration ───────────────────────────────────────────────────
export const { handlers, signIn, signOut, auth } = NextAuth({
  // AUTH_SECRET is the canonical name in NextAuth v5.
  // Also accepts NEXTAUTH_SECRET for backward compatibility.
  trustHost: true,
  // LS285: en producción sin variable no hay respaldo (la clave de respaldo está en el repositorio).
  secret: secretoDeAuth(),
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    // Ingreso de desarrollo: sólo en `next dev`, con DEV_LOGIN=1 y contra una
    // base marcada como staging. En un build de producción este proveedor no
    // existe. Los tres candados están explicados en lib/dev-login.ts.
    ...(devLoginConfigurado()
      ? [
          Credentials({
            id: DEV_LOGIN_PROVIDER_ID,
            name: 'Ingreso de desarrollo',
            credentials: { userId: {} },
            async authorize(credentials) {
              const usuario = await usuarioDeDesarrollo(credentials?.userId)
              if (!usuario) return null
              return { id: usuario.id, email: usuario.email, name: usuario.name }
            },
          }),
        ]
      : []),
    // Ingreso con email y código de 6 dígitos. Sin AUTH_RESEND_KEY /
    // AUTH_EMAIL_FROM el proveedor no se registra (la válvula).
    ...(emailDisponible()
      ? [
          Credentials({
            id: EMAIL_PROVIDER_ID,
            name: 'Email y código',
            credentials: { email: {}, codigo: {} },
            async authorize(credentials) {
              const email = normalizarEmail(credentials?.email)
              const codigo = normalizarCodigo(credentials?.codigo)
              if (!email || !codigo) throw new CodigoIncorrecto()
              const resultado = await verificarCodigo(email, codigo)
              if (resultado === 'vencido') throw new CodigoVencido()
              if (resultado === 'sin_intentos') throw new CodigoSinIntentos()
              if (resultado !== 'ok') throw new CodigoIncorrecto()
              // Misma cuenta: si ya hay un usuario con este email, es SU id.
              const id = await resolverIdDeUsuario(email, randomUUID())
              return { id, email, name: null }
            },
          }),
        ]
      : []),
  ],

  // JWT strategy: no DB hit on every request. Role is cached in the token.
  // Call update() from useSession() after onboarding to refresh the token.
  session: { strategy: 'jwt' },

  pages: {
    signIn: '/sign-in',
  },

  callbacks: {
    /**
     * signIn: Fired once per login. Upserts the user and account link in our DB.
     * The user.id provided by NextAuth for Google without a DB adapter is not
     * the Google sub — we use account.providerAccountId as the stable user ID.
     */
    async signIn({ user, account, profile }) {
      if (!account || !user.email) return false
      // Cuenta única por email: un Google sin email verificado no puede entrar.
      if (!googleConEmailVerificado(account.provider, profile)) return false

      const esEmail = account.provider === EMAIL_PROVIDER_ID

      try {
        // Misma cuenta: si ya hay un usuario con este email se usa SU id (entró
        // antes por Google o por email). Nunca se borra: el DELETE de la guarda
        // vieja de Clerk cascadeaba a quiz_attempts, mastery, etc.
        const userId = await resolverIdDeUsuario(user.email, account.providerAccountId)

        // Upsert user — first login creates the row; subsequent logins update
        // mutable fields (name, image) but never overwrite role or is_onboarded.
        // EQE2.2: el nombre que ya está (la persona lo puede cambiar en «Mi cuenta») no lo pisa el de Google.
        const [fila] = (await sql`
          INSERT INTO users (id, email, name, image, created_at, updated_at)
          VALUES (
            ${userId},
            ${user.email},
            ${user.name ?? null},
            ${user.image ?? null},
            NOW(),
            NOW()
          )
          ON CONFLICT (id) DO UPDATE
          SET
            email      = CASE WHEN ${esEmail}::boolean THEN users.email ELSE EXCLUDED.email END,
            name       = COALESCE(NULLIF(TRIM(users.name), ''), EXCLUDED.name, users.name),
            image      = COALESCE(EXCLUDED.image, users.image),
            updated_at = NOW()
          RETURNING (xmax = 0) AS nuevo
        `) as { nuevo?: boolean }[]

        // V1: si se acaba de registrar, el canal del link de su primera visita.
        if (fila?.nuevo) {
          const { origen, consintioMeta } = await leerCookiesDelRegistro() // una sola lectura de las cookies
          await registrarOrigen(userId, origen)
          // AW1: el hito «registro», con el canal y las UTM, sin bloquear el ingreso (nunca lanza).
          marcarRegistroDespues(userId, origen, consintioMeta)
          // V3: si vino con el link de referido de otro docente, queda anotado.
          await registrarReferido(userId)
        }

        // Upsert OAuth account link (needed for provider tracking)
        await sql`
          INSERT INTO accounts (
            user_id, type, provider, provider_account_id,
            access_token, expires_at, id_token, scope, token_type
          )
          VALUES (
            ${userId},
            ${account.type},
            ${account.provider},
            ${account.providerAccountId},
            ${account.access_token   ?? null},
            ${account.expires_at     ?? null},
            ${account.id_token       ?? null},
            ${account.scope          ?? null},
            ${account.token_type     ?? null}
          )
          ON CONFLICT (provider, provider_account_id) DO UPDATE
          SET
            access_token = EXCLUDED.access_token,
            expires_at   = EXCLUDED.expires_at,
            id_token     = EXCLUDED.id_token
        `
      } catch (err) {
        console.error('[auth] signIn DB error:', err)
        captureRouteFailure(err, { endpoint: 'auth', operation: 'ingreso' })
        // No es su cuenta: con `false` leía «No pudimos darte acceso con esa cuenta. Probá con otra».
        return '/sign-in?error=Configuration'
      }

      return true
    },

    /**
     * jwt: Builds/refreshes the JWT token.
     * - On initial sign-in (account is present): loads role + isOnboarded from DB.
     * - On explicit session update (trigger === 'update'): re-fetches from DB.
     *   Call useSession().update() on the client after role assignment.
     * - On every other request: uses the cached values in the token (no DB hit).
     */
    async jwt({ token, account, user, trigger }) {
      if (account) {
        // Initial sign-in: set the stable user ID (el de la cuenta única por
        // email, que para un usuario de Google existente es el mismo de siempre)
        const email = user?.email ?? token.email
        token.id = email ? await resolverIdDeUsuario(email, account.providerAccountId) : account.providerAccountId
        const rows = await sql`
          SELECT name, role, is_onboarded, nivel, grado
          FROM users
          WHERE id = ${token.id}
          LIMIT 1
        `
        // EQE2.2: el nombre de la base, no el que manda Google.
        if (rows[0]?.name) token.name = rows[0].name
        token.role = (rows[0]?.role ?? null) as 'ALUMNO' | 'DOCENTE' | null
        token.isOnboarded = rows[0]?.is_onboarded ?? false
        token.nivel = rows[0]?.nivel ?? null
        token.grado = rows[0]?.grado ?? null
      }

      if (trigger === 'update' && token.id) {
        // Client called update() — re-read role from DB (e.g., after onboarding)
        // Si la base no responde, sigue con lo que ya tenía: un error acá hace que Auth.js BORRE la cookie y la persona queda afuera.
        try {
          const rows = await sql`
            SELECT name, role, is_onboarded, nivel, grado
            FROM users
            WHERE id = ${token.id}
            LIMIT 1
          `
          if (rows[0]?.name) token.name = rows[0].name
          token.role = (rows[0]?.role ?? null) as 'ALUMNO' | 'DOCENTE' | null
          token.isOnboarded = rows[0]?.is_onboarded ?? false
          token.nivel = rows[0]?.nivel ?? null
          token.grado = rows[0]?.grado ?? null
        } catch (error) {
          captureRouteFailure(error, { endpoint: 'auth', operation: 'refrescar_sesion' })
        }
      }

      return token
    },

    /**
     * session: Maps JWT claims onto the session object exposed to the client.
     */
    async session({ session, token }) {
      session.user.id          = token.id as string
      session.user.role        = token.role as 'ALUMNO' | 'DOCENTE' | null
      session.user.isOnboarded = token.isOnboarded as boolean
      session.user.nivel       = token.nivel as string | null
      session.user.grado       = token.grado as string | null
      return session
    },
  },
})
