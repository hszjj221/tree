import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import { randomSequence } from './layout';
import type { Bough } from './model';

// Each bough carries two ranks of smaller sprays. A needle is a tapered
// triangle, with its shaded root and frosted tip baked into vertex colors.
// Even on a dense tree the entire canopy is submitted in a single draw call.
export function makeFoliage(boughs: Bough[]) {
  const random = randomSequence(42);
  const branches = boughs.map(b => {
    const scale = Math.min(1, b.length * 0.74 + 0.32);
    return { b, scale, count: Math.round(b.length * 5.2 + 4), pairs: 5 + Math.ceil(scale * 4) };
  });
  // Two sprays per section, each containing a base and two triangles per pair.
  const total = branches.reduce((n, { count, pairs }) => n + count * 2 * (1 + 2 * pairs) * 3, 0);
  const vertices = new Float32Array(total * 3);
  const colors = new Uint8Array(total * 4);
  // Write structural triangles from the front, finer needles from the back.
  // A slow device can draw just the first section during a spin without
  // allocating, uploading or randomizing another tree.
  let coarse = 0, detail = total, index = 0;
  function triangle(structural: boolean) {
    if (structural) {
      index = coarse;
      coarse += 3;
    } else {
      detail -= 3;
      index = detail;
    }
  }
  const vertex = (p: Vector3, shade: number, frost = 0) => {
    let v = index * 3, c = index * 4;
    index++;
    vertices[v++] = p.x;
    vertices[v++] = p.y;
    vertices[v++] = p.z;
    const falloff = 0.88 + 0.12 * Math.min(1, Math.sqrt(p.x * p.x + p.z * p.z));
    const angle = Math.atan2(p.z, p.x);
    const band = 0.5 + 0.5 * Math.cos(7.5 * p.y + angle + 1.5);
    colors[c++] = ((10 + shade * 18) * (1 - frost) + frost * 147) * falloff;
    colors[c++] = ((28 + shade * 82) * (1 - frost) + frost * 188) * falloff;
    colors[c++] = ((29 + shade * 53) * (1 - frost) + frost * 209) * falloff;
    colors[c++] = band ** 4 * 255 * falloff;
  };

  const root = new Vector3(), end = new Vector3(), base = new Vector3();
  for (const { b, count, scale, pairs } of branches) {
    const axis = new Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    const side = new Vector3(-axis.z, 0, axis.x);
    function onBranch(t: number) {
      const v = axis.clone().multiplyScalar(b.length * t);
      v.addScaledVector(side, b.curve * scale * Math.sin(t * Math.PI) * 0.34);
      v.y = b.endY + b.drop * (1 - t) - Math.sin(t * Math.PI) * 0.12 * scale;
      return v;
    }

    const sun = random() * 0.37 + 0.64;
    const snowy = random() < 0.27;
    for (let j = 0; j < count; j++) {
      const t = 0.08 + 0.91 * j / count;
      const origin = onBranch(t);
      const length = (0.29 + 0.22 * random()) * scale * Math.pow(1.1 - t, 0.54);
      const mid = onBranch(Math.min(1, t + 2.5 / count));
      const shade = (0.12 + 0.86 * t) * sun;
      for (const sign of [-1, 1]) {
        const tip = origin.clone()
          .addScaledVector(side, sign * length)
          .addScaledVector(axis, (0.1 + random() * 0.24) * scale);
        tip.y += (random() - 0.55) * 0.27 * scale;
        const spray = tip.clone().sub(origin);
        const snowyTip = snowy && t > 0.58 && random() < 0.66;
        triangle(true);
        vertex(origin, 0.12);
        vertex(mid, shade * 0.51);
        vertex(tip, shade * 0.69);
        const spine = new Vector3(-spray.z, 0, spray.x).normalize();
        // Staggered pairs of needles at different elevations break up the silhouette.
        for (let i = 0; i < pairs; i++) {
          const s = i / pairs;
          root.copy(origin).addScaledVector(spray, s);
          const width = (0.028 + random() * 0.043) * scale;
          const extent = (0.125 + random() * 0.11) * (1 - 0.44 * s) * scale;
          for (const dir of [-1, 1]) {
            const bias = dir * extent * (0.36 + random() * 0.48);
            end.copy(root).addScaledVector(spine, bias).addScaledVector(spray, 0.4 + random() * 0.27);
            end.y += extent * (random() - 0.41) + 0.028;
            base.copy(root).addScaledVector(spine, width * dir);
            base.y -= width * 0.45;
            const shadeTip = shade * (0.62 + random() * 0.72);
            const frost = snowyTip && end.y > root.y ? random() * 0.79 : 0;
            triangle(t > 0.46 && i % 3 === 0);
            vertex(root, shade * 0.24);
            vertex(base, shade * 0.45, frost * 0.34);
            vertex(end, shadeTip, frost);
          }
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setAttribute('tint', new BufferAttribute(colors, 4, true));
  const material = new ShaderMaterial({
    uniforms: { spread: { value: 0 }, lights: { value: 1 } },
    side: DoubleSide,
    vertexShader: `
      attribute vec4 tint;
      uniform float spread, lights;
      varying vec3 vTint;
      void main() {
        vec3 center = vec3(0., 3.0, 0.);
        vec3 p = mix(position, center, smoothstep(0.08, 0.88, spread));
        vec3 warm = vec3(0.085, 0.047, 0.006) * tint.a * lights;
        vTint = (tint.rgb + warm) * (1.0 - spread * 0.54);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      void main() { gl_FragColor = vec4(vTint, 1.); }
    `,
  });
  return { mesh: new Mesh(geometry, material), coarse, total };
}
