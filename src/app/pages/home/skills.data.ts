import { Localized } from '@core/i18n/i18n';
import { LogoName } from '@shared/pixel';

export interface Skill {
  label: string;
  icon: LogoName;
}

export interface SkillGroup {
  key: string;
  label: Localized;
  skills: Skill[];
}

export const SKILLS: SkillGroup[] = [
  {
    key: 'languages',
    label: { en: 'languages', de: 'sprachen' },
    skills: [
      { label: 'Python', icon: 'python' },
      { label: 'C#', icon: 'csharp' },
      { label: 'Go', icon: 'go' },
      { label: 'JavaScript', icon: 'javascript' },
    ],
  },
  {
    key: 'tools',
    label: { en: 'tools', de: 'tools' },
    skills: [
      { label: 'Docker', icon: 'docker' },
      { label: 'Git', icon: 'git' },
      { label: 'PowerShell', icon: 'powershell' },
      { label: 'MSSQL', icon: 'mssql' },
    ],
  },
];
