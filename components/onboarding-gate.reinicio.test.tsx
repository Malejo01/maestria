// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { OnboardingGate } from './onboarding-gate'

const resetQuiz = vi.fn()
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'loading' }) }))
vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: { resetQuiz: () => void }) => unknown) => sel({ resetQuiz }) }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('OnboardingGate: el reinicio del cuestionario', () => {
  it('lo reinicia una vez al montar, no en cada render', () => {
    const { rerender } = render(<OnboardingGate>hola</OnboardingGate>)
    rerender(<OnboardingGate>chau</OnboardingGate>)
    expect(resetQuiz).toHaveBeenCalledTimes(1)
  })
})
