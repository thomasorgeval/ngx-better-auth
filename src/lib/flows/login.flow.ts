import { inject, Injector, signal, type Signal } from '@angular/core'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '../services/auth.service'
import { TwoFactorService } from '../services/plugins/two-factor.service'

type LoginMethod = 'otp' | 'totp'
type LoginStep =
  | { step: 'credentials' }
  | { step: 'choose-method'; methods: readonly LoginMethod[] }
  | { step: 'code'; methods: readonly LoginMethod[]; method: LoginMethod }
  | { step: 'authenticated' }

export type LoginFlowState = Readonly<LoginStep & { pending: boolean; error: unknown }>

export interface LoginFlow {
  readonly state: Signal<LoginFlowState>
  signIn(data: Parameters<AuthService['signInEmail']>[0]): Promise<void>
  /** Selects a method and requests a code when selecting OTP, including when reselecting it. */
  selectMethod(method: LoginMethod): Promise<void>
  verifyCode(data: { code: string; trustDevice?: boolean }): Promise<void>
  /** Returns to the credentials step when no action is pending. */
  reset(): void
}

/** Creates an email sign-in flow for the current Angular injection context. */
export function injectLoginFlow(): LoginFlow {
  const auth = inject(AuthService)
  const injector = inject(Injector)
  const initialState: LoginFlowState = { step: 'credentials', pending: false, error: null }
  const state = signal<LoginFlowState>(initialState)

  async function run(current: LoginFlowState, action: () => Promise<LoginStep>): Promise<void> {
    if (current.pending) return

    state.set({ ...current, pending: true, error: null })
    try {
      const step = await action()
      state.set({ ...step, pending: false, error: null })
    } catch (error) {
      state.set({ ...current, pending: false, error })
    }
  }

  return {
    state: state.asReadonly(),
    async signIn(data) {
      const current = state()
      if (current.step !== 'credentials') return

      return run(current, async () => {
        const result = await firstValueFrom(auth.signInEmail(data))
        if ('twoFactorRedirect' in result) {
          if (!result.twoFactorMethods.length) {
            throw new Error('Better Auth did not offer an OTP or TOTP method for this sign-in')
          }
          return { step: 'choose-method', methods: result.twoFactorMethods }
        }
        return { step: 'authenticated' }
      })
    },
    async selectMethod(method) {
      const current = state()
      if (current.step !== 'choose-method' && current.step !== 'code') return
      if (!current.methods.includes(method)) return

      return run(current, async () => {
        if (method === 'otp') {
          const result = await firstValueFrom(injector.get(TwoFactorService).sendOtp())
          if (!result.status) throw new Error('Better Auth could not send the two-factor code')
        }
        return { step: 'code', methods: current.methods, method }
      })
    },
    async verifyCode(data) {
      const current = state()
      if (current.step !== 'code') return

      return run(current, async () => {
        const twoFactor = injector.get(TwoFactorService)
        await firstValueFrom(current.method === 'otp' ? twoFactor.verifyOtp(data) : twoFactor.verifyTotp(data))
        return { step: 'authenticated' }
      })
    },
    reset() {
      if (!state().pending) state.set(initialState)
    },
  }
}
