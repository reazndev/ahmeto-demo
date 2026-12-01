import { Localized } from '@core/i18n/i18n';
import { LegalDocument } from '@shared/components/legal-doc/legal-doc';

const EMAIL = '<a href="mailto:ahmetfarukilhan@proton.me">ahmetfarukilhan@proton.me</a>';

// Text from ahmet-portfolio.ch/impressum.html (German original, English as on the live site).
export const LEGAL_NOTICE: Localized<LegalDocument> = {
  de: {
    title: 'Impressum',
    sections: [
      {
        heading: 'Verantwortlich für den Inhalt',
        paragraphs: ['Ahmet Faruk Ilhan', 'Aargau, Schweiz', `E-Mail: ${EMAIL}`],
      },
      {
        heading: 'Hinweis zur Adresse',
        paragraphs: [
          'Diese Website ist ein persönliches Portfolio. Aus Gründen des Persönlichkeitsschutzes wird keine private Wohnadresse öffentlich auf der Website veröffentlicht. Für berechtigte Anfragen ist eine Kontaktaufnahme per E-Mail möglich.',
        ],
      },
      {
        heading: 'Haftung für Inhalte und Links',
        paragraphs: [
          'Die Inhalte dieser Website wurden sorgfältig erstellt. Für die Richtigkeit, Vollständigkeit und Aktualität der Inhalte kann jedoch keine Gewähr übernommen werden. Diese Website enthält Links zu externen Websites, auf deren Inhalte kein Einfluss besteht.',
        ],
      },
      {
        heading: 'Datenschutz',
        paragraphs: [
          'Informationen zur Verarbeitung personenbezogener Daten stehen in der <a href="/privacy">Datenschutzerklärung</a>.',
        ],
      },
    ],
    updated: 'Stand: Mai 2026',
  },
  en: {
    title: 'Legal notice',
    sections: [
      {
        heading: 'Responsible for the content',
        paragraphs: ['Ahmet Faruk Ilhan', 'Aargau, Switzerland', `Email: ${EMAIL}`],
      },
      {
        heading: 'Address notice',
        paragraphs: [
          'This website is a personal portfolio. To protect personal privacy, no private residential address is published on the website. Legitimate enquiries can be made by email.',
        ],
      },
      {
        heading: 'Liability for content and links',
        paragraphs: [
          'The content of this website has been prepared with care. However, no guarantee can be given for its accuracy, completeness or timeliness. This website contains links to external websites whose content is outside our control.',
        ],
      },
      {
        heading: 'Privacy',
        paragraphs: [
          'Information about the processing of personal data is available in the <a href="/privacy">privacy policy</a>.',
        ],
      },
    ],
    updated: 'Last updated: May 2026',
  },
};
