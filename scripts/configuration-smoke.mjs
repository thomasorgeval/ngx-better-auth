import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import '@angular/compiler'
import { createEnvironmentInjector, Injector, REQUEST, ɵINJECTOR_SCOPE } from '@angular/core'
import { FormControl } from '@angular/forms'
import { adminClient, usernameClient } from 'better-auth/client/plugins'
import {
  AdminService,
  AuthService,
  BearerService,
  MagicLinkService,
  OpenApiService,
  SessionService,
  UsernameService,
  configureBetterAuth,
  provideBetterAuth,
  usernameAvailableValidator,
} from 'ngx-better-auth'
import { filter, firstValueFrom, of, ReplaySubject, throwError, timeout } from 'rxjs'

function createInjector(providers) {
  return createEnvironmentInjector([{ provide: ɵINJECTOR_SCOPE, useValue: 'root' }, ...providers], Injector.NULL)
}

const availabilityStarted = new ReplaySubject(1)
const user = { id: 'ada', name: 'Ada', email: 'ada@example.com' }
const session = { id: 'session-id', userId: user.id, token: 'session-token' }
const auth = configureBetterAuth({
  baseURL: 'https://auth.example.com/identity/',
  basePath: '/unused',
  plugins: [usernameClient()],
  fetchOptions: {
    headers: { 'x-test-client': 'configuration-smoke' },
    async customFetchImpl(url, options) {
      if (String(url) === 'https://auth.example.com/identity/get-session') {
        return Response.json({ user, session })
      }
      assert.equal(String(url), 'https://auth.example.com/identity/is-username-available')
      assert.equal(options.method, 'POST')
      assert.equal(options.headers.get('x-test-client'), 'configuration-smoke')
      const { username } = JSON.parse(options.body)
      if (username === 'obsolete') {
        availabilityStarted.next(options.signal)
        return new Promise((_, reject) => {
          options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true })
        })
      }
      assert.equal(username, 'ada')
      return Response.json({ available: false })
    },
  },
})

const typedInjector = createInjector([auth.providers])
try {
  const client = typedInjector.get(auth.client)
  const username = typedInjector.get(UsernameService)
  const authService = typedInjector.get(AuthService)
  await client.useSession.get().refetch()
  assert.deepEqual(authService.session(), { user, session })

  assert.equal(typedInjector.get(OpenApiService).referenceUrl(), 'https://auth.example.com/identity/reference')
  assert.equal(await firstValueFrom(username.isUsernameAvailable({ username: 'ada' })), false)
  assert.throws(() => typedInjector.get(AdminService), /client plugin 'admin-client' is required/)

  const pendingAvailability = username.isUsernameAvailable({ username: 'obsolete' }).subscribe()
  try {
    const requestSignal = await firstValueFrom(availabilityStarted.pipe(timeout(1000)))
    assert.equal(requestSignal.aborted, false)
    pendingAvailability.unsubscribe()
    assert.equal(requestSignal.aborted, true)
  } finally {
    pendingAvailability.unsubscribe()
  }
} finally {
  typedInjector.destroy()
}

const schema = { openapi: '3.1.0', info: {}, paths: {} }
const serverInjector = createInjector([
  {
    provide: REQUEST,
    useValue: new Request('https://portal.example.com/dashboard', { headers: { cookie: 'incoming=only' } }),
  },
  provideBetterAuth({
    baseURL: '/proxy',
    basePath: '/auth',
    fetchOptions: {
      async customFetchImpl(url, options) {
        assert.equal(String(url), 'https://portal.example.com/auth/open-api/generate-schema')
        assert.equal(options.headers.has('cookie'), false)
        return Response.json(schema)
      },
    },
  }),
])

try {
  const openApi = serverInjector.get(OpenApiService)
  assert.equal(openApi.referenceUrl(), 'https://portal.example.com/auth/reference')
  assert.deepEqual(await firstValueFrom(openApi.schema()), schema)
} finally {
  serverInjector.destroy()
}

const headlessInjector = createInjector([provideBetterAuth()])
try {
  assert.equal(headlessInjector.get(OpenApiService).referenceUrl(), '/api/auth/reference')
} finally {
  headlessInjector.destroy()
}

const overrideInjector = createInjector([
  provideBetterAuth({
    baseURL: 'https://auth.example.com/identity',
    fetchOptions: {
      baseURL: 'https://proxy.example.com/auth/',
      async customFetchImpl(url) {
        assert.equal(String(url), 'https://proxy.example.com/auth/open-api/generate-schema')
        return Response.json(schema)
      },
    },
  }),
])
try {
  const openApi = overrideInjector.get(OpenApiService)
  assert.equal(openApi.referenceUrl(), 'https://proxy.example.com/auth/reference')
  assert.deepEqual(await firstValueFrom(openApi.schema()), schema)
} finally {
  overrideInjector.destroy()
}

const scopedSession = { ...session, id: 'scoped-session' }
const routeOptions = {
  baseURL: 'https://route.example.com',
  basePath: '/auth',
  plugins: [adminClient()],
  fetchOptions: {
    async customFetchImpl(url) {
      switch (String(url)) {
        case 'https://route.example.com/auth/get-session':
          return Response.json({ user, session: scopedSession })
        case 'https://route.example.com/auth/list-sessions':
          return Response.json([scopedSession])
        case 'https://route.example.com/auth/admin/list-users':
          return Response.json({ users: [user], total: 1 })
        default:
          assert.fail(`Unexpected route auth request ${url}`)
      }
    },
  },
}
const scopedAuth = configureBetterAuth(routeOptions)
const parent = createInjector([auth.providers])
try {
  const parentClient = parent.get(auth.client)
  await parentClient.useSession.get().refetch()
  for (const providers of [scopedAuth.providers, provideBetterAuth(routeOptions)]) {
    const route = createEnvironmentInjector([providers, AdminService], parent)
    try {
      const localSession = route.get(SessionService)
      assert.notEqual(localSession, parent.get(SessionService))
      assert.deepEqual(await firstValueFrom(localSession.listSessions()), [scopedSession])
      assert.deepEqual(await firstValueFrom(route.get(AdminService).listUsers({})), { users: [user], total: 1 })
      if (providers === scopedAuth.providers) {
        await route.get(scopedAuth.client).useSession.get().refetch()
        assert.deepEqual(route.get(AuthService).session(), { user, session: scopedSession })
      }
      assert.deepEqual(parent.get(AuthService).session(), { user, session })
    } finally {
      route.destroy()
    }
  }
} finally {
  parent.destroy()
}

const schemaWithEnvelopeKeys = { ...schema, data: 'extension data', error: 'extension error' }
const passwordReset = { status: true }
const reportedPayloads = []
const throwAuth = configureBetterAuth({
  baseURL: 'https://auth.example.com',
  fetchOptions: {
    throw: true,
    onSuccess({ data }) {
      reportedPayloads.push(data)
    },
    async customFetchImpl(url, options) {
      switch (new URL(url).pathname) {
        case '/api/auth/list-sessions':
          return Response.json([session])
        case '/api/auth/open-api/generate-schema':
          return Response.json(schemaWithEnvelopeKeys)
        case '/api/auth/get-session':
          return Response.json(null)
        case '/api/auth/magic-link/verify':
          return Response.json({ user, session, token: session.token })
        case '/api/auth/request-password-reset':
          assert.equal(options.throw, false)
          return Response.json(passwordReset)
        default:
          assert.fail(`Unexpected throw-mode request ${url}`)
      }
    },
  },
})
const throwInjector = createInjector([throwAuth.providers])
try {
  const client = throwInjector.get(throwAuth.client)
  assert.deepEqual(await client.listSessions(), [session])
  assert.deepEqual(await firstValueFrom(throwInjector.get(SessionService).listSessions()), [session])
  assert.deepEqual(await firstValueFrom(throwInjector.get(OpenApiService).schema()), schemaWithEnvelopeKeys)
  assert.deepEqual(reportedPayloads.at(-1), schemaWithEnvelopeKeys)
  assert.equal(await firstValueFrom(throwInjector.get(BearerService).session({ token: session.token })), null)
  assert.deepEqual(await firstValueFrom(throwInjector.get(MagicLinkService).verify({ token: 'magic-link' })), {
    data: { user, session, token: session.token },
    error: null,
  })
  const authService = throwInjector.get(AuthService)
  assert.deepEqual(
    await firstValueFrom(authService.requestPasswordReset({ email: user.email, fetchOptions: { throw: false } })),
    passwordReset,
  )
} finally {
  throwInjector.destroy()
}

let sessionReply = { data: { message: 'Previous session failure' }, status: 500 }
let signOutSessionReply = { data: null, status: 200 }
let heldSession
let onSignOut
const signOutAuth = configureBetterAuth({
  baseURL: 'https://auth.example.com',
  fetchOptions: {
    async customFetchImpl(url, options) {
      switch (new URL(url).pathname) {
        case '/api/auth/get-session': {
          if (heldSession) {
            const { started, response } = heldSession
            heldSession = undefined
            started.resolve(options.signal)
            return response.promise
          }
          return Response.json(sessionReply.data, { status: sessionReply.status })
        }
        case '/api/auth/sign-out':
          sessionReply = signOutSessionReply
          await onSignOut?.()
          return Response.json({ success: true })
        default:
          assert.fail(`Unexpected sign-out request ${url}`)
      }
    },
  },
})
const signOutInjector = createInjector([signOutAuth.providers])
try {
  const authService = signOutInjector.get(AuthService)
  const sessionAtom = signOutInjector.get(signOutAuth.client).useSession
  await sessionAtom.get().refetch()
  assert.equal(authService.sessionStatus(), 'error')
  assert.equal(await firstValueFrom(authService.signOut().pipe(timeout(1000))), null)
  assert.equal(authService.sessionStatus(), 'unauthenticated')

  sessionReply = { data: { user, session }, status: 200 }
  await sessionAtom.get().refetch()
  assert.equal(authService.sessionStatus(), 'authenticated')
  signOutSessionReply = { data: { message: 'Session unavailable' }, status: 503 }
  await assert.rejects(firstValueFrom(authService.signOut().pipe(timeout(1000))), (error) => {
    assert.equal(error.status, 503)
    assert.equal(error.message, 'Session unavailable')
    return true
  })
  assert.equal(authService.sessionStatus(), 'error')
  assert.equal(await firstValueFrom(authService.isLoggedIn$()), false)

  for (const beforePostCompletes of [true, false]) {
    sessionReply = { data: { user, session }, status: 200 }
    await sessionAtom.get().refetch()
    signOutSessionReply = { data: null, status: 200 }
    const response = Promise.withResolvers()
    const started = Promise.withResolvers()
    heldSession = { started, response }
    const earlierLookup = sessionAtom.get().refetch()
    const earlierSignal = await started.promise
    const failEarlierLookup = () =>
      response.resolve(Response.json({ message: 'Obsolete session failure' }, { status: 503 }))
    onSignOut = async () => {
      if (beforePostCompletes) {
        failEarlierLookup()
        await earlierLookup
      } else {
        setTimeout(failEarlierLookup, 0)
      }
    }

    assert.equal(await firstValueFrom(authService.signOut().pipe(timeout(1000))), null)
    if (!beforePostCompletes) {
      assert.equal(earlierSignal.aborted, true)
    }
    assert.equal(authService.sessionStatus(), 'unauthenticated')
  }
} finally {
  signOutInjector.destroy()
}

const usernames = []
const availability = {
  isUsernameAvailable({ username }) {
    usernames.push(username)
    return username === 'offline' ? throwError(() => new Error('Offline')) : of(username !== 'taken')
  },
}
const validator = usernameAvailableValidator(availability, 'ada')
const control = new FormControl('ada', { asyncValidators: [validator] })
assert.equal(control.valid, true)
assert.deepEqual(usernames, [])
control.setValue('obsolete')
control.setValue(' taken ')
await firstValueFrom(
  control.statusChanges.pipe(
    filter((status) => status !== 'PENDING'),
    timeout(2000),
  ),
)
assert.deepEqual(usernames, ['taken'])
assert.deepEqual(control.errors, { usernameTaken: true })

control.setValue('offline')
await firstValueFrom(
  control.statusChanges.pipe(
    filter((status) => status !== 'PENDING'),
    timeout(2000),
  ),
)
assert.deepEqual(usernames, ['taken', 'offline'])
assert.equal(control.valid, true)

let debounceMs = 1_000
const dynamicValidator = usernameAvailableValidator(availability, undefined, () => debounceMs)
const dynamicControl = new FormControl('', { asyncValidators: [dynamicValidator] })
dynamicControl.setValue('obsolete')
// Give a zero-delay check time to reach the service before changing the input.
await delay(0)
debounceMs = 0
dynamicControl.setValue('ready')
await firstValueFrom(
  dynamicControl.statusChanges.pipe(
    filter((status) => status !== 'PENDING'),
    timeout(250),
  ),
)
assert.deepEqual(usernames, ['taken', 'offline', 'ready'])
assert.equal(dynamicControl.valid, true)

console.log('configuration and username contracts ok')
