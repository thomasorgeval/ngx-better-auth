import assert from 'node:assert/strict'
import '@angular/compiler'
import { Injector, runInInjectionContext } from '@angular/core'
import { DefaultUrlSerializer, RedirectCommand, Router } from '@angular/router'
import { OrganizationService, hasActiveOrganization, hasOrganizationRole } from 'ngx-better-auth'
import { firstValueFrom, of, throwError, timeout } from 'rxjs'

const serializer = new DefaultUrlSerializer()
const organizationPicker = serializer.parse('/organization/select')
const redirect = new RedirectCommand(organizationPicker, { replaceUrl: true })

async function evaluate(guard, member$, expectedResult) {
  const injector = Injector.create({
    providers: [
      { provide: OrganizationService, useValue: { getActiveMember: () => member$ } },
      {
        provide: Router,
        useValue: {
          createUrlTree(commands) {
            return serializer.parse(commands.join('/'))
          },
        },
      },
    ],
  })

  try {
    const result = runInInjectionContext(injector, guard)
    const outcome = await firstValueFrom(result.pipe(timeout(1000)))
    assert.equal(typeof expectedResult === 'string' ? serializer.serialize(outcome) : outcome, expectedResult)
  } finally {
    injector.destroy()
  }
}

const roles = ['owner', 'admin']
for (const role of ['owner', 'admin', ['member', 'admin'], 'member, admin']) {
  await evaluate(hasOrganizationRole(roles), of({ role }), true)
}

await evaluate(hasOrganizationRole(roles), of({ role: 'member' }), '/unauthorized')
await evaluate(hasOrganizationRole(roles), of(null), '/unauthorized')
await evaluate(hasOrganizationRole(roles, ['/organization/select']), of(null), '/organization/select')
await evaluate(hasOrganizationRole(roles, organizationPicker), of({ role: 'member' }), organizationPicker)
await evaluate(hasOrganizationRole(roles, redirect), of({ role: 'member' }), redirect)
await evaluate(hasActiveOrganization(redirect), of({ role: 'member' }), true)
await evaluate(hasActiveOrganization(redirect), of(null), redirect)

const failedLookup = throwError(() => new Error('Membership request failed'))
await evaluate(hasOrganizationRole(roles, redirect), failedLookup, redirect)
await evaluate(hasActiveOrganization(redirect), failedLookup, redirect)

console.log('organization guards ok')
