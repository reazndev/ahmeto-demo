import { Component, input } from '@angular/core';

/** Tags as boxed nodes with a square port on each side (inspo 02). */
@Component({
  selector: 'app-tag-list',
  styleUrl: './tag-list.scss',
  host: { role: 'list' },
  template: `
    @for (tag of tags(); track tag) {
      <span class="tag" role="listitem">{{ tag }}</span>
    }
  `,
})
export class TagList {
  readonly tags = input.required<readonly string[]>();
}
