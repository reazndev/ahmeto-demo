import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DevBar } from './layout/dev-bar/dev-bar';
import { Footer } from './layout/footer/footer';
import { Header } from './layout/header/header';
import { PebbleCompanionHost } from './layout/pebble-companion/pebble-companion';
import { PebbleSpeech } from './layout/pebble-speech/pebble-speech';
import { VisitorCard } from './layout/visitor-card/visitor-card';

@Component({
  imports: [DevBar, Header, RouterOutlet, Footer, PebbleCompanionHost, PebbleSpeech, VisitorCard],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}
