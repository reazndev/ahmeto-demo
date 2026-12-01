import { Localized } from '@core/i18n/i18n';
import { LogoName } from '@shared/pixel';

export interface LearningItem {
  id: string;
  title: string;
  source: 'Boot.dev' | 'TryHackMe' | 'Hackathon';
  icon: LogoName;
  /** YYYY-MM formatted via the `monthYear` pipe. */
  date: string;
  /** Short description shown in the hover card (only info not already on the row). */
  summary: Localized<string>;
  /** Local path under public/ for the certificate preview image. */
  image?: string;
  /** Optional link to the repo or certificate. */
  href?: string;
}

export const LEARNING: LearningItem[] = [
  {
    id: 'tryhackme-pre-security',
    title: 'TryHackMe Pre Security',
    source: 'TryHackMe',
    icon: 'tryhackme',
    date: '2026-08',
    image: 'certs/tryhackme-pre-security.png',
    summary: {
      en: 'Hands-on cybersecurity path covering networking, how the web works, and Linux/Windows fundamentals.',
      de: 'Praxisnaher Cybersecurity-Pfad zu Netzwerken, Web-Grundlagen sowie Linux- und Windows-Basics.',
    },
  },
  {
    id: 'bootdev-dsa',
    title: 'Data Structures & Algorithms',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-08',
    image: 'certs/bootdev-dsa.png',
    summary: {
      en: 'Implemented sorting, trees, graphs, hash maps, and pathfinding in Python with Big-O analysis.',
      de: 'Sortieralgorithmen, Bäume, Graphen, Hash Maps und Pathfinding in Python samt Big-O-Analyse.',
    },
  },
  {
    id: 'bootdev-fp',
    title: 'Functional Programming in Python',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-04',
    image: 'certs/bootdev-fp.png',
    summary: {
      en: 'Practiced pure functions, immutability, recursion, closures, currying, and decorators in Python.',
      de: 'Reine Funktionen, Immutability, Rekursion, Closures, Currying und Decorators in Python.',
    },
  },
  {
    id: 'badenhackt',
    title: 'Badenhackt',
    source: 'Hackathon',
    icon: 'hackathon',
    date: '2026-03',
    image: 'certs/badenhackt.png',
    summary: {
      en: 'KMU trifft KI hackathon where we built Regal-Erkennung, a shelf stock detector using YOLOv11n-cls.',
      de: 'Hackathon «KMU trifft KI», an dem wir Regal-Erkennung mit YOLOv11n-cls entwickelt haben.',
    },
    href: 'https://github.com/ahmojo/Badenhackt_KMU_Trifft_KI',
  },
  {
    id: 'bootdev-oop',
    title: 'Object Oriented Programming',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-03',
    image: 'certs/bootdev-oop.png',
    summary: {
      en: 'Clean-code design in Python covering classes, encapsulation, abstraction, inheritance, and polymorphism.',
      de: 'Clean-Code-Design in Python mit Klassen, Kapselung, Abstraktion, Vererbung und Polymorphie.',
    },
  },
  {
    id: 'bootdev-docker',
    title: 'Learn Docker',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-02',
    image: 'certs/bootdev-docker.png',
    summary: {
      en: 'Containerizing apps with Dockerfiles, container lifecycle, volumes, networking, and image debugging.',
      de: 'Containerisierung mit Dockerfiles, Lebenszyklus, Volumes, Networking und Image-Debugging.',
    },
  },
  {
    id: 'bootdev-linux',
    title: 'Learn Linux',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-02',
    image: 'certs/bootdev-linux.png',
    summary: {
      en: 'Linux CLI, shell scripting, user permissions, I/O piping, packages, and process management.',
      de: 'Linux-CLI, Shell-Scripting, Benutzerrechte, I/O-Piping, Pakete und Prozessverwaltung.',
    },
  },
  {
    id: 'bootdev-git',
    title: 'Learn Git',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-03',
    image: 'certs/bootdev-git.png',
    summary: {
      en: 'Git internals, branching, merging, rebasing, and remote collaboration workflows.',
      de: 'Git-Internals, Branching, Merging, Rebasing und Workflows für Remote-Zusammenarbeit.',
    },
  },
  {
    id: 'bootdev-ai-agent',
    title: 'Build an AI Agent',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-04',
    summary: {
      en: 'Built a sandboxed Python CLI agent that inspects, edits, and runs code via tool calls.',
      de: 'Python-CLI-Agent in einer Sandbox, der Code per Tool-Calls inspiziert, bearbeitet und ausführt.',
    },
    href: 'https://github.com/ahmojo/AI_Agent',
  },
  {
    id: 'bootdev-asteroids',
    title: 'Build Asteroids',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-03',
    summary: {
      en: 'Arcade Asteroids clone built from scratch in Python with Pygame and OOP architecture.',
      de: 'Asteroids-Klon von Grund auf in Python mit Pygame und objektorientierter Architektur.',
    },
    href: 'https://github.com/ahmojo/asteroid',
  },
  {
    id: 'bootdev-python',
    title: 'Introduction to Python',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-02',
    image: 'certs/bootdev-python.png',
    summary: {
      en: 'Core Python syntax, functions, scope, loops, data structures, and error handling.',
      de: 'Python-Grundlagen zu Syntax, Funktionen, Scope, Schleifen, Datenstrukturen und Fehlerbehandlung.',
    },
  },
  {
    id: 'bootdev-bookbot',
    title: 'Build a Bookbot',
    source: 'Boot.dev',
    icon: 'bootdev',
    date: '2026-02',
    summary: {
      en: 'First CLI project in Python that parses books and reports word and character stats.',
      de: 'Erstes Python-CLI-Projekt zum Parsen von Büchern samt Wort- und Zeichenstatistiken.',
    },
    href: 'https://github.com/ahmojo/Bookbot',
  },
];
