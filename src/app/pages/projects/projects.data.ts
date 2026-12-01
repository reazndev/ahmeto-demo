import { Project } from '@components/projects/project';
import { AgentScene } from '@components/projects/project-art/agent-scene';
import { RackScene } from '@components/projects/project-art/rack-scene';
import { RegressionScene } from '@components/projects/project-art/regression-scene';
import { ShelfScene } from '@components/projects/project-art/shelf-scene';
import { TransferScene } from '@components/projects/project-art/transfer-scene';

// Real projects from ahmet-portfolio.ch. The first one is the featured, full-width card.
export const PROJECTS: Project[] = [
  {
    slug: 'codex-claude-transfer',
    title: 'Codex Claude Transfer',
    summary: {
      en: 'Local-first Go CLI to move Codex and Claude Code sessions between machines.',
      de: 'Local-first Go-CLI, um Codex- und Claude-Code-Sessions zwischen Rechnern zu übertragen.',
    },
    tags: ['go', 'cli', 'local-first', 'lan-sync'],
    href: 'https://github.com/ahmojo/codex-claude-transfer',
    art: () => new TransferScene('codex-claude-transfer'),
    // Placeholder numbers until the stats API is wired up.
    stats: {
      stars: 85,
      forks: 10,
      downloads: 4415,
    },
  },
  {
    slug: 'regal-erkennung',
    title: 'Regal-Erkennung',
    summary: {
      en: 'Watches store shelves with YOLOv11n-cls and emails a CSV reorder when a product runs out.',
      de: 'Überwacht Ladenregale mit YOLOv11n-cls und verschickt eine CSV-Nachbestellung per E-Mail, wenn ein Produkt ausgeht.',
    },
    tags: ['python', 'fastapi', 'yolo', 'opencv'],
    href: 'https://github.com/ahmojo/Badenhackt_KMU_Trifft_KI',
    art: () => new ShelfScene('regal-erkennung'),
  },
  {
    slug: 'portfolio',
    title: 'Portfolio Site',
    summary: {
      en: 'Self-hosted portfolio with a FastAPI and SQLite backend for live GitHub stats, uptime checks, and an admin panel.',
      de: 'Selbst gehostetes Portfolio mit FastAPI- und SQLite-Backend für Live-GitHub-Statistiken, Uptime-Checks und ein Admin-Panel.',
    },
    tags: ['python', 'fastapi', 'sqlite', 'docker'],
    href: 'https://github.com/ahmojo/Portfolio-Site',
    art: () => new RackScene('portfolio'),
  },
  {
    slug: 'cli-agent',
    title: 'CLI Agent',
    summary: {
      en: 'A Gemini CLI agent that inspects, edits, and runs Python files in a sandboxed workspace.',
      de: 'Ein Gemini-CLI-Agent, der Python-Dateien in einem abgeschotteten Workspace liest, bearbeitet und ausführt.',
    },
    tags: ['python', 'gemini', 'function-calling', 'uv'],
    href: 'https://github.com/ahmojo/AI_Agent',
    art: () => new AgentScene('cli-agent'),
  },
  {
    slug: 'machine-learning',
    title: 'Machine Learning',
    summary: {
      en: 'Predicting California house prices with scikit-learn linear regression in Jupyter notebooks.',
      de: 'Vorhersage kalifornischer Hauspreise mit linearer Regression in scikit-learn und Jupyter-Notebooks.',
    },
    tags: ['python', 'scikit-learn', 'pandas', 'jupyter'],
    href: 'https://github.com/ahmojo/LB-259_machine_learning',
    art: () => new RegressionScene('machine-learning'),
  },
];
