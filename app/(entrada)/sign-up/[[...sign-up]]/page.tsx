// With Google OAuth there is no separate sign-up flow.
// Users are created automatically on first Google sign-in.
import { redirect } from 'next/navigation'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.crearCuenta }

export default function SignUpPage() {
  redirect('/sign-in')
}

