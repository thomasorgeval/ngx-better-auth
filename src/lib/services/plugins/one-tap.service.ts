import { inject, Injectable } from '@angular/core'
import { defer } from 'rxjs'
import { MainService } from '../main.service'

@Injectable({ providedIn: 'root' })
export class OneTapService {
  private readonly mainService = inject(MainService)

  oneTap: any

  constructor() {
    const client = this.mainService.authClient as { oneTap?: any }
    this.mainService.validatePlugin('one-tap')
    this.oneTap = client.oneTap
  }

  signIn(data?: {
    fetchOptions?: {
      onSuccess: () => void
    }
    callbackURL?: string
    onPromptNotification?: (notification: any) => void
  }) {
    return defer(() => this.oneTap(data))
  }
}
