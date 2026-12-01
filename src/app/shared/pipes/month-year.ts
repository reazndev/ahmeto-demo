import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18n, Lang } from '@core/i18n/i18n';

const FORMATS: Record<Lang, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }),
  de: new Intl.DateTimeFormat('de-CH', { month: 'short', year: 'numeric' }),
};

/** `'2026-08' | monthYear` → "Aug 2026" / "Aug. 2026". */
@Pipe({ name: 'monthYear', pure: false })
export class MonthYear implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(yearMonth: string): string {
    const [y, m] = yearMonth.split('-').map(Number);
    return FORMATS[this.i18n.lang()].format(new Date(y, m - 1, 1));
  }
}
