import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { I18n, Localized } from '@core/i18n/i18n';
import { PixelLogo } from '@shared/components/pixel-logo/pixel-logo';
import { LogoName } from '@shared/pixel';
import { Tr } from '@shared/pipes/tr';

/** An option with its icon, a pixelated vector logo (see LOGOS). */
export interface SourceOption {
  value: string;
  label: Localized;
  logo?: LogoName;
}

let nextId = 0;

/**
 * A select-only combobox in the pixel style: a key that opens a list of options with icon tiles.
 * The list is a popover, so it sits in the top layer above the modal and is never clipped by it.
 * Keyboard: arrows, Home/End, Enter/Space, Esc, and type-ahead, focus stays on the key.
 */
@Component({
  selector: 'app-source-select',
  imports: [NgTemplateOutlet, PixelLogo, Tr],
  styleUrl: './source-select.scss',
  templateUrl: './source-select.html',
  host: { '(document:pointerdown)': 'onOutside($event)', '(window:resize)': 'hide()' },
})
export class SourceSelect {
  readonly options = input.required<readonly SourceOption[]>();
  /** Shown in the key while nothing is chosen. */
  readonly placeholder = input.required<Localized>();
  readonly labelledBy = input<string>();
  readonly value = model('');

  protected readonly id = `source-select-${nextId++}`;
  protected readonly isOpen = signal(false);
  protected readonly active = signal(0);
  protected readonly items = computed(() => this.options());
  protected readonly selected = computed(() => this.options().find((o) => o.value === this.value()));

  private readonly i18n = inject(I18n);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly onScroll = () => this.hide();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  protected toggle(): void {
    if (this.isOpen()) this.hide();
    else this.show();
  }

  protected choose(index: number): void {
    // Picking the chosen option again clears the answer (it is optional).
    const value = this.items()[index].value;
    this.value.set(value === this.value() ? '' : value);
    this.hide();
    this.trigger().nativeElement.focus();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const last = this.items().length - 1;
    const open = this.isOpen();
    let handled = true;

    switch (event.key) {
      case 'ArrowDown':
        if (open) this.moveTo(Math.min(last, this.active() + 1));
        else this.show();
        break;
      case 'ArrowUp':
        if (open) this.moveTo(Math.max(0, this.active() - 1));
        else this.show();
        break;
      case 'Home':
        if (open) this.moveTo(0);
        else handled = false;
        break;
      case 'End':
        if (open) this.moveTo(last);
        else handled = false;
        break;
      case 'Enter':
      case ' ':
        if (open) this.choose(this.active());
        else this.show();
        break;
      case 'Escape':
        // Close the list only; preventDefault keeps the modal around it open.
        if (open) {
          this.hide();
          event.stopPropagation();
        } else handled = false;
        break;
      case 'Tab':
        this.hide();
        handled = false;
        break;
      default:
        handled = this.typeahead(event);
    }
    if (handled) event.preventDefault();
  }

  protected onOutside(event: PointerEvent): void {
    if (this.isOpen() && !this.host.contains(event.target as Node)) this.hide();
  }

  protected hide(): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    removeEventListener('scroll', this.onScroll, true);
    const list = this.list().nativeElement;
    if (list.matches(':popover-open')) list.hidePopover();
  }

  private show(): void {
    const index = Math.max(0, this.items().findIndex((o) => o.value === this.value()));
    this.active.set(index);
    this.isOpen.set(true);

    const list = this.list().nativeElement;
    list.showPopover();
    this.place(list);
    list.children[index]?.scrollIntoView({ block: 'nearest' });
    // The list is placed once; scrolling anything would leave it behind, so close instead.
    addEventListener('scroll', this.onScroll, true);
  }

  /** Under the key, as wide as it; above it when there is no room below. */
  private place(list: HTMLElement): void {
    const gap = 4;
    const r = this.trigger().nativeElement.getBoundingClientRect();
    const height = list.offsetHeight;
    const below = innerHeight - r.bottom - gap;
    const top = below >= height || below >= r.top ? r.bottom + gap : r.top - gap - height;
    list.style.left = `${Math.round(r.left)}px`;
    list.style.top = `${Math.round(Math.max(gap, top))}px`;
    list.style.width = `${Math.round(r.width)}px`;
  }

  private moveTo(index: number): void {
    this.active.set(index);
    this.list().nativeElement.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  /** A letter jumps to the next option starting with it. */
  private typeahead(event: KeyboardEvent): boolean {
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return false;
    const key = event.key.toLowerCase();
    const items = this.items();
    const from = this.isOpen() ? this.active() : items.findIndex((o) => o.value === this.value());
    for (let step = 1; step <= items.length; step++) {
      const i = (from + step + items.length) % items.length;
      if (items[i].value && this.i18n.pick(items[i].label).toLowerCase().startsWith(key)) {
        if (this.isOpen()) this.moveTo(i);
        else this.value.set(items[i].value);
        return true;
      }
    }
    return false;
  }
}
