import { inject, signal, type Signal } from '@angular/core'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '../services/auth.service'

export interface SignUpFlowOptions {
  /** Match emailAndPassword.requireEmailVerification on the Better Auth server. Defaults to false. */
  requireEmailVerification?: boolean
}

export interface SignUpFlowState {
  readonly step: 'form' | 'verify-email' | 'sign-in' | 'authenticated'
  readonly pending: boolean
  readonly error: unknown
}

export interface SignUpFlow {
  readonly state: Signal<SignUpFlowState>
  signUp(data: Parameters<AuthService['signUpEmail']>[0]): Promise<void>
}

/** Creates an email sign-up flow for the current Angular injection context. */
export function injectSignUpFlow({ requireEmailVerification = false }: SignUpFlowOptions = {}): SignUpFlow {
  const auth = inject(AuthService)
  const state = signal<SignUpFlowState>({ step: 'form', pending: false, error: null })

  return {
    state: state.asReadonly(),
    async signUp(data) {
      const current = state()
      if (current.step !== 'form' || current.pending) return

      state.set({ ...current, pending: true, error: null })
      try {
        const { session } = await firstValueFrom(auth.signUpEmail(data))
        const stepWithoutSession = requireEmailVerification ? 'verify-email' : 'sign-in'
        state.set({ step: session ? 'authenticated' : stepWithoutSession, pending: false, error: null })
      } catch (error) {
        state.set({ ...current, pending: false, error })
      }
    },
  }
}
