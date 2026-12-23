import type { Flow } from '../config/flows';

/** One screen of a project as the 3D deck reads it, from the data-screens attribute. */
export interface ScreenData {
  label: string;
  /** A prepared screenshot, or empty when the screen is a diagram. */
  src: string;
  width: number;
  height: number;
  /** Where the light goes: x, y, w, h as fractions of the picture, y down. */
  focus: [number, number, number, number];
  flow?: Flow;
}

/** Size a diagram is drawn at, in pixels. The same shape as the screenshots. */
export const FLOW_W = 1600;
export const FLOW_H = 780;

/** The band of a diagram the light rests on: its key column. */
export function flowFocus(flow: Flow): [number, number, number, number] {
  const n = flow.columns.length;
  const k = Math.max(
    0,
    flow.columns.findIndex((c) => c.key),
  );
  const w = 0.92 / n;
  return [0.04 + k * w, 0.27, w, 0.66];
}
