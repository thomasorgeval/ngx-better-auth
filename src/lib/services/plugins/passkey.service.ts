import { inject, Injectable, type Injector, type ResourceRef } from '@angular/core'
import { defer, map, Observable } from 'rxjs'
import { MainService } from '../main.service'
import { validatePlugin } from '../../utils/validate-plugin'

// Keep the root entry point usable without the optional passkey peer.
// The packed consumer fixture compares this payload with Better Auth's Passkey type.
type Passkey = {
  id: string
  name?: string | undefined
  publicKey: string
  userId: string
  credentialID: string
  counter: number
  deviceType: 'singleDevice' | 'multiDevice'
  backedUp: boolean
  transports?: string | undefined
  createdAt: Date
  aaguid?: string | undefined
}

@Injectable({ providedIn: 'root' })
export class PasskeyService {
  private readonly mainService = inject(MainService)

  passkey: any

  constructor() {
    const client = this.mainService.authClient as { passkey?: any }
    validatePlugin(client, 'passkey')
    this.passkey = client.passkey
  }

  addPasskey(data: {
    name?: string
    authenticatorAttachment?: AuthenticatorAttachment
  }): Observable<{ passkey: Passkey }> {
    return defer(() => this.passkey.addPasskey(data)).pipe(
      map((data) => this.mainService.mapData<{ passkey: Passkey }>(data as any)),
    )
  }

  signIn(
    data: {
      autoFill?: boolean
      extensions?: AuthenticationExtensionsClientInputs
      returnWebAuthnResponse?: boolean
    } = {},
  ): Observable<unknown> {
    return defer(() => (this.mainService.authClient.signIn as any).passkey(data))
  }

  listUserPasskeys(): Observable<Passkey[]> {
    return this.mainService.read<Passkey[]>(() => this.passkey.listUserPasskeys())
  }

  userPasskeysResource(injector?: Injector): ResourceRef<Passkey[] | undefined> {
    return this.mainService.readResource<Passkey[]>(
      (signal) => this.passkey.listUserPasskeys({ fetchOptions: { signal } }),
      injector,
    )
  }

  deletePasskey(data: { id: string }): Observable<{ status: boolean }> {
    return defer(() => this.passkey.deletePasskey(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  updatePasskey(data: { id: string; name: string }): Observable<{ passkey: Passkey }> {
    return defer(() => this.passkey.updatePasskey(data)).pipe(
      map((data) => this.mainService.mapData<{ passkey: Passkey }>(data as any)),
    )
  }
}
