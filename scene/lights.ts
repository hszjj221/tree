import {
  AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial,
} from 'three';
import { LIGHT_MODES, type TreeSettings } from '../types';
import { polar, radiusAt, randomSequence, TAU, type Frame } from './layout';
import { scatterPoint, type TreeModel } from './model';

// A small bright filament and a wide falloff share the same point sprite.
// Particles can occupy the interior of the tree: the depth buffer hides them.
export function makeLights(model: TreeModel) {
  const random = randomSequence(6112);
  const particles = model.bulbs.slice();
  for (let i = 0; i < 4500; i++) {
    const y = 0.59 + (1 - Math.sqrt(random())) * 5.57;
    particles.push({
      from: polar(radiusAt(y) * (0.56 + 0.46 * random()), y, random() * TAU),
      to: scatterPoint(random),
      size: random() * 0.03 + 0.009,
      phase: random() * TAU, color: i % 4,
    });
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(particles.flatMap(p => [p.from.x, p.from.y, p.from.z]), 3));
  geo.setAttribute('target', new Float32BufferAttribute(particles.flatMap(p => [p.to.x, p.to.y, p.to.z]), 3));
  geo.setAttribute('style', new Float32BufferAttribute(
    particles.flatMap((p, i) => [p.size, p.phase, p.color, i < model.bulbs.length ? 1 : 0]), 4,
  ));
  const uniforms = {
    palette: { value: Array.from({ length: 4 }, () => new Color()) },
    cloudScale: { value: 1 }, unit: { value: 1 }, clock: { value: 0 }, spread: { value: 0 }, enabled: { value: 1 },
  };
  const mat = new ShaderMaterial({
    uniforms, depthWrite: false, transparent: true, blending: AdditiveBlending, premultipliedAlpha: true,
    vertexShader: `
      attribute vec3 target;
      attribute vec4 style;
      uniform vec3 palette[4];
      uniform float clock, unit, spread, enabled, cloudScale;
      varying vec3 tint;
      varying float vBrightness, glint;
      void main() {
        float phase = style.y;
        float flash = 0.5 + 0.5 * sin(clock * (1.5 + phase * 0.17) + phase * 6.);
        float bulb = style.w;
        vec3 p = mix(position, target * vec3(cloudScale, 1., cloudScale), spread);
        float orbit = spread * (1. - spread) * 4. * (0.4 + phase * 0.052);
        p.xz = mat2(cos(orbit), -sin(orbit), sin(orbit), cos(orbit)) * p.xz;
        p.y += spread * (0.075 * sin(phase + clock * 0.9) + (1. - spread) * 1.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        float strength = mix(smoothstep(0.0, 0.29, spread), enabled, bulb);
        float diameter = style.x * (0.78 + 0.45 * flash) * (1. - spread * 0.37);
        gl_PointSize = max(1., unit * diameter * 9.5 * strength);
        tint = palette[int(style.z)];
        vBrightness = (0.59 + 0.58 * flash) * strength * mix(0.54, 1., bulb);
        glint = pow(flash, 10.) * step(4.6, phase) * bulb;
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float vBrightness, glint;
      void main() {
        vec2 uv = gl_PointCoord * 2. - 1.;
        float d = length(uv);
        if (d > 1.) discard;
        float halo = 0.48 * pow(1. - d, 4.5) + 0.091 * pow(1. - d, 1.8);
        float core = 1. - smoothstep(0.033, 0.116, d);
        float rays = glint * pow(1. - min(abs(uv.x),abs(uv.y)), 85.) * (1. - d);
        vec3 rgb = tint * (halo + rays) + mix(tint, vec3(1.), 0.64) * core;
        gl_FragColor = vec4(rgb * vBrightness, min(1., (core + halo * 0.52 + rays) * vBrightness));
      }
    `,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  let palette: string;
  function update(frame: Frame, settings: TreeSettings, pixelRatio: number) {
    if (palette !== settings.colorMode) {
      palette = settings.colorMode;
      LIGHT_MODES[settings.colorMode].colors.forEach((hex, i) => {
        uniforms.palette.value[i].set(hex).convertLinearToSRGB();
      });
    }
    uniforms.cloudScale.value = frame.view.cloudScale;
    uniforms.unit.value = frame.view.unit * pixelRatio;
    uniforms.clock.value = frame.spread ? frame.time : 0;
    uniforms.spread.value = frame.spread;
    uniforms.enabled.value = settings.lightsOn ? 1 : 0;
    points.visible = settings.lightsOn || frame.spread > 0;
    geo.setDrawRange(0, frame.spread > 0 ? particles.length : model.bulbs.length);
  }
  return { points, update };
}
