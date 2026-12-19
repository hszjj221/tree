import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhongMaterial, Object3D, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mixPosition, STAR_Y, TAU, type Position } from './layout';
import { GIFTS, ORNAMENT_COLORS, type Ornament } from './model';

export function makeStar() {
  const positions: number[] = [], colors: number[] = [];
  const point = (i: number) => {
    const angle = i * TAU / 10, r = i % 2 ? 0.189 : 0.432;
    return [Math.sin(angle) * r, Math.cos(angle) * r, 0];
  };
  const palette = ['#ffed9c', '#fffbd1', '#ffd158', '#fff8b2', '#ffcb52', '#ffeca1', '#ef9f28', '#ffe17a', '#ffc347', '#fff5ab'];
  for (let i = 0; i < 10; i++) {
    positions.push(0, 0, 0.168, ...point(i + 1), ...point(i));
    const shade = new Color(palette[i]);
    colors.push(...new Color('#ffffde').toArray(), ...shade.toArray(), ...shade.toArray());
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const star = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  star.position.y = STAR_Y;
  return star;
}

export function makeBaubles(items: Ornament[]) {
  const group = new Group();
  const balls = new InstancedMesh(new SphereGeometry(1, 16, 12), new ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal, vColor;
      void main() {
        vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vColor = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 vNormal, vColor;
      void main() {
        vec3 n = normalize(vNormal);
        float diffuse = max(0., dot(n, normalize(vec3(-0.48, 0.65, 0.6))));
        float sheen = pow(max(0., dot(n, normalize(vec3(-0.37, 0.52, 0.8)))), 95.);
        float spark = pow(max(0., dot(n, normalize(vec3(0.62, 0.34, 0.7)))), 156.);
        float rim = pow(1.0 - max(0., n.z), 2.3);
        float reflection = pow(max(0., -n.y), 3.);
        vec3 base = pow(vColor, vec3(0.4545)) * (0.39 + diffuse * 0.77 + reflection * 0.6);
        base += vec3(1.0,0.93,0.77) * (sheen + spark * 0.87 + 0.42 * rim);
        base += vec3(0.3,0.38,0.48) * reflection * 0.44;
        gl_FragColor = vec4(base, 1.);
      }
    `,
  }), items.length);
  const caps = new InstancedMesh(new CylinderGeometry(0.16, 0.27, 0.32, 10),
    new MeshPhongMaterial({ color: 0xebad42, specular: 0xfff6bf, shininess: 50 }), items.length);
  items.forEach((p, i) => balls.setColorAt(i, new Color(ORNAMENT_COLORS[p.color])));
  group.add(balls, caps);
  const dummy = new Object3D();
  caps.frustumCulled = balls.frustumCulled = false;
  function update(spread: number, cloudScale: number) {
    items.forEach((item, i) => {
      const p = mixPosition(item.from, item.to, spread, cloudScale);
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.setScalar(item.size);
      dummy.updateMatrix();
      balls.setMatrixAt(i, dummy.matrix);
      dummy.position.y += 1.08 * item.size;
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    });
    caps.instanceMatrix.needsUpdate = balls.instanceMatrix.needsUpdate = true;
  }
  update(0, 1);
  return { group, update };
}

export function makeGarland(strands: Position[][]) {
  const group = new Group();
  for (const strand of strands) {
    const path = new CatmullRomCurve3(strand.map(p => new Vector3(p.x, p.y, p.z)));
    const cord = new TubeGeometry(path, 900, 0.012, 5, false);
    group.add(new Mesh(cord, new MeshPhongMaterial({ color: 0xffcc59, specular: 0xffe3ac, shininess: 26 })));
    const beads = new InstancedMesh(new SphereGeometry(0.021, 5, 3),
      new MeshPhongMaterial({ color: 0xf4ac36, specular: 0xffface }), strand.length);
    const matrix = new Matrix4();
    strand.forEach((p, i) => beads.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)));
    group.add(beads);
  }
  return group;
}

// A beveled lid, shaded paper and double-loop bows, baked into a single mesh.
export function makeGifts() {
  const parts: BufferGeometry[] = [];
  for (const { x, z, w, h, angle, paper, ribbon } of GIFTS) {
    const add = (part: BufferGeometry, tint: string, wrap = false) => {
      const colors = [], color = new Color(tint);
      const position = part.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        const height = position.getY(i) / h;
        // Darken the underside of the lid and lower corners.
        const highlight = 0.37 + Math.min(1, height) * 0.84;
        const shadow = wrap && height > 0.71 ? 0.48 : 1;
        const edge = 1 - (0.28 * position.getX(i)) / w;
        colors.push(...color.clone().multiplyScalar(highlight * shadow * edge).toArray());
      }
      part.setAttribute('color', new Float32BufferAttribute(colors, 3));
      part.rotateY(angle).translate(x, 0, z);
      if (part.index) {
        parts.push(part.toNonIndexed());
        part.dispose();
      } else parts.push(part);
    };
    const bevel = w * 0.026;
    add(new RoundedBoxGeometry(w, h * 0.9, w, 1, bevel).translate(0, h * 0.45, 0), paper, true);
    add(new RoundedBoxGeometry(w * 1.05, h * 0.19, w * 1.05, 1, bevel).translate(0, h * 0.93, 0), paper);
    // Ribbon hugs the box, then wraps around the wider lid.
    for (const rot of [0, Math.PI / 2]) {
      add(new BoxGeometry(w * 0.14, h * 0.84, w * 1.012).translate(0, h * 0.42, 0).rotateY(rot), ribbon);
      add(new BoxGeometry(w * 0.15, h * 0.205, w * 1.06).translate(0, h * 0.933, 0).rotateY(rot), ribbon);
    }
    for (let i = 0; i < 4; i++) {
      const path = new CatmullRomCurve3([
        new Vector3(0, 0, 0), new Vector3(0.21, 0.2, 0.04),
        new Vector3(0.31, 0.08, 0.04), new Vector3(0.01, 0, 0),
      ].map(p => p.multiplyScalar(w)));
      add(new TubeGeometry(path, 16, w * 0.035, 6)
        .scale(1, i % 2 ? 0.68 : 1, 1.7)
        .rotateY(i * Math.PI / 2 + 0.32)
        .translate(0, h * 1.07, 0), ribbon);
    }
    add(new SphereGeometry(0.077 * w, 10, 8).translate(0, h * 1.12, 0), ribbon);
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return new Mesh(geometry, new MeshPhongMaterial({ vertexColors: true, specular: 0x5a4b35, shininess: 15 }));
}
