import { Component } from '@angular/core';
import { ProjectCard } from '@components/projects/project-card/project-card';
import { Tr } from '@shared/pipes/tr';
import { PROJECTS } from './projects.data';

@Component({
  selector: 'app-projects',
  imports: [ProjectCard, Tr],
  styleUrl: './projects.scss',
  templateUrl: './projects.html',
})
export class Projects {
  protected readonly projects = PROJECTS;
  protected readonly copy = {
    title: { en: 'Projects', de: 'Projekte' },
    viewAll: { en: 'view all on github', de: 'alle auf GitHub ansehen' },
  };
}
