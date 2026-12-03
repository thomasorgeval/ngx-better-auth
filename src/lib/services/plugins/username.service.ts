import { inject, Injectable } from '@angular/core'
import { defer, finalize, map, Observable } from 'rxjs'
import { MainService, type PasswordSignInResult } from '../main.service'
import { AuthService } from '../auth.service'
import { isEmail } from '../../utils/email.util'
import type { AuthClient } from 'better-auth/client'
import type { usernameClient } from 'better-auth/client/plugins'
import type { BetterAuthFetchOptions } from './captcha.service'

export type SignInUsernameResult = PasswordSignInResult

type UsernameAuthClient = AuthClient<{ plugins: [ReturnType<typeof usernameClient<{ displayUsername: true }>>] }>

@Injectable({ providedIn: 'root' })
export class UsernameService {
  private readonly mainService = inject(MainService)
  private readonly authService = inject(AuthService)

  username: any = this.mainService.authClient

  /** Signs in with an email address or a username. Username sign-in requires the Username plugin. */
  signIn(data: { login: string; password: string; rememberMe?: boolean }): Observable<SignInUsernameResult> {
    if (isEmail(data.login)) {
      return this.authService.signInEmail({ email: data.login, password: data.password, rememberMe: data.rememberMe })
    }
    return this.signInUsername({ username: data.login, password: data.password, rememberMe: data.rememberMe })
  }

  /** Returns the authenticated session or the two-factor challenge to complete. */
  signInUsername(data: { username: string; password: string; rememberMe?: boolean }): Observable<SignInUsernameResult> {
    return this.mainService.signInWithPassword(() => {
      this.mainService.validatePlugin('username')
      return this.username.signIn.username(data)
    })
  }

  isUsernameAvailable({
    username,
    fetchOptions,
  }: {
    username: string
    fetchOptions?: BetterAuthFetchOptions & { signal?: AbortSignal }
  }): Observable<boolean> {
    const client: UsernameAuthClient = this.mainService.authClient
    return defer(() => {
      const request = new AbortController()
      const signal = fetchOptions?.signal ? AbortSignal.any([request.signal, fetchOptions.signal]) : request.signal
      return this.mainService
        .read<{ available: boolean }>(
          () => client.isUsernameAvailable({ username, fetchOptions: { ...fetchOptions, signal } }),
          fetchOptions,
        )
        .pipe(
          map(({ available }) => available),
          finalize(() => request.abort()),
        )
    })
  }
}
