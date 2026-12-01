import { Localized } from '@core/i18n/i18n';
import { LegalDocument } from '@shared/components/legal-doc/legal-doc';

const CF = 'https://www.cloudflare.com/policies/privacy/';
const ext = (text: string) => `<a href="${CF}" target="_blank" rel="noopener">${text}</a>`;

// Text from ahmet-portfolio.ch/datenschutz.html (German original, English as on the live site).
export const PRIVACY: Localized<LegalDocument> = {
  de: {
    title: 'Datenschutzerklärung',
    sections: [
      {
        heading: 'Hosting und Schutz über Cloudflare',
        paragraphs: [
          'Diese Website wird über Cloudflare bereitgestellt und geschützt. Cloudflare dient als Content Delivery Network (CDN) und Sicherheitsdienst. Dabei können insbesondere IP-Adresse, Datum und Uhrzeit, angeforderte Dateien, Browser- und Verbindungsinformationen, Herkunftsland, Statuscodes sowie ähnliche technische Daten verarbeitet werden.',
          'Die Verarbeitung dient der sicheren und zuverlässigen Bereitstellung, der Abwehr missbräuchlicher Zugriffe, der Fehleranalyse und der technischen Überwachung der Website.',
          `Anbieter: Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA. Weitere Informationen stehen in der ${ext('Datenschutzerklärung von Cloudflare')}.`,
        ],
      },
      {
        heading: 'Konservative Besucheranalyse',
        paragraphs: [
          'Die Website zählt nicht bereits den Seitenabruf. Ein Aufruf kann erst nach sichtbarer Nutzung der Seite und einer erfolgreichen Browserbestätigung als Seitenaufruf gespeichert werden. Besucher mit aktiviertem Do Not Track oder Global Privacy Control werden nicht in diese Analyse aufgenommen.',
          'Gespeichert werden nur der aufgerufene Seitenpfad, Datum und Uhrzeit, der Hostname des Referrers, die Bestätigungsmethode und ein nicht rückrechenbarer Besucher-Hash, der täglich wechselt. Rohe IP-Adressen, vollständige Referrer-URLs und User-Agent-Strings werden nicht in der Besucherstatistik gespeichert. Wiederholte Bestätigungen derselben Seite und desselben Besucher-Tags werden nur einmal gezählt. Die Daten werden spätestens nach 90 Tagen gelöscht.',
          'Abgelehnte Zugriffe werden nicht als einzelne Datensätze gespeichert. Stattdessen werden ausschliesslich anonyme Tageszähler geführt, zum Beispiel für bekannte Bots, fehlende Browserbestätigungen, ungültige Seeds, fehlgeschlagene Turnstile-Prüfungen oder Rate-Limits.',
        ],
      },
      {
        heading: 'Cloudflare Turnstile',
        paragraphs: [
          'Zur Unterscheidung plausibler Browsernutzung von automatisierten Zugriffen verwendet die Website Cloudflare Turnstile im verwalteten Modus. Das Turnstile-Skript wird erst nach sichtbarer Nutzung der Seite geladen. Es wertet technische Signale des Browsers und der Netzwerkverbindung aus und erzeugt einen kurzlebigen, einmal verwendbaren Bestätigungstoken.',
          'Der Token und die aktuelle IP-Adresse werden vom Backend an die Siteverify-Schnittstelle von Cloudflare übermittelt. Das Backend prüft zusätzlich den erwarteten Hostnamen und die Aktion <code>portfolio_analytics</code>. Turnstile-Tokens und IP-Adressen werden nicht in den gespeicherten Besucherzeilen abgelegt.',
          `Informationen zur Verarbeitung durch Turnstile enthält das ${ext('Turnstile Privacy Addendum in der Cloudflare-Datenschutzerklärung')}.`,
        ],
      },
      {
        heading: 'Technisch notwendige Cookies',
        paragraphs: [
          'Für die Bestätigung werden ausschliesslich First-Party-Sicherheitscookies verwendet: ein signierter Analytics-Seed mit maximal fünf Minuten Laufzeit und, nach erfolgreicher Turnstile-Prüfung, eine an den täglichen Besucher-Hash gebundene Bestätigung bis zum Tagesende. Beide Cookies sind <code>HttpOnly</code>, in Produktion <code>Secure</code> und <code>SameSite=Lax</code>. Sie werden nicht für Werbung oder seitenübergreifendes Tracking verwendet.',
        ],
      },
      {
        heading: 'Weitere Dienste',
        paragraphs: [
          'Die Domain wird über Infomaniak Network SA, Rue Eugène-Marziano 25, 1227 Les Acacias, Schweiz, verwaltet.',
          'Schriftarten werden von Google Fonts eingebunden. Beim Laden kann der Browser technische Verbindungsdaten an Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland, übermitteln.',
        ],
      },
      {
        heading: 'Kontakt- und Formulardaten',
        paragraphs: [
          'Angaben aus Kontakt- oder Administrationsfunktionen werden nur für den jeweiligen Zweck und zum Schutz vor Missbrauch verarbeitet. Sie werden nicht für Werbung verwendet und nur so lange gespeichert, wie es für den jeweiligen Zweck erforderlich ist.',
        ],
      },
      {
        heading: 'Privates Feedback',
        paragraphs: [
          "Am Ende der Startseite kann freiwillig eine positive oder negative Bewertung abgegeben werden. Optional kann ein Kommentar mit maximal 1'000 Zeichen ergänzt und ausgewählt werden, wo das Portfolio entdeckt wurde. Gespeichert werden nur die Bewertung, die freiwillige Herkunftsauswahl, der Kommentar als reiner Text und der Zeitpunkt der Einsendung in UTC.",
          'Das Feedback dient ausschliesslich der internen Verbesserung dieser Website. Es wird nicht öffentlich angezeigt. Es gibt keine öffentliche Statistik und es werden keine Anmeldung oder E-Mail-Adresse verlangt.',
          'Zum Schutz vor Spam und Mehrfachsendungen wird aus der vom Backend aufgelösten Client-Netzwerkadresse ein täglich wechselnder, geheimer HMAC-Hash für ein kurzlebiges Rate-Limit abgeleitet. Die vollständige IP-Adresse und dieser Hash werden nicht zusammen mit dem Feedback gespeichert. Zusätzlich werden ein unsichtbares Honeypot-Feld, Same-Origin- und Fetch-Metadata-Prüfungen sowie bekannte, von Cloudflare verifizierte Bots berücksichtigt. Das Rate-Limit erlaubt höchstens drei Einsendungen pro Stunde pro Rate-Limit-Schlüssel.',
          'Feedback-Einträge werden für höchstens 180 Tage vorgesehen. Ältere Einträge werden beim Start des Backends, beim Eingang einer neuen Rückmeldung oder beim Öffnen der internen Feedback-Ansicht gelöscht. Die interne Ansicht ist nur nach Anmeldung im bestehenden Admin-Bereich erreichbar und erscheint nicht in der normalen Navigation.',
          'Kommentare werden serverseitig validiert und als Text gespeichert. Sie werden weder als HTML interpretiert noch auf der öffentlichen Website ausgegeben. Die interne Ansicht kodiert den Text zusätzlich vor der Darstellung.',
        ],
      },
      {
        heading: 'Zweck und Rechtsgrundlage',
        paragraphs: [
          'Die Verarbeitung dient dem berechtigten Interesse an der sicheren, stabilen und nachvollziehbaren Bereitstellung dieser persönlichen Website. Soweit die DSGVO anwendbar ist, stützt sich die Verarbeitung auf Art. 6 Abs. 1 lit. f DSGVO.',
        ],
      },
    ],
    updated: 'Stand: August 2026',
  },
  en: {
    title: 'Privacy policy',
    sections: [
      {
        heading: 'Hosting and protection through Cloudflare',
        paragraphs: [
          'This website is provided and protected through Cloudflare. Cloudflare acts as a content delivery network (CDN) and security service. In particular, the IP address, date and time, requested files, browser and connection information, country of origin, status codes and similar technical data may be processed.',
          'This processing is used to provide the website securely and reliably, prevent abusive access, analyze errors and monitor the website technically.',
          `Provider: Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA. More information is available in ${ext("Cloudflare's privacy policy")}.`,
        ],
      },
      {
        heading: 'Conservative visitor analytics',
        paragraphs: [
          'The website does not count a page request immediately. A visit is stored as a page view only after visible use of the page and successful browser verification. Visitors with Do Not Track or Global Privacy Control enabled are not included in this analysis.',
          'Only the page path, date and time, the referrer hostname, the verification method and a non-reversible visitor hash that changes daily are stored. Raw IP addresses, complete referrer URLs and User-Agent strings are not stored in the visitor statistics. Repeated confirmations for the same page and visitor tag are counted only once. The data is deleted after 90 days at the latest.',
          'Rejected requests are not stored as individual records. Instead, only anonymous daily counters are kept, for example for known bots, missing browser confirmations, invalid seeds, failed Turnstile checks or rate limits.',
        ],
      },
      {
        heading: 'Cloudflare Turnstile',
        paragraphs: [
          'To distinguish plausible browser use from automated access, the website uses Cloudflare Turnstile in managed mode. The Turnstile script is loaded only after visible use of the page. It evaluates technical signals from the browser and network connection and creates a short-lived, single-use confirmation token.',
          "The token and current IP address are sent by the backend to Cloudflare's Siteverify endpoint. The backend also checks the expected hostname and the <code>portfolio_analytics</code> action. Turnstile tokens and IP addresses are not stored in the saved visitor rows.",
          `Information about processing through Turnstile is available in the ${ext("Turnstile Privacy Addendum in Cloudflare's privacy policy")}.`,
        ],
      },
      {
        heading: 'Technically necessary cookies',
        paragraphs: [
          'The confirmation uses only first-party security cookies: a signed analytics seed with a maximum lifetime of five minutes and, after successful Turnstile verification, a confirmation bound to the daily visitor hash until the end of the day. Both cookies are <code>HttpOnly</code>, <code>Secure</code> in production and <code>SameSite=Lax</code>. They are not used for advertising or cross-site tracking.',
        ],
      },
      {
        heading: 'Other services',
        paragraphs: [
          'The domain is managed by Infomaniak Network SA, Rue Eugène-Marziano 25, 1227 Les Acacias, Switzerland.',
          'Fonts are loaded from Google Fonts. When they are loaded, the browser may transmit technical connection data to Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland.',
        ],
      },
      {
        heading: 'Contact and form data',
        paragraphs: [
          'Information submitted through contact or administration functions is processed only for the relevant purpose and to prevent misuse. It is not used for advertising and is stored only for as long as necessary for that purpose.',
        ],
      },
      {
        heading: 'Private feedback',
        paragraphs: [
          'At the end of the home page, visitors can optionally submit a positive or negative rating. An optional comment of up to 1,000 characters can be added, along with where the portfolio was discovered. Only the rating, the optional discovery source, the comment as plain text and the submission time in UTC are stored.',
          'The feedback is used only to improve this website internally. It is not displayed publicly. There is no public statistic, and no account or email address is required.',
          'To prevent spam and repeated submissions, a daily changing secret HMAC hash is derived from the client network address resolved by the backend for a short-lived rate limit. The full IP address and this hash are not stored together with the feedback. An invisible honeypot field, same-origin and fetch-metadata checks, and known bots verified by Cloudflare are also used. The rate limit allows at most three submissions per hour per rate-limit key.',
          'Feedback entries are retained for no more than 180 days. Older entries are deleted when the backend starts, when new feedback is received or when the internal feedback view is opened. The internal view is available only after signing in to the existing admin area and does not appear in the normal navigation.',
          'Comments are validated server-side and stored as text. They are neither interpreted as HTML nor output on the public website. The internal view also escapes the text before rendering it.',
        ],
      },
      {
        heading: 'Purpose and legal basis',
        paragraphs: [
          'Processing serves the legitimate interest in providing this personal website securely, reliably and in a traceable way. Where the GDPR applies, processing is based on Art. 6(1)(f) GDPR.',
        ],
      },
    ],
    updated: 'Last updated: August 2026',
  },
};
