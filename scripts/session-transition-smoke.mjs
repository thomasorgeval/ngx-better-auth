import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import '@angular/compiler'
import { createEnvironmentInjector, Injector, runInInjectionContext } from '@angular/core'
import { RedirectCommand, Router, UrlTree } from '@angular/router'
import { twoFactorClient } from 'better-auth/client/plugins'
import { AuthService, TwoFactorService, provideBetterAuth, redirectUnauthorizedTo } from 'ngx-better-auth'
import { firstValueFrom, timeout } from 'rxjs'

const user = { id: 'ada', email: 'ada@example.com' }
const session = { id: 'session-id', userId: user.id, token: 'session-token' }
const authenticated = { user, session }
const login = new RedirectCommand(new UrlTree())

function createAuth(context, handlers, providers = [], plugins = []) {
  const injector = createEnvironmentInjector(
    [
      { provide: Router, useValue: {} },
      provideBetterAuth({
        baseURL: 'https://auth.example.com',
        plugins,
        fetchOptions: {
          customFetchImpl(url, options) {
            const path = new URL(url).pathname.replace('/api/auth', '')
            assert.ok(handlers[path], `Unexpected request ${path}`)
            return handlers[path](options)
          },
        },
      }),
      ...providers,
    ],
    Injector.NULL,
  )
  context.after(() => injector.destroy())
  return injector
}

function firstResult(observable) {
  return firstValueFrom(observable.pipe(timeout(1000)))
}

test('a route guard allows navigation as soon as email sign-in completes', async (context) => {
  let currentSession = null
  const injector = createAuth(context, {
    '/get-session': () => Response.json(currentSession),
    '/sign-in/email': () => {
      currentSession = authenticated
      return Response.json({ user, token: session.token, redirect: false })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(auth.signInEmail({ email: user.email, password: 'password' })), {
    user,
    token: session.token,
    redirect: false,
    session,
  })

  assert.equal(await firstResult(runInInjectionContext(injector, redirectUnauthorizedTo(login))), true)
})

test('verifying a second factor makes the session available to the route guard', async (context) => {
  let currentSession = null
  const injector = createAuth(
    context,
    {
      '/get-session': () => Response.json(currentSession),
      '/two-factor/verify-otp': () => {
        currentSession = authenticated
        return Response.json({ user, token: session.token })
      },
    },
    [TwoFactorService],
    [twoFactorClient()],
  )
  await injector.get(AuthService).refreshSession()

  assert.deepEqual(await firstResult(injector.get(TwoFactorService).verifyOtp({ code: '123456' })), { status: true })
  assert.equal(await firstResult(runInInjectionContext(injector, redirectUnauthorizedTo(login))), true)
})

test('TOTP enrollment confirms the rotated session for the same user', async (context) => {
  const enrollingUser = { ...user, twoFactorEnabled: false }
  const enrolled = {
    user: { ...user, twoFactorEnabled: true },
    session: { ...session, token: 'rotated-session-token' },
  }
  let currentSession = { user: enrollingUser, session }
  const injector = createAuth(
    context,
    {
      '/get-session': () => Response.json(currentSession),
      '/two-factor/verify-totp': () => {
        currentSession = enrolled
        return Response.json({ user: enrollingUser, token: session.token })
      },
    },
    [TwoFactorService],
    [twoFactorClient()],
  )
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(injector.get(TwoFactorService).verifyTotp({ code: '123456' })), { status: true })
  assert.deepEqual(auth.session(), enrolled)
})

test('a transient session error after TOTP verification retries only the session lookup', async (context) => {
  let submissions = 0
  let confirmationLookups = 0
  const injector = createAuth(
    context,
    {
      '/get-session': () => {
        if (!submissions) return Response.json(null)
        if (++confirmationLookups === 1) return Response.json({ message: 'Session unavailable' }, { status: 503 })
        return Response.json(authenticated)
      },
      '/two-factor/verify-totp': () => {
        submissions++
        return Response.json({ user, token: session.token })
      },
    },
    [TwoFactorService],
    [twoFactorClient()],
  )
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(injector.get(TwoFactorService).verifyTotp({ code: '123456' })), { status: true })
  assert.deepEqual(auth.session(), authenticated)
  assert.equal(submissions, 1)
  assert.equal(confirmationLookups, 2)
})

test('account deletion clears the shared session before reporting success', async (context) => {
  let currentSession = authenticated
  const injector = createAuth(context, {
    '/get-session': () => Response.json(currentSession),
    '/delete-user': ({ body }) => {
      assert.deepEqual(JSON.parse(body), { token: 'deletion-token' })
      currentSession = null
      return Response.json({ success: true, message: 'User deleted' })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(auth.deleteUser({ token: 'deletion-token' })), {
    success: true,
    message: 'User deleted',
  })
  assert.equal(await firstResult(auth.isLoggedIn$()), false)
})

test('a transient session error after sign-out retries only the session lookup', async (context) => {
  let submissions = 0
  let confirmationLookups = 0
  const injector = createAuth(context, {
    '/get-session': () => {
      if (!submissions) return Response.json(authenticated)
      if (++confirmationLookups === 1) return Response.json({ message: 'Session unavailable' }, { status: 503 })
      return Response.json(null)
    },
    '/sign-out': () => {
      submissions++
      return Response.json({ success: true })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.equal(await firstResult(auth.signOut()), null)
  assert.equal(auth.sessionStatus(), 'unauthenticated')
  assert.equal(submissions, 1)
  assert.equal(confirmationLookups, 2)
})

test('sign-out surfaces a persistent confirmation error even when the cached session is absent', async (context) => {
  let signedOut = false
  let confirmationLookups = 0
  const injector = createAuth(context, {
    '/get-session': () => {
      if (!signedOut) return Response.json(null)
      confirmationLookups++
      return Response.json({ message: 'Session unavailable' }, { status: 503 })
    },
    '/sign-out': () => {
      signedOut = true
      return Response.json({ success: true })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  await assert.rejects(firstResult(auth.signOut()), { status: 503, message: 'Session unavailable' })
  assert.equal(confirmationLookups, 2)
})

test('sign-out succeeds when a session lookup from before the command fails', { timeout: 1000 }, async (context) => {
  const earlierLookupStarted = Promise.withResolvers()
  const earlierReply = Promise.withResolvers()
  let currentSession = authenticated
  let holdNextLookup = false
  const injector = createAuth(context, {
    '/get-session': () => {
      if (holdNextLookup) {
        holdNextLookup = false
        earlierLookupStarted.resolve()
        return earlierReply.promise
      }
      return Response.json(currentSession)
    },
    '/sign-out': () => {
      currentSession = null
      setTimeout(() => earlierReply.resolve(Response.json({ message: 'Obsolete lookup' }, { status: 503 })), 0)
      return Response.json({ success: true })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()
  holdNextLookup = true
  const earlierLookup = auth.refreshSession()
  await earlierLookupStarted.promise

  await Promise.all([
    earlierLookup,
    firstResult(auth.signOut()).then((value) => {
      assert.equal(value, null)
      assert.equal(auth.sessionStatus(), 'unauthenticated')
    }),
  ])
})

test('a superseded refresh waits for the lookup that replaces it', { timeout: 1000 }, async (context) => {
  const lookupStarted = Promise.withResolvers()
  const serverReply = Promise.withResolvers()
  const injector = createAuth(context, {
    '/get-session': ({ signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        serverReply.promise.then((data) => resolve(Response.json(data)))
        lookupStarted.resolve()
      }),
  })
  const auth = injector.get(AuthService)
  let sessionAfterRefresh
  const firstRefresh = auth.refreshSession().then(() => (sessionAfterRefresh = auth.session()))
  await lookupStarted.promise
  const secondRefresh = auth.refreshSession()
  await setImmediate()
  serverReply.resolve(authenticated)
  await Promise.all([firstRefresh, secondRefresh])

  assert.deepEqual(sessionAfterRefresh, authenticated)
})
