import {
  CylinderGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Mesh, MeshPhongMaterial, Points,
  OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import type { TreeSettings } from '../types';
import { TILT, type Frame, type Layout } from './layout';
import { makeLights } from './lights';
import { makeFoliage } from './foliage';
import { makeBaubles, makeGarland, makeGifts, makeStar } from './objects';
import type { TreeModel } from './model';

export interface Stage {
  resize: (view: Layout, dpr: number) => void;
  draw: (frame: Frame, settings: TreeSettings, compact: boolean) => void;
  dispose: () => void;
}

export function createRenderer(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, model: TreeModel): Stage {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-5, 5, 8, -2, 0.1, 60);
  camera.position.set(0, 20 * Math.sin(TILT), 20 * Math.cos(TILT));
  camera.lookAt(0, 0, 0);
  const sun = new DirectionalLight(0xffe3b9, 2.48);
  sun.position.set(-3, 8, 5);
  const side = new DirectionalLight(0xa9cdff, 1.1);
  side.position.set(6, 4, -6);
  scene.add(sun, side, new HemisphereLight(0xfff5e3, 0xa6ccff, 1.38));

  const tree = new Group();
  const { mesh: foliage, coarse, total } = makeFoliage(model.boughs);
  const star = makeStar();
  const lights = makeLights(model);
  const baubles = makeBaubles(model.baubles);
  const garland = makeGarland(model.garland);
  const trunk = new Mesh(new CylinderGeometry(0.095, 0.19, 1.36, 14), new MeshPhongMaterial({ color: 0x583023 }));
  trunk.position.y = 0.68;
  tree.add(foliage, lights.points, baubles.group, garland, trunk);
  scene.add(tree, star, makeGifts());
  let lastSpread = 0, lastScale = 1;

  return {
    resize({ width, height, center, base, unit }, dpr) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.left = -center / unit;
      camera.right = (width - center) / unit;
      camera.bottom = -(height - base) / unit;
      camera.top = base / unit;
      camera.updateProjectionMatrix();
    },
    draw(frame, settings, compact) {
      const { angle, spread } = frame;
      tree.rotation.y = angle;
      star.rotation.y = Math.sin(angle) * 0.14;
      star.rotation.z = spread * Math.PI * 2;
      foliage.visible = spread < 0.88;
      foliage.geometry.setDrawRange(0, compact ? coarse : total);
      for (const part of garland.children) {
        if (part instanceof InstancedMesh) part.visible = !compact;
      }
      foliage.material.uniforms.spread.value = spread;
      foliage.material.uniforms.lights.value = Number(settings.lightsOn);
      lights.update(frame, settings, renderer.getPixelRatio());
      if (spread !== lastSpread || lastScale !== frame.view.cloudScale) {
        lastScale = frame.view.cloudScale;
        baubles.update(spread, lastScale);
        garland.visible = spread < 0.54;
        trunk.visible = spread < 0.44;
        const scale = Math.max(0, 1 - spread * 1.86);
        garland.scale.setScalar(scale);
        garland.position.y = 3 * (1 - scale);
        lastSpread = spread;
      }
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse(obj => {
        if (obj instanceof Mesh || obj instanceof Points) {
          obj.geometry.dispose();
          obj.material.dispose();
          if (obj instanceof InstancedMesh) obj.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
