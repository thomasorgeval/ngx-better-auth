# Agent Notes

## Repo Shape
- This is a single Angular library package, not an app workspace; `angular.json` has one library project rooted at `.` with sources in `src/`.
- Public package exports flow through `src/public-api.ts`; add new exported services/models/guards/validators there via the relevant `src/lib/**/index.ts` barrel.
- `ng-packagr` builds from `ng-package.json` into `dist/ngx-better-auth`; `dist/`, `.angular/`, and `node_modules/` are generated/ignored.

## Commands
- Use pnpm; `packageManager` is `pnpm@11.9.0` and CI runs Node 24.
- Primary verification: `pnpm build` (`ng build`, production/partial compilation by default).
- Watch build: `pnpm watch`.
- Run `pnpm compat:better-auth --default` for the packed consumer checks, including guards and installs with and without optional peers. Pass explicit versions to narrow the matrix, `--core-only` for the install without optional peers, or `--skip-build` after a fresh `pnpm build`.

## Compatibility Boundaries
- Peer range is Angular `>=20.0.0`, Better Auth `>=1.7.0 <1.8.0`, RxJS `>=7.8.0`.
- Better Auth package plugins are optional peer dependencies; keep their imports isolated to their secondary entrypoint services or compatibility smoke code.
- Better Auth 1.7 removed its SCIM browser client. SCIM provisioning belongs in server code and has no Angular service or secondary entrypoint here.
- CI runs `pnpm compat:better-auth --default` on pushes/PRs to `main`; scheduled runs also include `latest` even outside the peer range and are allowed to fail.

## Implementation Conventions
- `provideBetterAuth()` supplies `BETTER_AUTH_CONFIG_TOKEN` and `AuthService`. `configureBetterAuth()` also exposes a typed token for the shared DI client.
- Preserve same-origin proxy setup in [the auth configuration](src/lib/better-auth-config.ts). A relative or missing `baseURL` uses the request or browser origin with the configured `basePath`.
- Plugin services validate the expected dynamic client property in their constructor with `validatePlugin(client, '<property>')`; follow that pattern for new plugin wrappers. `GenericOauthService` is a compatibility facade over the core social sign-in and account-linking APIs rather than a plugin wrapper.
- Read/list APIs generally expose both an `Observable` method and an Angular `ResourceRef` factory; mutations remain `Observable` workflows.
- Existing Angular style guidance lives in `.github/copilot-instructions.md`; notable local rules are `inject()` over constructor injection and do not set `standalone: true` explicitly.

## Formatting And Release Gotchas
- Prettier uses 2 spaces and print width 120; TypeScript uses single quotes and no semicolons.
- `update.sh <version>` edits `package.json`, commits, tags, and pushes to `main`; do not run it unless the user explicitly asks for a release.
- Tags matching `v*` publish `dist/ngx-better-auth` to npm; tags matching `v*.*.*`/`v*.*.*-beta.*` also create GitHub releases.
