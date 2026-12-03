import assert from 'node:assert/strict'
import '@angular/compiler'
import { Injector, runInInjectionContext } from '@angular/core'
import { RedirectCommand, Router, UrlTree } from '@angular/router'
import { OrganizationService, hasActiveOrganization, hasOrganizationRole } from 'ngx-better-auth'
import { firstValueFrom, of, throwError, timeout } from 'rxjs'

const unauthorized = new UrlTree()
const organizationPicker = new UrlTree()
const redirect = new RedirectCommand(organizationPicker, { replaceUrl: true })

async function evaluate(guard, member$, expectedResult, expectedCommands) {
  const commandsSeen = []
  const injector = Injector.create({
    providers: [
      { provide: OrganizationService, useValue: { getActiveMember: () => member$ } },
      {
        provide: Router,
        useValue: {
          createUrlTree(commands) {
            commandsSeen.push(commands)
            return unauthorized
          },
        },
      },
    ],
  })

  try {
    const result = runInInjectionContext(injector, guard)
    assert.equal(await firstValueFrom(result.pipe(timeout(1000))), expectedResult)
    assert.deepEqual(commandsSeen, expectedCommands === undefined ? [] : [expectedCommands])
  } finally {
    injector.destroy()
  }
}

const roles = ['owner', 'admin']
for (const role of ['owner', 'admin', ['member', 'admin'], 'member, admin']) {
  await evaluate(hasOrganizationRole(roles), of({ role }), true)
}

await evaluate(hasOrganizationRole(roles), of({ role: 'member' }), unauthorized, ['/unauthorized'])
await evaluate(hasOrganizationRole(roles), of(null), unauthorized, ['/unauthorized'])
await evaluate(hasOrganizationRole(roles, ['/organization/select']), of(null), unauthorized, ['/organization/select'])
await evaluate(hasOrganizationRole(roles, organizationPicker), of({ role: 'member' }), organizationPicker)
await evaluate(hasOrganizationRole(roles, redirect), of({ role: 'member' }), redirect)
await evaluate(hasActiveOrganization(redirect), of({ role: 'member' }), true)
await evaluate(hasActiveOrganization(redirect), of(null), redirect)

const failedLookup = throwError(() => new Error('Membership request failed'))
await evaluate(hasOrganizationRole(roles, redirect), failedLookup, redirect)
await evaluate(hasActiveOrganization(redirect), failedLookup, redirect)

console.log('organization guards ok')
