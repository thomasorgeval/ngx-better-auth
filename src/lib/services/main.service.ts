import { inject, Injectable, resource, type Injector, type ResourceRef } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { BETTER_AUTH_CLIENT, BETTER_AUTH_CONFIG_TOKEN, BETTER_AUTH_ENDPOINT } from '../better-auth-config'
import type { BetterFetchError, BetterFetchResponse } from 'better-auth/client'
import { defer, first, map, Observable, of, shareReplay, switchMap } from 'rxjs'
import type { Session, User } from '../models'
import type { BetterAuthFetchOptions } from './plugins/captcha.service'

type PasswordSignIn = { redirect: boolean; token: string; url?: string; user: User }
type ClientPasswordSignIn = NonNullable<Awaited<ReturnType<MainService['client']['signIn']['email']>>['data']>
type TwoFactorChallenge = { twoFactorRedirect: true; twoFactorMethods: ('otp' | 'totp')[] }

type SessionState = {
  data: { user: User; session: Session } | null
  error: BetterFetchError | (Error & { status?: number }) | null
  isPending: boolean
  isRefetching: boolean
}

export type PasswordSignInResult = (PasswordSignIn & { session: Session }) | TwoFactorChallenge

@Injectable({
  providedIn: 'root',
})
export class MainService {
  private readonly config = inject(BETTER_AUTH_CONFIG_TOKEN)

  readonly client = inject(BETTER_AUTH_CLIENT)
  readonly authClient: any = this.client

  readonly sessionUpdates$ = new Observable<SessionState>((subscriber) =>
    this.client.useSession.subscribe((value) => subscriber.next(value as SessionState)),
  ).pipe(takeUntilDestroyed(), shareReplay({ bufferSize: 1, refCount: true }))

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
    return this.confirmSession().pipe(
      map((data) => {
        const session = data?.session
        if (!session || session.token !== result.token) {
          throw new Error('Better Auth did not return the session created by this request')
        }

        return { ...result, session }
      }),
    )
  }

  confirmSession(): Observable<SessionState['data']> {
    return this.refreshSession().pipe(
      switchMap((state) => {
        const { error } = state
        if (error?.status === 503) {
          return this.refreshSession()
        }
        return of(state)
      }),
      map(({ data, error }) => {
        if (error) {
          throw error
        }
        return data
      }),
    )
  }

  refreshSession(): Observable<SessionState> {
    return defer(() => this.client.useSession.get().refetch()).pipe(
      // Better Auth also resolves the promise when a newer lookup supersedes this one.
      switchMap(() => this.sessionUpdates$),
      first((state) => !state.isPending && !state.isRefetching),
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
