import { inject, Injectable, type Injector, type ResourceRef } from '@angular/core'
import { MainService } from '../main.service'

export type OpenAPISchema = {
  openapi: string
  info: Record<string, unknown>
  paths: Record<string, unknown>
  components?: Record<string, unknown>
  [key: string]: unknown
}

@Injectable({ providedIn: 'root' })
export class OpenApiService {
  private readonly mainService = inject(MainService)

  schema() {
    return this.mainService.read<OpenAPISchema>(() =>
      this.mainService.authClient.$fetch('/open-api/generate-schema', { method: 'GET' }),
    )
  }

  schemaResource(injector?: Injector): ResourceRef<OpenAPISchema | undefined> {
    return this.mainService.readResource<OpenAPISchema>(
      (signal) => this.mainService.authClient.$fetch('/open-api/generate-schema', { method: 'GET', signal }),
      injector,
    )
  }

  referenceUrl(path = '/reference'): string {
    return `${this.mainService.url}${path.startsWith('/') ? path : `/${path}`}`
  }
}
