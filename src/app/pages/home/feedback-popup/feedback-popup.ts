import { Component, ElementRef, inject, isDevMode, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Toasts } from '@core/toast/toasts';
import { Tr } from '@shared/pipes/tr';
import { FeedbackSender } from './feedback-sender';
import { SourceOption, SourceSelect } from './source-select/source-select';

type Rating = 'up' | 'down';
type Status = 'idle' | 'sent';

const MAX_COMMENT = 1000;
/** `ng serve`: the form can be sent again and again, and nothing is remembered. */
const REPEATABLE = isDevMode();
/** Set once feedback went through, so the section shows the thank-you on later visits. */
const STORAGE_KEY = 'feedback';

const SOURCES: SourceOption[] = [
  { value: 'linkedin', label: { en: 'LinkedIn', de: 'LinkedIn' }, logo: 'linkedin' },
  { value: 'github', label: { en: 'GitHub profile', de: 'GitHub-Profil' }, logo: 'github' },
  { value: 'bootdev', label: { en: 'Boot.dev', de: 'Boot.dev' }, logo: 'bootdev' },
  {
    value: 'recruiting',
    label: { en: 'Recruiting / job application', de: 'Recruiting / Bewerbung' },
    logo: 'briefcase',
  },
  { value: 'search', label: { en: 'Search engine', de: 'Suchmaschine' }, logo: 'search' },
  { value: 'recommendation', label: { en: 'Recommendation', de: 'Empfehlung' }, logo: 'chat' },
  { value: 'other', label: { en: 'Other', de: 'Anderes' }, logo: 'more' },
];

function alreadySent(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'sent';
  } catch {
    return false;
  }
}

function rememberSent(): void {
  try {
    localStorage.setItem(STORAGE_KEY, 'sent');
  } catch {
    // Not remembered; the question shows again next visit.
  }
}

/**
 * Private feedback at the end of the home page. The rating question sits in the page; picking a
 * rating opens a centred modal with the optional follow-up questions and the send button.
 */
@Component({
  selector: 'app-feedback-popup',
  imports: [NgTemplateOutlet, SourceSelect, Tr],
  styleUrl: './feedback-popup.scss',
  templateUrl: './feedback-popup.html',
})
export class FeedbackPopup {
  protected readonly copy = {
    title: { en: 'What do you think of this portfolio?', de: 'Wie gefällt dir dieses Portfolio?' },
    impression: { en: 'Your impression?', de: 'Dein Eindruck?' },
    like: { en: 'I like it', de: 'Gefällt mir' },
    dislike: { en: 'Not quite', de: 'Nicht ganz' },
    // Modal heading, answering the rating that was picked.
    up: { en: 'Glad you like it!', de: 'Freut mich, dass es dir gefällt!' },
    down: { en: 'Thanks for being honest.', de: 'Danke für deine Ehrlichkeit.' },
    source: { en: 'Where did you discover this portfolio?', de: 'Wie bist du auf dieses Portfolio gestossen?' },
    optional: { en: '(optional)', de: '(optional)' },
    selectOption: { en: 'Select an option', de: 'Bitte wählen' },
    improve: { en: 'What could I improve?', de: 'Was könnte ich verbessern?' },
    placeholder: { en: 'One sentence is enough.', de: 'Ein Satz genügt.' },
    send: { en: 'Send feedback', de: 'Feedback senden' },
    cancel: { en: 'Cancel', de: 'Abbrechen' },
    close: { en: 'Close', de: 'Schliessen' },
    /** Pebble says it, in its speech bubble. */
    thanks: { en: 'Thank you!', de: 'Danke!' },
    sentRow: { en: 'Thanks for your feedback.', de: 'Danke für dein Feedback.' },
  };
  protected readonly sources = SOURCES;
  protected readonly maxComment = MAX_COMMENT;

  protected readonly rating = signal<Rating | null>(null);
  protected readonly source = signal('');
  protected readonly comment = signal('');
  protected readonly status = signal<Status>(!REPEATABLE && alreadySent() ? 'sent' : 'idle');
  /** The section keeps the question until the visitor actually sends something. */
  protected readonly done = signal(this.status() === 'sent');

  private readonly sender = inject(FeedbackSender);
  private readonly toasts = inject(Toasts);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Rating picked in the page: remember it and ask the rest in the modal. */
  protected pick(rating: Rating): void {
    this.rating.set(rating);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** Esc and the close buttons all end up here, via the dialog's close event. */
  protected onClosed(): void {
    if (this.status() === 'sent') this.done.set(true);
  }

  /** A click on the dimmed backdrop (the dialog element itself, outside the card) closes it. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  protected onComment(event: Event): void {
    this.comment.set((event.target as HTMLTextAreaElement).value.slice(0, MAX_COMMENT));
  }

  /**
   * The form completes at once: the modal closes and Pebble says thank you. Delivery (and
   * retrying) happens in the background.
   */
  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    const rating = this.rating();
    if (!rating || this.status() === 'sent') return;

    // Honeypot: hidden from people, bots fill it in. The backend rejects any value.
    const form = event.target as HTMLFormElement;
    const website = (form.elements.namedItem('website') as HTMLInputElement | null)?.value ?? '';

    this.toasts.show({ message: this.copy.thanks, tone: 'success', duration: 4000 });
    this.sender.send({
      rating,
      source: this.source() || null,
      comment: this.comment().trim() || null,
      website,
    });
    this.close();
    if (REPEATABLE) {
      // Start over with an empty form; the question stays on the page.
      this.rating.set(null);
      this.source.set('');
      this.comment.set('');
      return;
    }
    this.status.set('sent');
    rememberSent();
  }
}
