import type { Object3D } from 'three';
import type { EngineContext } from './types';

/**
 * Prepares the programs for a part that brings its own light, before it is first drawn.
 *
 * Three.js builds a program for a fixed number of lights. When a lit part comes on screen, everything
 * drawn in the same frame needs a version for that light, not only the part itself: the project
 * screens cross the skills cube, for one. So the whole scene is compiled once with the part switched
 * on. The scene is passed on its own, because `compileAsync(part, camera, scene)` counts the light of
 * a part that is already in the scene twice, and those programs are thrown away.
 */
export function compileLit(ctx: EngineContext, part: Object3D): Promise<void> {
  const shown = part.visible;
  part.visible = true;
  const done = ctx.renderer.compileAsync(ctx.scene, ctx.camera);
  part.visible = shown;
  return done.then(
    () => undefined,
    () => undefined,
  );
}
