import { inject, Injectable } from '@angular/core'
import { MainService } from '../main.service'

@Injectable({ providedIn: 'root' })
export class LastLoginMethodService {
  private readonly mainService = inject(MainService)

  constructor() {
    this.mainService.validatePlugin('last-login-method-client')
  }

  getLastUsedLoginMethod(): string | null {
    return this.mainService.authClient.getLastUsedLoginMethod()
  }

  clearLastUsedLoginMethod(): void {
    this.mainService.authClient.clearLastUsedLoginMethod()
  }

  isLastUsedLoginMethod(method: string): boolean {
    return this.mainService.authClient.isLastUsedLoginMethod(method)
  }
}
