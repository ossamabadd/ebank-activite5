import { ApplicationConfig, LOCALE_ID, inject, provideAppInitializer } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { bearerInterceptor, SessionService } from './session.service';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideAppInitializer(() => inject(SessionService).initialize()),
    provideHttpClient(withInterceptors([bearerInterceptor])),
    { provide: LOCALE_ID, useValue: 'fr-FR' },
  ],
};
