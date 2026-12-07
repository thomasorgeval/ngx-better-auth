# ngx-better-auth

An Angular 20+ wrapper for Better Auth with sign-in and sign-up flows, session signals, and route guards. [Better Auth](https://github.com/better-auth/better-auth)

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

Use the [email sign-in and sign-up flows](#email-authentication) in your forms.

### Development proxy

For a Better Auth dev server on port 3000, save this as `src/proxy.conf.json` and run `ng serve --proxy-config src/proxy.conf.json`. Keep `provideBetterAuth()` and configure the server with the Angular origin so generated links use it. If you change the auth path, update both the proxy and `basePath`. [Angular CLI proxy configuration](https://angular.dev/tools/cli/serve#proxying-to-a-backend-server)

```json
{
  "/api/auth/**": { "target": "http://localhost:3000" }
}
```

### Cookie sessions across origins

Set `baseURL` to the auth origin or full endpoint, add the app origin to Better Auth's `trustedOrigins`, and allow credentialed CORS from that origin. A same-origin proxy keeps cookies available when browsers block cross-site cookies. [Better Auth cross-origin setup](https://better-auth.com/docs/integrations/effect#cross-origin-requests), [cross-site cookies](https://better-auth.com/docs/concepts/cookies#cross-site-cookies)

### Server rendering

During SSR, same-origin setup uses Angular's incoming `REQUEST`. Set an absolute `baseURL` outside that context. The client session resolves in the browser. Incoming cookies require explicit forwarding for server-side checks. Use client rendering for routes protected by these guards, or check the session separately on the server. [Angular rendering modes and request context](https://v20.angular.dev/guide/ssr#accessing-request-and-response-via-di)

### Inject the typed Better Auth client

```ts
import { inject } from '@angular/core'
import { usernameClient } from 'better-auth/client/plugins'
import { configureBetterAuth } from 'ngx-better-auth'

export const auth = configureBetterAuth({ plugins: [usernameClient()] })
export const injectAuthClient = () => inject(auth.client)
```

Register `auth.providers` in `ApplicationConfig` or `Route.providers` and call `injectAuthClient()` in an injection context. Add plugin services that need a route-specific client, such as `OrganizationService`, to the same route providers. [Angular route providers](https://v20.angular.dev/api/router/Route#providers)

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

Inject `AuthService` for the shared `session()`, `user()`, and `isLoggedIn()` signals. `sessionStatus()` returns `pending`, `authenticated`, `unauthenticated`, or `error`. Commands that open or close a session wait for confirmation. Use `sessionError()` for lookup errors, `isSessionRefetching()` during a refresh, and `refreshSession()` to retry the lookup.

## Email authentication

Import `injectLoginFlow` and `injectSignUpFlow` from `ngx-better-auth` and call them in component field initializers. Use `state().step` to select the view, `state().pending` to disable buttons, and `state().error` to display an error.

### Sign in with two-factor authentication

Add `readonly login = injectLoginFlow()` to your component, then call `login.signIn({ email, password })` on form submit. For 2FA, add `twoFactor()` on the server and `twoFactorClient()` to the Angular provider's `plugins` array. Leave the automatic 2FA redirect unset to display the challenge inline. [Better Auth two-factor setup](https://better-auth.com/docs/plugins/2fa#installation)

| `login.state().step` | What the template does |
| --- | --- |
| `credentials` | Show the sign-in form. |
| `choose-method` | Render `state.methods` and call `login.selectMethod(method)` on selection. Choosing `otp` sends the code. |
| `code` | Submit with `login.verifyCode({ code })`. Call `login.selectMethod('otp')` to resend an OTP, or `login.reset()` to start over. |
| `authenticated` | Continue to your app with the confirmed session. |

### Sign up with email

Add this field to a component with `ReactiveFormsModule` and a reactive form named `form` containing `name`, `email`, and `password`.

```ts
readonly registration = injectSignUpFlow({ requireEmailVerification: true })
```

Set `requireEmailVerification` to match `emailAndPassword.requireEmailVerification` on your Better Auth server. It defaults to `false`. When the server returns no session, the flow shows `verify-email` if verification is required and `sign-in` otherwise. Configure the verification email on the server. [Better Auth email verification](https://better-auth.com/docs/authentication/email-password#email-verification)

```html
@let state = registration.state();
@switch (state.step) {
  @case ('form') {
    <form [formGroup]="form" (ngSubmit)="registration.signUp(form.getRawValue())">
      <label>Name <input formControlName="name" autocomplete="name" required /></label>
      <label>Email <input type="email" formControlName="email" autocomplete="email" required /></label>
      <label>Password <input type="password" formControlName="password" autocomplete="new-password" required /></label>
      <button type="submit" [disabled]="state.pending || form.invalid">Create account</button>
    </form>
  }
  @case ('verify-email') { <p>Check your inbox for a verification link.</p> }
  @case ('sign-in') { <a href="/login">Sign in</a> }
  @case ('authenticated') { <p>Signed in.</p> }
}
@if (state.error) { <p role="alert">Sign-up failed. Try again.</p> }
```

## ⚡ Signal resources for reads

Read methods expose observables and Angular resource factories. Create resources in a field initializer, or pass an `Injector` as the last argument when calling from outside an injection context. Angular cancels the request when the resource is destroyed or its parameters change. [Angular resources](https://v20.angular.dev/api/core/resource)

```ts
readonly sessions = inject(SessionService).sessionsResource()
readonly organization = inject(OrganizationService).fullOrganizationResource(() => {
  const organizationId = this.organizationId()
  return organizationId ? { organizationId } : undefined
})
```

Read `isLoading()`, `error()`, and `value()` in the template. Returning `undefined` from the parameters function keeps a resource idle. Call `reload()` after a mutation.

| Service | Resource factories |
| --- | --- |
| `AccountService` | `accountsResource` |
| `AdminService` | `usersResource`, `userSessionsResource` |
| `MultiSessionService` | `deviceSessionsResource` |
| `OrganizationService` | `organizationsResource`, `fullOrganizationResource`, `invitationResource`, `invitationsResource`, `userInvitationsResource`, `activeMemberResource`, `activeMemberRoleResource`, `rolesResource`, `teamsResource`, `userTeamsResource`, `teamMembersResource` |
| `PasskeyService` | `userPasskeysResource` |
| `SessionService` | `sessionsResource` |
| `StripeService` | `listResource` |

### Follow the active organization

With `organizationClient()` configured, create `activeOrganizationSignal()` and `activeMemberSignal()` from `OrganizationService` in a field initializer. Read their `isPending`, `data`, and `error` properties. Better Auth refreshes these reads as the active organization changes. [Better Auth active organization](https://better-auth.com/docs/plugins/organization#use-active-organization)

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
