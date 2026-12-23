// Build-time only: collects a project's screens for the page. Kept apart from lib/screens.ts, which
// the 3D bundle imports, so the names in config/flows.ts reach the browser only for visible projects.
import { FLOWS } from '../config/flows';
import { FLOW_H, FLOW_W, flowFocus, type ScreenData } from './screens';
import { labelFor, shotsFor } from './shots';

export function screensFor(slug: string): ScreenData[] {
  const shots = shotsFor(slug);
  if (shots.length) {
    return shots.map((s, i) => ({ label: labelFor(slug, i), src: s.src, width: s.width, height: s.height, focus: s.focus }));
  }
  return (FLOWS[slug] ?? []).map((f) => ({
    label: f.label,
    src: '',
    width: FLOW_W,
    height: FLOW_H,
    focus: flowFocus(f),
    flow: f,
  }));
}
