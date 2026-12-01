import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18n, Localized } from '@core/i18n/i18n';

/** `{{ project.summary | tr }}`: the value for the current language. Impure so it follows switches. */
@Pipe({ name: 'tr', pure: false })
export class Tr implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform<T>(value: Localized<T>): T {
    return value[this.i18n.lang()];
  }
}
