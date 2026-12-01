import { Routes } from '@angular/router';
import { FontSpecimen } from '@pages/font-specimen/font-specimen';
import { Home } from '@pages/home/home';
import { LegalNotice } from '@pages/legal-notice/legal-notice';
import { Privacy } from '@pages/privacy/privacy';
import { Projects } from '@pages/projects/projects';

export const routes: Routes = [
  { path: '', component: Home, data: { title: { en: 'Home', de: 'Start' } } },
  { path: 'font-specimen', component: FontSpecimen, title: 'Font specimen' },
  { path: 'projects', component: Projects, data: { title: { en: 'Projects', de: 'Projekte' } } },
  {
    path: 'legal-notice',
    component: LegalNotice,
    data: { title: { en: 'Legal notice', de: 'Impressum' } },
  },
  {
    path: 'privacy',
    component: Privacy,
    data: { title: { en: 'Privacy policy', de: 'Datenschutz' } },
  },
];
