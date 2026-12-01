import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, TitleStrategy } from '@angular/router';
import { I18nTitleStrategy } from '@core/i18n/title-strategy';
import { PixelAssembly } from '@shared/pixel-assembly/assembly';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: I18nTitleStrategy },
    // Created up front so it sees the first navigation and reveals the page after it.
    provideAppInitializer(() => void inject(PixelAssembly)),
  ],
};
