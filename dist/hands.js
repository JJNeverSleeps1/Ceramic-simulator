import * as T from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone } from './vendor/SkeletonUtils.js';
import { clamp } from './clay.js';
import { isMound } from './lesson.js';
import { pressureCue } from './pressure.js';
import { contactLevel, wallContact, placements, handFrame } from './contacts.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const digits = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];
const lerp = T.MathUtils.lerp;
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);

// Shade a thin irregular coat of slip in bind space. It moves with each
// skinned vertex rather than swimming over the fingers as they bend.
function prepareSurface(model, uniforms, contact) {
  const mats = new Set();
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.frustumCulled = false;
    node.renderOrder = node.material.map ? 7 : 8;
    const mat = node.material;
    if (mats.has(mat)) return;
    mats.add(mat);
    mat.side = T.FrontSide;
    mat.transparent = true;
    if (mat.map) {
      mat.bumpMap = uniforms.grit.value;
      mat.bumpScale = 0.00048;
    }
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.slipColor = uniforms.clay;
      Object.assign(shader.uniforms, contact);
      shader.vertexShader =
        `
        varying vec3 restPos;
        varying float wrist;
        varying float occlusion;
        uniform vec4 profile[53];
        uniform vec2 guide;
        uniform vec2 screenLimit;
      ` +
        shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n restPos=position;')
          .replace(
            '#include <project_vertex>',
            `
          // In the world frame, constrain the hand to the actual rotating
          // wall. Give the wrist a little room to roll as it clears the lip.
          bool leftHand=determinant(mat3(modelMatrix))<0.;
          bool inside=leftHand && guide.y>0.;
          wrist=smoothstep(.001,inside?.034:.046,position.y);
          vec3 handPoint=(modelMatrix*vec4(transformed,1.)).xyz;
          // Extend the forearm from its wrist axis. Ease off into the
          // shadows near the screen edges, keeping the entire palm opaque.
          vec3 direction=normalize(modelMatrix[1].xyz);
          float forearm=max(0.,.037-position.y);
          float outward=1.-2.*smoothstep(-.24,.24,direction.x);
          vec3 extension=inside ? vec3(-.56,1.,-.18) : vec3(outward*.62,.13,.08);
          handPoint+=forearm*18.*(extension-direction*.57);
          float band=clamp(handPoint.y/guide.x,0.,1.)*52.;
          int first=min(51,int(band));
          vec4 row=mix(profile[first],profile[first+1],band-float(first));
          vec2 radial=handPoint.xz-row.xy;
          float radius=max(length(radial),.001);
          float falloff=1.-smoothstep(guide.x+.055,guide.x+.40,handPoint.y);
          float radiusLimit=inside ? row.z : row.w;
          float shift=inside ? min(0.,radiusLimit-radius) : max(0.,radiusLimit-radius);
          if (guide.y<0. && !leftHand) {
            // Ease into the crown without flattening the finger pads.
            float dy=handPoint.y-guide.x;
            handPoint.y=guide.x+.036+.064*log(1.+exp(min(30.,(dy-.036)/.064)));
          } else {
            handPoint.xz+=radial/radius*shift*falloff;
          }
          handPoint.y=max(handPoint.y,.012);
          occlusion=1.-.40*falloff*(1.-smoothstep(0.,.24,abs(radius-radiusLimit)));
          occlusion*=1.-.30*(1.-smoothstep(.01,.21,handPoint.y));
          vec4 mvPosition=viewMatrix*vec4(handPoint,1.);
          gl_Position=projectionMatrix*mvPosition;
          wrist*=1.-smoothstep(screenLimit.x-.16,screenLimit.x,gl_Position.x);
          if(screenLimit.x<1.) wrist*=1.-smoothstep(.38,.53,-gl_Position.x);
          wrist*=1.-smoothstep(screenLimit.y-.21,screenLimit.y,gl_Position.y);
        `,
          );
      shader.fragmentShader =
        `
        uniform vec3 slipColor;
        varying float wrist;
        varying float occlusion;
        varying vec3 restPos;
        float fleck(vec2 s){return fract(sin(dot(s,vec2(45.2,17.8)))*7328.16);}
        float grain(vec2 s){
          vec2 p=floor(s),f=fract(s); f=f*f*(3.-2.*f);
          return mix(mix(fleck(p),fleck(p+vec2(1,0)),f.x),
            mix(fleck(p+vec2(0,1)),fleck(p+vec2(1,1)),f.x),f.y);
        }
      ` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec2 at=vec2(restPos.x+.48*restPos.z,restPos.y+.26*restPos.z);
        float dust=grain(at*1880.);
        float pores=grain(at*880.);
        float clouds=grain(at*85.);
        float glaze=grain(at*vec2(620.,125.));
        float stain=clouds*.57+.28*glaze+.15*dust;
        float wet=grain(at*150.)*.6+grain(at*540.)*.27+dust*.13;
        float slip=smoothstep(.135,.195,restPos.y+.081*(stain-.43)+.32*max(0.,abs(restPos.x)-.028));
        slip+=.39*smoothstep(.69,.84,stain)*smoothstep(.062,.15,restPos.y)*(1.-slip);
        float fade=wrist;
        diffuseColor.a*=fade;
        if(diffuseColor.a<.02) discard;
        // Knuckle and distal folds in rest coordinates, with a separate
        // ridge and a thin shadow. Keep the nail plates free of skin folds.
        float jointX=restPos.x;
        vec2 joints=jointX<-.019 ? vec2(.164,.188) :
          jointX<.008 ? vec2(.174,.199) : jointX<.032 ? vec2(.164,.188) : vec2(.144,.164);
        float arc=.0013*cos(jointX*286.)+.0009*(pores-.5);
        float l=restPos.y+arc;
        float dst=min(abs(l-joints.x),abs(l-joints.y));
        float fold=1.-smoothstep(.00025,.0043,dst);
        float foldLine=pow(.50+.5*cos(dst*3100.+stain*3.),2.);
        float dorsal=smoothstep(-.016,.002,restPos.z);
        float nail=step(.0,restPos.z+.011)*smoothstep(joints.y+.007,joints.y+.012,l);
        vec3 flesh=diffuseColor.rgb*vec3(1.12,.86,.75);
        flesh*=1.+(clouds-.5)*.21+(pores-.5)*.096+(dust-.5)*.19;
        flesh*=1.-.4*fold*(.28+foldLine)*dorsal*(1.-nail);
        vec3 liquid=slipColor*(.68+.72*wet);
        #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
          liquid *= vColor.rgb;
        #endif
        diffuseColor.rgb=mix(flesh,liquid,slip*(.8-.29*nail));
        diffuseColor.rgb*=mix(.07,1.,fade)*occlusion;
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.47+.07*dust-.09*nail,.185+.18*pores,slip);
      `,
          );
    };
  });
}

// The GLB includes both phalanges and short auxiliary bones that preserve
// volume at flexed knuckles. Rotate them together from the original bind pose.
function rig(model, mirror) {
  const group = new T.Group();
  group.add(model);
  const bones = {};
  model.traverse((node) => {
    if (!node.isBone) return;
    const key = node.name.split('RightHand').at(-1);
    bones[key] = node;
    node.rest = node.quaternion.clone();
  });
  const joints = digits.map((name) =>
    [1, 2, 3].map((i) => {
      const base = bones[name + i];
      const aux = name === 'Thumb' ? ['', 'MCP', 'IP'] : ['', 'PIP', 'DIP'];
      return { base, helper: bones['DEF_' + name + '_' + aux[i - 1] + '_volume'] };
    }),
  );
  const spin = new T.Quaternion(),
    angles = new T.Euler(),
    basis = new T.Matrix4();
  const anchor = V(),
    x = V(),
    z = V();
  function pose(point, direction, palm, curls, squeeze, splay, size, socket = 'MiddleTip') {
    for (let finger = 0; finger < 5; finger++) {
      const thumb = finger === 4;
      const curl = curls[finger] + squeeze * (thumb ? 0.1 : 0.085);
      const spread = [-0.134, 0.006, 0.065, 0.184, -0.54][finger] * splay;
      for (let j = 0; j < 3; j++) {
        const { base, helper } = joints[finger][j];
        const flex = curl * (thumb ? [0.74, 0.58, 0.42] : [0.58, 1, 0.52])[j];
        spin.setFromEuler(angles.set(-flex, thumb && j === 0 ? -0.22 : 0, j === 0 ? spread : 0));
        base.quaternion.copy(base.rest).multiply(spin);
        if (helper) helper.quaternion.copy(helper.rest).multiply(spin);
      }
    }
    direction.normalize();
    x.crossVectors(palm, direction).normalize();
    z.crossVectors(x, direction);
    group.quaternion.setFromRotationMatrix(basis.makeBasis(x, direction, z));
    group.scale.set(mirror ? -size : size, size, size);
    group.position.set(0, 0, 0);
    bones[socket].getWorldPosition(anchor);
    group.position.copy(point).sub(anchor);
  }
  return { group, pose };
}

function meter(onLayout) {
  const host = document.querySelector('#pressure'),
    label = host.querySelector('strong');
  const cue = document.querySelector('#placement');
  const button = document.querySelector('#hands');
  let enabled = true,
    last = '';
  try {
    enabled = localStorage.getItem('forma.hands') !== 'off';
  } catch {}
  const apply = () => button.setAttribute('aria-pressed', String(enabled));
  apply();
  button.onclick = () => {
    enabled = !enabled;
    apply();
    try {
      localStorage.setItem('forma.hands', enabled ? 'on' : 'off');
    } catch {}
  };
  return (stage, reading, placement) => {
    const show = !!placements[stage] && enabled;
    const changed = show === host.hidden;
    if (changed) host.hidden = cue.hidden = !show;
    const available = !!placements[stage];
    if (button.disabled !== !available) button.disabled = !available;
    if (!show) {
      if (changed) onLayout();
      return false;
    }
    const { low, high, value, target, feedback } = reading;
    const desc = feedback || target;
    const state = feedback === 'Steady' ? 'ok' : feedback ? 'adjust' : 'idle';
    const a = (low * 100).toFixed(1),
      b = (high * 100).toFixed(1),
      c = (value * 100).toFixed(1);
    const next = [a, b, c, desc, placement].join('/');
    if (last !== next) {
      if (cue.textContent !== placement) cue.textContent = placement;
      if (label.textContent !== desc) label.textContent = desc;
      if (host.dataset.state !== state) host.dataset.state = state;
      host.style.setProperty('--low', a + '%');
      host.style.setProperty('--high', b + '%');
      host.style.setProperty('--value', c + '%');
      last = next;
    }
    if (changed) onLayout();
    return true;
  };
}

// Small contact markers are confined to the instructional cross section.
// The centers identify the two surfaces even when other fingers overlap.
function contactPins(group) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 5;
  ctx.shadowColor = '#0e0804';
  ctx.shadowBlur = 6;
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(48, 48, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(48, 48, 12, 0, Math.PI * 2);
  ctx.fill();
  const material = new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const pins = [new T.Sprite(material), new T.Sprite(material)];
  for (const pin of pins) {
    pin.renderOrder = 12;
    group.add(pin);
  }
  return (pads, show, feedback, level, wall) => {
    material.color.set(!feedback ? '#fff3cc' : feedback === 'Steady' ? '#b4f5d0' : '#ff966b');
    const outward = Math.sign(pads[1].x - pads[0].x) || 1;
    for (let i = 0; i < 2; i++) {
      const pin = pins[i];
      pin.visible = show && pads[i].y >= 0;
      if (!pin.visible) continue;
      pin.scale.setScalar(0.144 + 0.05 * level);
      pin.position.copy(pads[i]);
      if (wall) pin.position.x += outward * (i === 0 ? -0.048 : 0.048);
    }
  };
}

export function createHands(scene, vessel, piece, events, onLayout) {
  const group = new T.Group();
  const ui = meter(onLayout);
  const markers = contactPins(group);
  const { uniforms } = vessel;
  const pads = uniforms.pads.value;
  const contact = {
    profile: { value: Array.from({ length: 53 }, () => new T.Vector4()) },
    guide: { value: new T.Vector2(1, 1) },
    screenLimit: { value: new T.Vector2(0.737, 1.16) },
  };
  let left,
    right,
    error = false,
    level = 0.59,
    force = 0,
    previous,
    lifted = 0,
    openingY = 1.1,
    bearing = 1.02,
    guideAngle = 1.02,
    clock = 0,
    velocity = 0,
    tipX = 0,
    lastPressure = 0;
  const vertical = V(0, 1, 0);
  const turn = (v, x) => v.applyAxisAngle(vertical, x);
  scene.add(group);
  group.visible = false;
  new GLTFLoader()
    .loadAsync(new URL('./assets/potter.glb', import.meta.url).href)
    .then((gltf) => {
      prepareSurface(gltf.scene, uniforms, contact);
      left = rig(clone(gltf.scene), true);
      right = rig(gltf.scene, false);
      group.add(left.group, right.group);
    })
    .catch((err) => {
      console.error('Hand guide unavailable', err);
      error = true;
    });
  function hide() {
    group.visible = false;
    pads.forEach((point) => point.set(0, -10, 0));
  }
  function step(dt, active, hover) {
    const stage = isMound(piece) ? piece.task : events.tool();
    const { top, widths } = vessel.mesh.userData;
    const a = active && !active.stopped && !active.rotate ? active : null;
    const sample = a?.contact ?? hover;
    const target = contactLevel(stage, a, sample?.t, top);
    clock += dt;
    const old = bearing;
    bearing = lerp(bearing, sample?.azimuth ?? 1.02, 1 - Math.exp(-dt * (a ? 21 : 10)));
    velocity = lerp(velocity, clamp((bearing - old) / Math.max(dt, 0.01), -3, 3), 1 - Math.exp(-dt * 7));
    const k = 1 - Math.exp(-dt * (a ? 38 : 13));
    level = previous === stage ? lerp(level, target, k) : target;
    previous = stage;
    if (Math.abs(target - level) < 0.0002) level = target;
    if (a) {
      a.age += dt;
      a.speed += (a.travel / Math.max(0.008, dt) - a.speed) * (1 - Math.exp(-dt * 15));
      a.travel = 0;
      const load = events.load();
      a.load = load.load;
      a.risk = load.risk;
    }
    const fingerHeight =
      stage === 'open' && a ? clamp(a.fingerY ?? piece.floor, piece.floor, top + 0.5) : piece.floor;
    const loose =
      a &&
      ((stage === 'open' && fingerHeight > piece.floor + 0.02) ||
        (stage === 'widen' && a.before.bore + Math.abs(a.dx) * 0.88 < piece.bore - 0.03));
    const reading = pressureCue(stage, level, loose ? null : a);
    force = lerp(force, a && !loose ? 0.3 + 0.7 * reading.value : 0, k);
    const wall = widths && placements[stage] ? wallContact(piece, widths, top, stage, level) : null;
    lastPressure = reading.value;
    const cut = uniforms.section.value;
    const pose = handFrame(piece, wall, bearing, cut, force, a ? a.dx * a.side : 0);
    guideAngle = lerp(guideAngle, pose.angle, 1 - Math.exp(-dt * (cut ? 19 : 35)));
    const ease = Math.sin(clock * 2.1) * 0.015 * (1 - force);
    const depth = wall ? top - wall.y : 0;
    const limited =
      wall &&
      (depth > 2.75 || (depth > 1.36 && wall.passage < 0.49) || (depth > 0.35 && wall.passage < 0.22));
    let cue = placements[stage];
    if (loose && stage === 'open') cue = 'The hollow keeps its depth. Release and press again to go deeper.';
    if (limited) cue = 'Beyond finger reach. Widen the neck first or use a throwing stick in the studio.';
    else if (wall && level >= 0.84)
      cue = 'Meet the two middle fingertips across the rim. Lighten both hands as you release.';
    else if (stage === 'shape' && a && Math.abs(a.dx) > 0.045)
      cue =
        a.dx * a.side > 0
          ? 'Lead with the left pad inside. Let the right pad follow the curve.'
          : 'Gently press in with the right pad. Keep the left pad behind the wall.';
    const enabled = ui(stage, reading, error ? 'Hand model unavailable. ' + cue : cue);
    if (!enabled || !right) {
      const changed = group.visible;
      hide();
      return changed;
    }
    group.visible = true;
    const gap = -0.016 + 0.022 * (1 - force);
    const angle = vessel.mesh.rotation.y;
    const { x: bx, y: bz } = uniforms.bend.value;
    const strain = uniforms.strain.value;
    function axis(y, t = y / piece.height) {
      const w = t * t * (2 - t);
      const ox =
        (piece.offset || 0) * (0.68 + 0.32 * t) +
        (piece.lean?.[0] || 0) * t +
        w * (0.014 + bx * strain * strain * 0.32);
      const oz = (piece.lean?.[1] || 0) * t + w * (-0.009 + bz * strain * strain * 0.32);
      return V(ox, y, oz).applyAxisAngle(V(0, 1, 0), angle);
    }
    contact.guide.value.set(top, stage === 'center' ? -1 : stage === 'open' || stage === 'widen' ? 2 : 1);
    const center = V(),
      up = V(0, 1, 0);
    for (let i = 0; i <= 52; i++) {
      const t = i / 52;
      const ring = i * 3;
      const r = piece.radii[ring];
      const offset = (piece.offset || 0) * (0.68 + 0.32 * t);
      const w = t * t * (2 - t);
      center
        .set(
          offset + (piece.lean?.[0] || 0) * t + w * (0.014 + bx * strain * strain * 0.32),
          0,
          (piece.lean?.[1] || 0) * t + w * (-0.009 + bz * strain * strain * 0.32),
        )
        .applyAxisAngle(up, angle);
      contact.profile.value[i].set(
        center.x,
        center.z,
        widths ? Math.max(0.12, r - widths[ring] - 0.004) : Math.max(0.14, piece.bore),
        r + 0.002,
      );
    }
    left.group.visible = true;
    if (stage === 'center') {
      // A low, braced heel steadies the mound. The other palm caps it.
      const side = piece.radii[64];
      const brace = clamp((bearing - 1.02) * 0.145, -0.29, 0.14);
      pads[0].copy(axis(top * 0.36)).add(V(-side, 0, 0.07));
      pads[1].copy(axis(top)).add(V(0.14, 0, 0.04));
      left.pose(
        pads[0].clone().add(V(-0.18 - gap, 0.25, 0.37)),
        V(0.73 + brace, -0.21 + 0.17 * (level - 0.42) + ease, -1),
        V(1, -0.32, 0.25),
        [0.14, 0.17, 0.16, 0.13, 0.25],
        0.35 * force,
        0.61,
        13.4,
        'Middle1',
      );
      right.pose(
        pads[1].clone().add(V(0.19, 0.21 + gap, 0.08)),
        V(-1, 0.107 - 0.026 * force, -0.22 + brace),
        V(0, -1, 0),
        [-0.012, -0.052, -0.08, -0.054, 0.16],
        0.4 * force,
        0.76,
        13.4,
        'Middle1',
      );
    } else if (!wall) {
      const opening = stage === 'open';
      // Pull the hand clear after pressing. Its real-time height and the
      // permanent depth of the hollow are now independent.
      const clearance = opening ? 0.18 : 0.08;
      const touchY = a ? (opening ? fingerHeight : piece.floor) : top + clearance;
      openingY = lerp(openingY, touchY, k);
      const point = axis(openingY);
      if (!opening) point.x += Math.max(0, (a ? a.before.bore + 0.88 * Math.abs(a.dx) : piece.bore) - 0.117);
      else {
        tipX = lerp(tipX, clamp(a ? a.hitX + a.dx : (hover?.x ?? 0), -0.39, 0.39), k);
        point.x += tipX;
      }
      pads[0].copy(point);
      // The floor remains at its deepest point when the fingertip lifts.
      // Keep the marker as a target at rest, but remove it during a loose stroke.
      pads[0].y = loose ? -10 : Math.min(top, piece.floor);
      const curl = smooth(0.0, 0.75, top - openingY);
      left.pose(
        point.clone().add(V(0, gap, 0)),
        V(0.19 + 0.24 * tipX + 0.07 * pose.side, -1, 0.08 + pose.front * 0.14),
        V(0.68 + pose.side * 0.26, 0, -1),
        [-0.105, 0.56 + curl * 0.52, 0.68 + curl * 0.4, 0.73 + curl * 0.38, 0.39 + 0.11 * force],
        force * 0.28,
        0.84,
        14.1,
        'IndexTip',
      );
      const side = axis(top * 0.6).add(V(piece.radii[94], 0, 0.11));
      pads[1].copy(side);
      right.pose(
        side.clone().add(V(gap, 0, 0)),
        V(-0.79, -0.24 + ease - 0.17 * force, -0.42 + pose.side * 0.13),
        V(-0.48, -0.97, -0.69),
        [0.21, 0.18, 0.24, 0.26, 0.26],
        force,
        1.17,
        13.5,
      );
    } else {
      const { y, outside, inside, outsideY, passage } = wall;
      const normal = V(Math.sin(guideAngle), 0, Math.cos(guideAngle));
      const yaw = guideAngle - 1.02;
      const bend = pose.curl + 0.012 * velocity;
      // Keep the wrist at a tangent on the near side. When the working
      // finger crosses the wheel axis the forearm passes above the contact.
      const cross = Math.exp(-((guideAngle + 0.62) ** 2) / 0.29);
      const approach = yaw + 0.79 * Math.cos(guideAngle);
      const low = 1 - smooth(0.28, 0.98, y);
      const tilt = 0.085 + pose.pitch - 0.69 * low + ease - 0.036 * velocity - 0.87 * cross;
      const outer = axis(outsideY).addScaledVector(normal, outside);
      const inner = axis(y).addScaledVector(normal, inside);
      pads[1].copy(outer);
      pads[0].copy(inner);

      const flat = stage === 'smooth',
        pinch = stage === 'pinch';
      const curve = (flat ? 0.006 : pinch ? 0.26 : 0.135) + bend;
      // The outer hand turns down at the foot so the little finger clears the bat.
      right.pose(
        outer.clone().addScaledVector(normal, gap),
        turn(V(-0.91, tilt, -0.38), approach),
        turn(V(-0.48, -0.78 + pose.roll, -0.94 + 0.17 * pose.side), approach - 0.11),
        [
          curve + 0.047 + 0.05 * pose.side,
          curve,
          curve + 0.12 - 0.04 * pose.front,
          curve + 0.245,
          0.24 + 0.13 * pose.front,
        ],
        force,
        1.02 + 0.11 * force + 0.08 * pose.side,
        13.8,
      );
      lifted = lerp(lifted, limited ? 1 : 0, k);
      const workingY = lerp(y, top + 0.13, lifted);
      const reach = Math.max(0, top - workingY);
      const aim = lerp(inside, Math.max(0.13, passage - 0.12), lifted);
      const working = axis(workingY).addScaledVector(normal, aim - gap);
      const slope =
        clamp((aim - 0.47) / Math.max(reach, 1.05), -0.01, 0.36) + 0.31 * (1 - smooth(0.7, 1.5, reach));
      const curl = clamp(0.105 + (0.75 - passage) * 0.55 + 0.16 * (aim - 0.72), 0.1, 0.4);
      left.pose(
        working,
        turn(V(slope + ease, -1, 0.46 + 0.065 * velocity), yaw),
        turn(V(1, 0.07, -0.78 + pose.roll * 0.41), yaw),
        [
          curl - 0.028 + bend * 0.38,
          curl + bend * 0.28,
          curl - 0.078,
          curl - 0.017 + 0.06 * pose.front,
          0.48 + 0.1 * force,
        ],
        force,
        1.22,
        14.4,
      );
      if (limited) pads[0].set(0, -10, 0);
    }
    markers(pads, uniforms.section.value, reading.feedback, force, wall);
    return true;
  }
  function layout(mobile, freeTop, height) {
    contact.screenLimit.value.set(mobile ? 1.25 : 0.726, mobile ? 1 - (2 * freeTop) / height + 0.12 : 1.16);
  }
  return { step, hide, layout, pressure: () => lastPressure };
}
