import { HttpInterceptorFn } from '@angular/common/http';

import { demoBackendInterceptor } from './demo/demo-backend';
import type { Checkpoint, ReviewStore } from './features/overview/review-store';

/** This repository builds the static demo; it never calls a live Argowei API. */
export const DEMO_MODE = true;

export const backendInterceptors: HttpInterceptorFn[] = [demoBackendInterceptor];

/** Event 15 precedes the printer, laptop and server changes. A page reload
 * recreates both the simulated timeline and its independent review position. */
export function createDemoReview(now = Date.now()): Pick<ReviewStore, 'read' | 'write'> {
  let position: Checkpoint | null = {
    cursor: '15',
    at: new Date(now - 4 * 3_600_000).toISOString(),
  };
  return {
    read: () => position,
    write: (value) => {
      position = value;
    },
  };
}

export const demoReview = createDemoReview();
