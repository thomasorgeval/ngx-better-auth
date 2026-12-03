import { inject, Injectable, Injector, resource, type ResourceRef } from '@angular/core'
import { BETTER_AUTH_CONFIG_TOKEN } from '../providers'
import { BetterFetchError, createAuthClient } from 'better-auth/client'
import { defer, map, of, switchMap, type Observable } from 'rxjs'
import type { Session, User } from '../models'

type BetterAuthResponse<T> = { data: T; error: BetterFetchError }
type PasswordSignIn = { redirect: boolean; token: string; url?: string; user: User }
type TwoFactorChallenge = { twoFactorRedirect: true; twoFactorMethods: ('otp' | 'totp')[] }

export type PasswordSignInResult = (PasswordSignIn & { session: Session }) | TwoFactorChallenge

@Injectable({
  providedIn: 'root',
})
export class MainService {
  private readonly config = inject(BETTER_AUTH_CONFIG_TOKEN)
  private readonly injector = inject(Injector)

  readonly authClient: any = createAuthClient({
    ...this.config,
  })

  readonly url = `${this.config.baseURL}${this.config.basePath || '/api/auth'}`

  mapData<T>(data: { data: T; error: BetterFetchError }): T {
    if (data.error) {
      throw data.error
    }
    return data.data
  }

  read<T>(loader: () => Promise<BetterAuthResponse<T>>): Observable<T> {
    return defer(loader).pipe(map((data) => this.mapData<T>(data)))
  }

  signInWithPassword(
    loader: () => Promise<BetterAuthResponse<PasswordSignIn | TwoFactorChallenge>>,
  ): Observable<PasswordSignInResult> {
    return this.read(loader).pipe(
      switchMap((result) => ('twoFactorRedirect' in result ? of(result) : this.withSession(result))),
    )
  }

  withSession<T extends { token: string }>(result: T): Observable<T & { session: Session }> {
    return this.read<{ session: Session } | null>(() => this.authClient.getSession()).pipe(
      map((data) => {
        const session = data?.session
        if (!session || session.token !== result.token) {
          throw new Error('Better Auth did not return the session created by this request')
        }

        return { ...result, session }
      }),
    )
  }

  readResource<T>(loader: () => Promise<BetterAuthResponse<T>>): ResourceRef<T | undefined> {
    return resource({
      injector: this.injector,
      loader: async () => this.mapData<T>(await loader()),
    })
  }

  readResourceWithParams<T, R>(
    params: () => R,
    loader: (params: R) => Promise<BetterAuthResponse<T>>,
  ): ResourceRef<T | undefined> {
    return resource({
      injector: this.injector,
      params,
      loader: async ({ params }) => this.mapData<T>(await loader(params)),
    })
  }
}
