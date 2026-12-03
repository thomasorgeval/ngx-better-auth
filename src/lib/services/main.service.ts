import { inject, Injectable, resource, type Injector, type ResourceRef } from '@angular/core'
import { BETTER_AUTH_CLIENT, BETTER_AUTH_CONFIG_TOKEN, BETTER_AUTH_ENDPOINT } from '../better-auth-config'
import type { BetterFetchResponse } from 'better-auth/client'
import { defer, map, of, switchMap, type Observable } from 'rxjs'
import type { Session, User } from '../models'
import type { BetterAuthFetchOptions } from './plugins/captcha.service'

type PasswordSignIn = { redirect: boolean; token: string; url?: string; user: User }
type ClientPasswordSignIn = NonNullable<Awaited<ReturnType<MainService['client']['signIn']['email']>>['data']>
type TwoFactorChallenge = { twoFactorRedirect: true; twoFactorMethods: ('otp' | 'totp')[] }

export type PasswordSignInResult = (PasswordSignIn & { session: Session }) | TwoFactorChallenge

@Injectable({
  providedIn: 'root',
})
export class MainService {
  private readonly config = inject(BETTER_AUTH_CONFIG_TOKEN)

  readonly client = inject(BETTER_AUTH_CLIENT)
  readonly authClient: any = this.client

  readonly url = inject(BETTER_AUTH_ENDPOINT).replace(/\/+$/, '')

  validatePlugin(pluginId: string): void {
    // The Better Auth client proxy exposes route properties even without the corresponding plugin.
    if (!this.config.plugins?.some((plugin) => plugin.id === pluginId)) {
      throw new Error(`Better Auth client plugin '${pluginId}' is required. Add it to the configured plugins array.`)
    }
  }

  mapData<T>(response: BetterFetchResponse<T> | T, fetchOptions?: BetterAuthFetchOptions): T {
    const returnsPayload =
      fetchOptions && Object.hasOwn(fetchOptions, 'throw') ? fetchOptions.throw : this.config.fetchOptions?.throw
    if (returnsPayload) {
      return response as T
    }

    const { data, error } = response as BetterFetchResponse<T>
    if (error) {
      throw error
    }
    return data
  }

  read<T>(loader: () => Promise<BetterFetchResponse<T>>, fetchOptions?: BetterAuthFetchOptions): Observable<T> {
    return defer(loader).pipe(map((data) => this.mapData<T>(data, fetchOptions)))
  }

  signInWithPassword(
    loader: () => Promise<BetterFetchResponse<ClientPasswordSignIn | TwoFactorChallenge>>,
    fetchOptions?: BetterAuthFetchOptions,
  ): Observable<PasswordSignInResult> {
    return this.read(loader, fetchOptions).pipe(
      switchMap((result) => ('twoFactorRedirect' in result ? of(result) : this.withSession(result as PasswordSignIn))),
    )
  }

  withSession<T extends { token: string }>(result: T): Observable<T & { session: Session }> {
    return this.read(() => this.client.getSession()).pipe(
      map((data) => {
        const session = data?.session
        if (!session || session.token !== result.token) {
          throw new Error('Better Auth did not return the session created by this request')
        }

        return { ...result, session: session as Session }
      }),
    )
  }

  readResource<T>(
    loader: (signal: AbortSignal) => Promise<BetterFetchResponse<T>>,
    injector?: Injector,
  ): ResourceRef<T | undefined> {
    return resource({
      injector,
      loader: async ({ abortSignal }) => this.mapData<T>(await loader(abortSignal)),
    })
  }

  readResourceWithParams<T, R>(
    params: () => R | undefined,
    loader: (params: Exclude<R, undefined>, signal: AbortSignal) => Promise<BetterFetchResponse<T>>,
    injector?: Injector,
  ): ResourceRef<T | undefined> {
    return resource({
      injector,
      params,
      loader: async ({ params, abortSignal }) => this.mapData<T>(await loader(params, abortSignal)),
    })
  }
}
