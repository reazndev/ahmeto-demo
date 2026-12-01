import { Component } from '@angular/core';
import { LegalDoc } from '@shared/components/legal-doc/legal-doc';
import { LEGAL_NOTICE } from './legal-notice.copy';

@Component({
  selector: 'app-legal-notice',
  imports: [LegalDoc],
  template: `<app-legal-doc [doc]="doc" />`,
})
export class LegalNotice {
  protected readonly doc = LEGAL_NOTICE;
}
