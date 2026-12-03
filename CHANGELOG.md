# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [1.7.2] - 2026-12-03

### Fixed

- Confirm TOTP enrollment when Better Auth rotates the session and returns the previous token.
- Retry the session lookup once on HTTP 503 after an authentication command succeeds.

## [1.7.1] - 2026-12-03

### Breaking changes

- Authentication commands return the session when one was created and expose separate results for sign-up without a session, a second-factor challenge, and OAuth redirection. This also affects the email branch of `UsernameService.signIn` and `GenericOauthService.signIn`.
- `AuthService.session` is read-only. Use `refreshSession()` to refresh it and read the session status and error signals to distinguish the initial check, an anonymous visitor, and a failed session request.
- Resource factories called outside an Angular injection context require an explicit `Injector`. Resources use the caller's injector for automatic cleanup and cancel requests when Angular invalidates a load.

### Changed

- Guard helpers accept Angular redirect results, and the `canActivate` wrapper accepts native `CanActivateFn` guards.
- `configureBetterAuth` exposes an injection token for the shared Better Auth client with plugin and field inference.
- Username availability uses the configured Better Auth transport. It no longer requires Angular's `HttpClient` setup.
- The username availability validator accepts a fixed or dynamically evaluated debounce delay and defaults to 500 ms.

### Deprecated

- Deprecated `EmailOtpService.createVerificationOtp` and `getVerificationOtp`. Use `sendVerificationOtp` to send a code and submit the entered code to the method for the current flow. Server-only generation and retrieval are available through Better Auth's `auth.api`. [Better Auth Email OTP flow](https://better-auth.com/docs/plugins/email-otp#usage)

### Fixed

- Synchronized the shared session after email sign-in, sign-out, and two-factor verification.
- Made the username optional for email registration and report successful sign-ups that do not start a session.
- Exposed the second-factor challenge during email sign-in and propagated OTP and TOTP verification errors.
- Returned the authorization URL when manual OAuth redirection is requested.
- Made username and email OTP sign-ins return a single result and propagate credential errors. Username sign-in also exposes the two-factor challenge.
- Made account deletion report when a confirmation email was sent or when the account was deleted.
- Forwarded Admin user filters, sorting, and pagination to Better Auth for both the Observable and resource.
- Sent magic-link verification parameters in the GET query.
- Exposed the full organization details and allowed clearing the active organization with `organizationId: null`.
- Resolved the auth endpoint inside Angular DI so same-origin setup works without browser globals and absolute endpoint paths are preserved.
- Kept optional peer types out of the root package declarations and checked the packed package in a consumer without optional peers.
- Moved the organization guard scenarios into the packed consumer smoke test.

### Documentation

- Documented email and password setup, a development proxy, and cross-origin cookie sessions.

## [1.6.2] - 2026-06-19

### Added

- Added `hasOrganizationRole(...)` to guard routes by Better Auth organization roles scoped to the active organization member.
- Added `hasActiveOrganization(...)` to guard routes that require an active organization member.
- Added guard coverage for owner/admin access, rejected members, missing active members, custom redirects, `UrlTree` redirects, and multi-role organization members.

### Documentation

- Documented organization-aware route guard usage in the README.

## [1.6.1] - 2026-06-19

### Added

- Added Angular `resource` factories for GET/list-style reads while keeping existing `Observable` methods.
- Added shared Better Auth read helpers to keep Observable and resource error mapping consistent.
- Added resource factories for sessions, accounts, passkeys, organization reads, and admin reads.

### Documentation

- Documented zoneless-friendly resource usage with simple and parameterized examples.

## [1.6.0] - 2026-06-18

### Added

- Added the Better Auth 1.6 compatibility line for `ngx-better-auth`.
- Added `@better-auth/passkey` as an optional peer dependency for `PasskeyService`.
- Added migration documentation for Better Auth 1.6, SIWE, and Passkey users.

### Changed

- Changed the Better Auth peer dependency to `>=1.6.10 <1.7.0`.
- Updated development validation dependencies to `better-auth@1.6.19` and `@better-auth/passkey@1.6.19`.
- Updated `SiweService.getNonce(...)` to call Better Auth's `siwe.getNonce(...)` client API.
- Updated Passkey types to import from `@better-auth/passkey` after Better Auth's package split.
- Updated `provideBetterAuth(...)` to use Better Auth client options instead of server options.
- Removed the Karma/Jasmine test setup from the project configuration.

### Fixed

- Propagated Better Auth client errors from auth service methods instead of silently ignoring them.
- Fixed package typings that previously exposed non-nameable Better Auth internal client types.

### Migration Notes

- `better-auth@1.6.10` is the minimum supported version because earlier `1.6.x` releases do not expose `siwe.getNonce` / `/siwe/get-nonce`.
- If you use Passkey, install the split package and update client imports:

```bash
pnpm add @better-auth/passkey
```

```ts
import { passkeyClient } from "@better-auth/passkey/client";
```

[Unreleased]: https://github.com/thomasorgeval/ngx-better-auth/compare/v1.7.2...HEAD
[1.7.2]: https://github.com/thomasorgeval/ngx-better-auth/compare/v1.7.1...v1.7.2
[1.7.1]: https://github.com/thomasorgeval/ngx-better-auth/compare/v1.7.0...v1.7.1
[1.6.2]: https://github.com/thomasorgeval/ngx-better-auth/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/thomasorgeval/ngx-better-auth/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/thomasorgeval/ngx-better-auth/compare/v0.11.0...v1.6.0
