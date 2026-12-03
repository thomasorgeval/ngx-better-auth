# ngx-better-auth

An **Angular 20+ wrapper for [Better Auth](https://github.com/better-auth/better-auth)**. Provides reactive session handling with **signals**, clean **DI provider setup** with **observables**, and modern **guards**.

![npm](https://img.shields.io/npm/v/ngx-better-auth)
![npm bundle size](https://img.shields.io/bundlephobia/minzip/ngx-better-auth)
![license](https://img.shields.io/npm/l/ngx-better-auth)
![downloads](https://img.shields.io/npm/dm/ngx-better-auth)

![angular](https://img.shields.io/badge/angular-20+-dd0031?logo=angular&logoColor=white)
![better-auth](https://img.shields.io/badge/better--auth-1.7.x-blueviolet)

---

## 🚀 Compatibility

| ngx-better-auth | Angular | Better Auth |
|-----------------|---------|-------------|
| `1.7.x`         | `>=20`  | `>=1.7.0 <1.8.0` |
| `1.6.x`         | `>=20`  | `>=1.6.10 <1.7.0` |
| `0.11.x`        | `>=20`  | `>=1.3.7`   |

---

## 📦 Installation

```bash
npm install ngx-better-auth better-auth
```

---

## ⚙️ Setup Provider

For email and password sign-in, enable `emailAndPassword.enabled` on your Better Auth server and mount its handler at `/api/auth`. [Better Auth email and password setup](https://better-auth.com/docs/authentication/email-password#enable-email-and-password)

If that endpoint is on the Angular app's origin, register the library provider in your app configuration.

```ts
// app.config.ts
import type { ApplicationConfig } from '@angular/core'
import { provideBetterAuth } from 'ngx-better-auth'

export const appConfig: ApplicationConfig = {
  providers: [provideBetterAuth()],
}
```

Inject `AuthService` from `ngx-better-auth` to call `signInEmail` from your sign-in form.

### Development proxy

If your Angular dev server is on port 4200 and Better Auth is on port 3000, create `src/proxy.conf.json` in the Angular app.

```json
{
  "/api/auth/**": { "target": "http://localhost:3000" }
}
```

Run `ng serve --proxy-config src/proxy.conf.json` and keep `provideBetterAuth()` in the Angular app. Configure the Better Auth server with the public origin `http://localhost:4200` so generated links use that origin. If you mount the handler at another path, use the same path in the proxy and pass it as `basePath` to `provideBetterAuth`. [Angular CLI proxy configuration](https://angular.dev/tools/cli/serve#proxying-to-a-backend-server)

### Cookie sessions across origins

For an Angular app at `https://app.example.com` and Better Auth at `https://auth.example.com`, register `provideBetterAuth({ baseURL: 'https://auth.example.com' })`. An absolute URL with a path, such as `https://auth.example.com/auth`, identifies the full endpoint.

Allow `https://app.example.com` in Better Auth's `trustedOrigins` and configure the backend's CORS middleware to allow that exact origin with credentials. The Better Auth client includes credentials by default. [Better Auth cross-origin setup](https://better-auth.com/docs/integrations/effect#cross-origin-requests)

When the app and auth server are on different sites, browser policies can block session cookies. A same-origin reverse proxy keeps those requests on the app's origin. [Better Auth cross-site cookies](https://better-auth.com/docs/concepts/cookies#safari-itp-and-cross-domain-setups)

### Server rendering

On the server, same-origin configuration uses the origin of Angular's incoming `REQUEST` when available. Set an absolute `baseURL` for server-side requests outside that context. The client session store resolves in the browser and incoming cookies are never automatically forwarded. Use client rendering for routes that rely on these session guards, or implement an independent server-side session check. [Angular rendering modes and request context](https://v20.angular.dev/guide/ssr#accessing-request-and-response-via-di)

### Inject the typed Better Auth client

Use `configureBetterAuth` to access the same client as the library services, with types inferred from the configured plugins.

```ts
import { inject, type ApplicationConfig } from '@angular/core'
import { usernameClient } from 'better-auth/client/plugins'
import { AuthService, configureBetterAuth } from 'ngx-better-auth'

export const auth = configureBetterAuth({ plugins: [usernameClient()] })
export const appConfig: ApplicationConfig = { providers: [auth.providers] }

export function injectAccount() {
  const authState = inject(AuthService)
  const client = inject(auth.client)

  return {
    user: authState.user,
    isUsernameAvailable: (username: string) => client.isUsernameAvailable({ username }),
  }
}
```

Call `injectAccount()` from an injection context, such as a component field initializer. Here `AuthService.user` provides the reactive user and the typed client infers the methods supplied by `usernameClient()`. Custom user and session fields can be inferred on that client with `inferAdditionalFields`. [Better Auth TypeScript guide](https://better-auth.com/docs/concepts/typescript#inferring-additional-fields-on-client)

Register the provider in `ApplicationConfig` for an app-wide client. For a route-specific client, add `provideBetterAuth(options)` or the result's `providers` from `configureBetterAuth(options)` to `Route.providers`. That injector supplies its own `AuthService`, `AccountService`, and `SessionService`. Add any other library services that should use the route's client in the same `providers` array, for example `OrganizationService`. [Angular route providers](https://v20.angular.dev/api/router/Route#providers)

## 🧩 Different services

Enable each plugin you use on the Better Auth server, then add its client plugin to `provideBetterAuth({ plugins: [...] })` or `configureBetterAuth({ plugins: [...] })`. For example, Passkey users install `@better-auth/passkey`, register `passkey()` on the server and `passkeyClient()` in the Angular configuration, then inject `PasskeyService`. [Better Auth Passkey setup](https://better-auth.com/docs/plugins/passkey#installation)

The package provides secondary entrypoints for services associated with optional peers.

```ts
import { AuthService, provideBetterAuth } from 'ngx-better-auth'

import { ApiKeyService } from 'ngx-better-auth/api-key'
import { OAuthProviderService } from 'ngx-better-auth/oauth-provider'
import { PasskeyService } from 'ngx-better-auth/passkey'
import { SsoService } from 'ngx-better-auth/sso'
import { StripeService } from 'ngx-better-auth/stripe'
```

## 🔌 Plugin compatibility

### Authentication
- ✅ Two Factor ➡️ `TwoFactorService`
- ✅ Username ➡️ `UsernameService`
- ✅ Anonymous ➡️ `AnonymousService`
- ✅ Phone Number ➡️ `PhoneNumberService`
- ✅ Magic Link ➡️ `MagicLinkService`
- ✅ Email OTP ➡️ `EmailOtpService`
- ✅ Passkey ➡️ `PasskeyService` from `ngx-better-auth/passkey`
- ✅ Generic OAuth providers ➡️ `GenericOauthService` through Better Auth's social sign-in API
- ✅ OAuth Popup ➡️ `OauthPopupService`
- ✅ One Tap ➡️ `OneTapService`
- ✅ Sign In With Ethereum (SIWE) ➡️ `SiweService`

### Authorization & Management
- ✅ Admin ➡️ `AdminService`
- ✅ Organization ➡️ `OrganizationService`

### API & Tokens

- ✅ Last Login Method ➡️ `LastLoginMethodService`
- ✅ Multi Session ➡️ `MultiSessionService`
- ✅ One Time Token ➡️ `OneTimeTokenService`
- ✅ JWT ➡️ `JwtService`
- ✅ Bearer ➡️ `BearerService`, `bearerHeaders()`, `bearerFetchOptions()`
- ✅ API Key ➡️ `ApiKeyService` from `ngx-better-auth/api-key`

### OAuth & OIDC Providers

- ✅ Device Authorization ➡️ `DeviceAuthorizationService`
- ✅ OAuth 2.1 Provider ➡️ `OAuthProviderService` from `ngx-better-auth/oauth-provider`
- ✅ SSO ➡️ `SsoService` from `ngx-better-auth/sso`

### Payments & Billing

- ✅ Stripe ➡️ `StripeService` from `ngx-better-auth/stripe`

### Security & Utilities

- ✅ Captcha ➡️ `captchaHeaders()`, `captchaFetchOptions()` for the `x-captcha-response` header
- ✅ Open API ➡️ `OpenApiService`
- ℹ️ SCIM provisioning is server-side in Better Auth 1.7 and no longer has an Angular client service

## 🔄 Real-time Session

### AuthService keeps the session in sync automatically
- `session` and `user` expose the current session and user as read-only signals.
- `sessionStatus` distinguishes `pending`, `authenticated`, `unauthenticated`, and `error`. Read `sessionError` for the error and `isSessionRefetching` to see whether a refresh is in progress.
- `isLoggedIn` gives a boolean. `sessionState$` and `isLoggedIn$()` wait for the initial session check to resolve.
- Call `refreshSession()` to retry the shared session lookup. Its promise resolves when the refresh finishes. Read `sessionStatus()` and `sessionError()` for the outcome.
- `signOut()` emits `null` after the server accepts the command and the session is confirmed absent. After a successful auth command, a session lookup that returns HTTP 503 is retried once. If confirmation still fails, the observable emits an error.

### Display the session state

Expose `readonly auth = inject(AuthService)` in your component and use the session status in its template.

```html
@switch (auth.sessionStatus()) {
  @case ('pending') {
    <p>Checking your session…</p>
  }
  @case ('authenticated') {
    <p>Signed in as {{ auth.user()?.name }}</p>
  }
  @case ('unauthenticated') {
    <p>Sign in to continue.</p>
  }
  @case ('error') {
    <p>Unable to check your session.</p>
    <button type="button" [disabled]="auth.isSessionRefetching()" (click)="auth.refreshSession()">Retry</button>
  }
}
```

### Sign in with two-factor authentication

Configure `twoFactor()` on the server and `twoFactorClient()` in the Angular provider. If your component handles the challenge inline, leave the client's automatic two-factor redirect unset. Offer the methods from `twoFactorMethods`. For an `otp` challenge, call `sendOtp()` before asking for the code. [Better Auth two-factor setup](https://better-auth.com/docs/plugins/2fa#installation)

```ts
import { Component, inject, signal } from '@angular/core'
import { AuthService, TwoFactorService } from 'ngx-better-auth'
import { firstValueFrom } from 'rxjs'

@Component({
  templateUrl: './login.component.html',
})
export class LoginComponent {
  readonly auth = inject(AuthService)
  readonly twoFactorMethods = signal<('otp' | 'totp')[]>([])
  private readonly twoFactor = inject(TwoFactorService)

  async signIn(email: string, password: string) {
    const result = await firstValueFrom(this.auth.signInEmail({ email, password }))

    if ('twoFactorRedirect' in result) {
      this.twoFactorMethods.set(result.twoFactorMethods)
      return
    }

    return result.session
  }

  sendOtp() {
    return firstValueFrom(this.twoFactor.sendOtp())
  }

  async verifyCode(method: 'otp' | 'totp', code: string) {
    const verification = method === 'otp' ? this.twoFactor.verifyOtp({ code }) : this.twoFactor.verifyTotp({ code })
    await firstValueFrom(verification)
    return this.auth.session()
  }
}
```

`signInEmail()`, `verifyOtp()`, and `verifyTotp()` update the shared session before returning when sign-in creates a session. `verifyTotp()` also refreshes the session when enabling TOTP rotates it. If session confirmation still fails after the server accepts the credentials or code, call `refreshSession()` to check the session again.

## ⚡ Signal resources for reads

GET/list-style methods keep their existing `Observable` API and also expose Angular `resource` factories for zoneless-friendly templates.

Mutations such as sign in, sign out, update, delete, revoke, invite, and verify still use `Observable` because they are command workflows.

Create the resource in a component field initializer to tie it to the component's lifetime. Angular cancels the in-flight request when the resource is destroyed or its parameters change. If an existing call creates a resource outside an injection context, such as in an event handler or `ngOnInit`, capture `inject(Injector)` in a field initializer and pass it as the final argument. [Angular resources](https://v20.angular.dev/api/core/resource)

### Available resource factories

- `SessionService.sessionsResource()`
- `AccountService.accountsResource()`
- `PasskeyService.userPasskeysResource()`
- `OrganizationService.organizationsResource()`
- `OrganizationService.fullOrganizationResource(() => params)`
- `OrganizationService.invitationResource(() => params)`
- `OrganizationService.invitationsResource(() => params)`
- `OrganizationService.userInvitationsResource()`
- `OrganizationService.activeMemberResource()`
- `AdminService.usersResource(() => params)`
- `AdminService.userSessionsResource(() => params)`
- `StripeService.listResource(() => params)`
- `MultiSessionService.deviceSessionsResource()`
- `OrganizationService.activeMemberRoleResource(() => params)`
- `OrganizationService.rolesResource(() => params)`
- `OrganizationService.teamsResource(() => params)`
- `OrganizationService.userTeamsResource()`
- `OrganizationService.teamMembersResource(() => params)`

### Simple read resource

```ts
import { Component, inject } from '@angular/core'
import { SessionService } from 'ngx-better-auth'

@Component({
    // ...
})
export class SessionsComponent {
    private readonly sessionService = inject(SessionService)

    readonly sessions = this.sessionService.sessionsResource()
}
```

```html
@if (sessions.isLoading()) {
    <p>Loading sessions...</p>
} @else if (sessions.error()) {
    <p>Unable to load sessions.</p>
} @else {
    @for (session of sessions.value() ?? []; track session.token) {
        <p>{{ session.ipAddress }}</p>
    }
}
```

### Parameterized read resource

```ts
import { Component, inject, signal } from '@angular/core'
import { OrganizationService } from 'ngx-better-auth'

@Component({
    // ...
})
export class OrganizationComponent {
    private readonly organizationService = inject(OrganizationService)

    readonly organizationId = signal<string | undefined>(undefined)

    readonly organization = this.organizationService.fullOrganizationResource(() => {
        const organizationId = this.organizationId()
        return organizationId ? { organizationId, membersLimit: 20 } : undefined
    })

    selectOrganization(organizationId: string) {
        this.organizationId.set(organizationId)
    }
}
```

Returning `undefined` from the parameters function keeps the resource idle. Return `{}` when the endpoint supports loading with its default filters. Call `resource.reload()` to refresh it after a mutation.

### Follow the active organization

With `organizationClient()` configured, the active organization and member signals follow the shared Better Auth state. Better Auth refreshes these reads in the browser after the active organization changes. Create the signals once in a field initializer and use their `isPending`, `data`, and `error` properties in the template. [Better Auth active organization](https://better-auth.com/docs/plugins/organization#use-active-organization)

```ts
import { Component, inject } from '@angular/core'
import { OrganizationService } from 'ngx-better-auth'
import { firstValueFrom } from 'rxjs'

@Component({
  templateUrl: './organization-picker.component.html',
})
export class OrganizationPickerComponent {
  private readonly organizations = inject(OrganizationService)
  readonly activeOrganization = this.organizations.activeOrganizationSignal()
  readonly activeMember = this.organizations.activeMemberSignal()

  selectOrganization(organizationId: string) {
    return firstValueFrom(this.organizations.setActive({ organizationId }))
  }
}
```

## 🛡️ Guards
This library ships with guards to quickly set up route protection.

### Helpers
- `redirectUnauthorizedTo(['/login'])` → redirect if not logged in
- `redirectLoggedInTo(['/'])` → redirect if already logged in 
- `hasRole(['admin'], ['/unauthorized'])` → restrict access by role and redirect if not authorized
- `hasOrganizationRole(['owner', 'admin'], ['/unauthorized'])` → restrict access by active organization role
- `hasActiveOrganization(['/organization/select'])` → require an active organization member

### Usage in routes
```ts
import type { Routes } from '@angular/router'
import { redirectLoggedInTo, redirectUnauthorizedTo, hasRole, hasActiveOrganization } from 'ngx-better-auth'

export const routes: Routes = [
  {
    path: '',
    component: SomeComponent,
    canActivate: [redirectUnauthorizedTo()]
  },
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [hasRole(['admin'])]
  },
  {
    path: 'organization',
    component: OrganizationComponent,
    canActivate: [hasActiveOrganization(['/organization/select'])]
  },
  {
    path: 'organization/select',
    component: SelectOrganizationComponent,
    canActivate: [redirectUnauthorizedTo()]
  },
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [redirectLoggedInTo()]
  }
]
```

Pass a redirect factory to include the requested URL. Angular supplies the route and router state when the guard runs. Use `canActivateChild` on a parent route to apply the guard to its children. [Angular route guards](https://v20.angular.dev/guide/routing/route-guards#canactivatechild)

```ts
import { inject } from '@angular/core'
import { RedirectCommand, Router, type Routes } from '@angular/router'
import { redirectUnauthorizedTo } from 'ngx-better-auth'

const requireSignIn = redirectUnauthorizedTo((_route, state) => {
  const router = inject(Router)
  const login = router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
  return new RedirectCommand(login, { replaceUrl: true })
})

export const routes: Routes = [
  {
    path: 'workspace',
    canActivateChild: [requireSignIn],
    children: [{ path: 'projects', component: ProjectsComponent }],
  },
]
```

## ✅ Validators

The username availability validator uses the configured Better Auth client. It skips an empty or unchanged username and waits 500 ms by default. Pass a number or a function returning the delay in milliseconds as the third argument. A failed availability request leaves the field valid so the server can decide whether to accept the submitted username.

```ts
import { FormControl } from '@angular/forms'
import { inject } from '@angular/core'
import { UsernameService, usernameAvailableValidator } from 'ngx-better-auth'

const usernameService = inject(UsernameService)
const initialUsername = 'thomas-orgeval'

const usernameControl = new FormControl(initialUsername, {
  asyncValidators: [usernameAvailableValidator(usernameService, initialUsername, 0)],
  updateOn: 'blur',
})
```

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=thomasorgeval/ngx-better-auth&type=Date)](https://www.star-history.com/#thomasorgeval/ngx-better-auth&Date)
