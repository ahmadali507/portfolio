import { HalfFloatType, PerspectiveCamera, PMREMGenerator, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * The studio every 3D part is lit by: a procedural room, photographed once into a reflection map, so
 * lacquer and steel have something to reflect without a downloaded HDR file.
 *
 * Its own materials are compiled in the background first, so the page is not held up while the GPU
 * driver works. The one-pixel target only has to match the kind of target the room is drawn into,
 * because that decides which programs are built. The caller disposes the returned target.
 */
export async function lightStudio(renderer: WebGLRenderer, scene: Scene): Promise<WebGLRenderTarget> {
  const room = new RoomEnvironment();
  const probe = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(probe);
  const done = renderer.compileAsync(room, new PerspectiveCamera(90, 1, 0.1, 100));
  renderer.setRenderTarget(previous);
  await done.catch(() => undefined);
  probe.dispose();

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.035);
  scene.environment = target.texture;
  scene.environmentIntensity = 1.05;
  room.dispose();
  pmrem.dispose();
  return target;
}
