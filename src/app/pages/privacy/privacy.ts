import { Component } from '@angular/core';
import { LegalDoc } from '@shared/components/legal-doc/legal-doc';
import { PRIVACY } from './privacy.copy';

@Component({
  selector: 'app-privacy',
  imports: [LegalDoc],
  template: `<app-legal-doc [doc]="doc" />`,
})
export class Privacy {
  protected readonly doc = PRIVACY;
}
