import assert from 'node:assert/strict'
import '@angular/compiler'
import { createEnvironmentInjector, Injector, REQUEST, ɵINJECTOR_SCOPE } from '@angular/core'
import { FormControl } from '@angular/forms'
import { usernameClient } from 'better-auth/client/plugins'
import {
  BETTER_AUTH_CONFIG_TOKEN,
  OpenApiService,
  UsernameService,
  configureBetterAuth,
  provideBetterAuth,
  usernameAvailableValidator,
} from 'ngx-better-auth'
import { filter, firstValueFrom, of, ReplaySubject, throwError, timeout } from 'rxjs'

function createInjector(providers) {
  return createEnvironmentInjector([{ provide: ɵINJECTOR_SCOPE, useValue: 'root' }, ...providers], Injector.NULL)
}

let clientCreations = 0
const availabilityStarted = new ReplaySubject(1)
const auth = configureBetterAuth({
  baseURL: 'https://auth.example.com/identity/',
  basePath: '/unused',
  plugins: [
    usernameClient(),
    {
      id: 'observe-client',
      getActions() {
        clientCreations++
        return {}
      },
    },
  ],
  fetchOptions: {
    headers: { 'x-test-client': 'configuration-smoke' },
    async customFetchImpl(url, options) {
      assert.equal(String(url), 'https://auth.example.com/identity/is-username-available')
      assert.equal(options.method, 'POST')
      assert.equal(options.credentials, 'include')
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
  assert.equal(typedInjector.get(auth.client), client)
  assert.equal(clientCreations, 1)
  assert.equal(typedInjector.get(OpenApiService).referenceUrl(), 'https://auth.example.com/identity/reference')
  assert.equal(await firstValueFrom(username.isUsernameAvailable({ username: 'ada' })), false)
  assert.deepEqual(await client.isUsernameAvailable({ username: 'ada' }), { data: { available: false }, error: null })
  assert.equal(clientCreations, 1)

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
  assert.equal(serverInjector.get(BETTER_AUTH_CONFIG_TOKEN).baseURL, 'https://portal.example.com')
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

let debounceMs = 60_000
const delayReads = []
const dynamicValidator = usernameAvailableValidator(availability, undefined, () => {
  delayReads.push(debounceMs)
  return debounceMs
})
const dynamicControl = new FormControl('', { asyncValidators: [dynamicValidator] })
dynamicControl.setValue('obsolete')
debounceMs = 0
dynamicControl.setValue('ready')
await firstValueFrom(
  dynamicControl.statusChanges.pipe(
    filter((status) => status !== 'PENDING'),
    timeout(2000),
  ),
)
assert.deepEqual(delayReads, [60_000, 0])
assert.deepEqual(usernames, ['taken', 'offline', 'ready'])
assert.equal(dynamicControl.valid, true)

console.log('configuration and username contracts ok')
