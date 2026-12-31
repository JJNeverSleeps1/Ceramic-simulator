import * as THREE from './vendor/three.module.min.js';
import { N, clays, glazes, clamp } from './clay.js';
import { analyze } from './physics.js';
import { isMound } from './lesson.js';

const steps = 192;
const tau = Math.PI * 2;
const mapWidth = 2048,
  mapHeight = 1024;

function grit() {
  let seed = 117;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const pixels = new Uint8Array(mapWidth * mapHeight * 4);
  for (let j = 0; j < mapHeight; j++) {
    const band = rand() * 0.065;
    for (let i = 0; i < mapWidth; i++) {
      const p = (j * mapWidth + i) * 4;
      let v = rand();
      // Fine grog and occasional iron flecks suspended in the clay.
      const fleck = rand();
      if (fleck < 0.004) v *= 0.08;
      pixels[p] = clamp(99 + v * 110 + band * 256 + (fleck < 0.004 ? -95 : 0), 0, 255);
      pixels[p + 1] = rand() * 255;
      pixels[p + 2] = rand() * 255;
      pixels[p + 3] = 255;
    }
  }
  for (let i = 0; i < 3400; i++) {
    const x = (rand() * mapWidth) | 0,
      y = (rand() * mapHeight) | 0;
    const tone = rand() < 0.7 ? 20 + rand() * 80 : 205 + rand() * 50;
    for (let h = 0; h < 2; h++)
      for (let w = 0; w < 3; w++) {
        let p = ((y + h) * mapWidth + x + w) * 4;
        pixels[p] = pixels[p] * 0.26 + tone * 0.74;
      }
  }
  const tex = new THREE.DataTexture(pixels, mapWidth, mapHeight);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

// UV decals live on the pot, so strokes stay attached while the clay is reshaped.
function layer() {
  const canvas = document.createElement('canvas');
  canvas.width = mapWidth;
  canvas.height = mapHeight;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  function stroke(mark, start = 0) {
    const { points, color, tool } = mark;
    ctx.globalCompositeOperation = color === 'erase' ? 'destination-out' : 'source-over';
    ctx.fillStyle = tool === 'carve' || color === 'erase' ? '#fff' : color;
    for (let i = start; i < points.length; i++) {
      const [u, v, rx, ry] = points[i];
      const prev = points[i - 1] || points[i];
      let du = u - prev[0],
        dv = v - prev[1];
      du -= Math.round(du);
      const count = Math.max(1, Math.ceil(Math.hypot(du / rx, dv / ry) * 2.4));
      for (let j = 1; j <= count; j++) {
        const x = (prev[0] + (du * j) / count + 1) % 1;
        const y = 1 - prev[1] - (dv * j) / count;
        for (let shift = x > 1 - rx ? -1 : 0; shift <= (x < rx ? 1 : 0); shift++) {
          const X = (x + shift) * mapWidth,
            Y = y * mapHeight;
          ctx.beginPath();
          ctx.ellipse(X, Y, rx * mapWidth, ry * mapHeight, 0, 0, tau);
          ctx.fill();
        }
      }
    }
    texture.needsUpdate = true;
  }
  function clear() {
    ctx.clearRect(0, 0, mapWidth, mapHeight);
    texture.needsUpdate = true;
  }
  return { texture, stroke, clear };
}

const vertexShader = `
uniform float strain;
uniform float fold;
uniform float potHeight;
uniform vec2 bend;
varying vec3 surfaceNormal;
varying vec3 pos;
varying vec2 st;
attribute vec3 clayData;
varying vec3 wall;
void main(){
  // The foot is anchored while the upper wall flexes off the wheel's axis.
  vec3 point=position;
  float t=clamp(point.y/potHeight,0.,1.);
  float weight=t*t*(2.-t);
  float along=dot(point.xz,bend);
  float crossAxis=dot(point.xz,vec2(-bend.y,bend.x));
  float eccentricity=strain*strain*.32;
  point.xz+=weight*(bend*eccentricity+vec2(.014,-.009));
  point.y-=weight*along*(.011+strain*.095);
  if(fold>.0){
    // Compress and crease the lower wall, tipping the uneven rim into the fold.
    float pleat=sin(t*20.+1.15*along+crossAxis*.64);
    float lobe=sin(crossAxis*5.7+along*1.8+t*3.);
    point.xz+=fold*(.51*weight*bend+position.xz*(.16*pleat+.11*lobe)*sin(2.8*t));
    point.y=mix(point.y,potHeight*(.38*t+.014*sin(t*15.+along)*t-.074*along*weight+.043*lobe*weight),fold);
    point.y=max(point.y,0.);
  }
  vec4 world=modelMatrix*vec4(point,1.);
  pos=world.xyz;
  surfaceNormal=normalize(mat3(modelMatrix)*normal);
  st=uv;
  wall=clayData;
  gl_Position=projectionMatrix*viewMatrix*world;
}`;

const fragmentShader = `
uniform float fold;
uniform bool section;
uniform vec3 clay;
uniform vec3 pads[2];
uniform float gloss;
uniform float trim;
uniform sampler2D grit;
uniform sampler2D painted;
uniform sampler2D carved;
varying vec3 surfaceNormal;
varying vec3 pos;
varying vec2 st;
varying vec3 wall;
float sat(float x){return clamp(x,0.,1.);}
float cut(vec2 uv){return texture2D(carved,uv).a;}
void main(){
  if(section && pos.z>0.) discard;
  vec2 uv=st*vec2(1.,trim);
  vec3 n=normalize(surfaceNormal);
  if(fold>.0) n=normalize(mix(n,normalize(cross(dFdx(pos),dFdy(pos))),fold*.88));
  vec3 eye=normalize(cameraPosition-pos);
  vec4 ink=texture2D(painted,uv);
  vec3 g=texture2D(grit,st).rgb;
  vec3 grit2=texture2D(grit,st*vec2(0.5,.13)).rgb;
  float strength=1.-.76*wall.y;
  vec2 uvClay=vec2(st.x,st.y*.47);
  float clouds=texture2D(grit,uvClay,4.).g;
  float flecks=texture2D(grit,uvClay*.39).b;
  float grain=(g.r-.64)*1.15+(grit2.r-.64)*.38+(.5-clouds)*.55;
  grain-=.43*smoothstep(.87,1.,flecks);
  grain+=.085*sin(st.x*31.416+st.y*2.+grit2.r)*cos(st.y*11.+st.x*6.283);
  float slip=1.+strength*grain*(1.-gloss*.75);
  vec3 base=mix(clay,pow(ink.rgb,vec3(2.2)),ink.a*wall.z)*slip;
  vec3 tangent=normalize(cross(vec3(0.,1.,0.),normalize(vec3(pos.x,.001,pos.z))));
  vec3 bitangent=normalize(cross(n,tangent));
  vec2 h=vec2(.0016,0.),v=vec2(0.,.003);
  float groove=cut(uv);
  vec2 edge=vec2(cut(uv+h)-cut(uv-h),cut(uv+v)-cut(uv-v));
  vec2 bumps=(g.gb-.5)*.17+(grit2.gb-.5)*.048;
  vec2 tilt=bumps*strength*(1.-.88*gloss)+edge*.65*wall.z;
  n=normalize(n+tangent*tilt.x+bitangent*tilt.y);
  vec3 key=normalize(vec3(-1.,.78,.41));
  vec3 side=normalize(vec3(-1.,.44,-.62));
  vec3 ember=normalize(vec3(.78,.18,-.84));
  float facing=sat(dot(n,eye));
  float rim=pow(1.-facing,3.);
  float sky=sat(n.y*.5+.5);
  vec3 light=mix(vec3(.032,.023,.021),vec3(.157,.175,.21),sky);
  light+=vec3(.78,.88,1.12)*pow(sat((dot(n,key)+.12)/1.12),1.55);
  light+=vec3(.28,.52,.91)*sat(dot(n,side));
  light+=vec3(1.46,.66,.19)*pow(sat(dot(n,ember)+.10),1.91);
  light+=vec3(.043,.026,.019)*sat(n.x);
  float wet=pow(sat(dot(n,normalize(key+eye))),18.);
  float vEdge=smoothstep(-.16,.95,-n.x);
  vec3 sheen=vec3(.65,.8,.94)*(.053*wet+.16*rim)*(.2+.8*vEdge);
  sheen+=vec3(.99,.43,.135)*rim*.2*sat(n.x);
  sheen*=1.+grain*1.75;
  vec3 color=base*light+sheen;
  color+=vec3(.12,.19,.24)*pow(vEdge,2.)*sat(.66+n.y)*(.72+grain)*smoothstep(.05,.6,pos.y);
  if(gloss>0.){
    vec3 r=reflect(-eye,n);
    float sheenPower=pow(sat(dot(r,key)),70.);
    vec2 win=vec2(r.z+.03,r.y-.37);
    float windowLight=(1.-smoothstep(.16,.25,abs(win.x)))*(1.-smoothstep(.32,.45,abs(win.y)))*sat(-r.x);
    windowLight*=.42+.58*smoothstep(.0,.045,abs(win.x))*smoothstep(.0,.04,abs(win.y));
    vec3 env=vec3(.76,.87,1.)*(windowLight*.73+sheenPower*.3+pow(sky,4.)*.22);
    env+=vec3(1.,.48,.12)*pow(sat(dot(r,ember)),100.)*1.3;
    color+=gloss*(env+vec3(.22,.28,.3)*rim);
  }
  color*=mix(.58,1.,smoothstep(0.,1.8,pos.y));
  float finger=min(distance(pos,pads[0]),distance(pos,pads[1]));
  color*=1.-.47*(1.-smoothstep(.01,.34,finger))-.17*(1.-smoothstep(.04,.76,finger));
  color*=wall.x*(1.-groove*.54*wall.z);
  gl_FragColor=vec4(max(color,vec3(.00045)),1.);
  #include <colorspace_fragment>
}`;

export function createVessel() {
  const paint = layer(),
    carve = layer();
  const uniforms = {
    section: { value: false },
    pads: { value: [new THREE.Vector3(0, -10, 0), new THREE.Vector3(0, -10, 0)] },
    strain: { value: 0 },
    fold: { value: 0 },
    bend: { value: new THREE.Vector2(1, 0) },
    potHeight: { value: 3 },
    clay: { value: new THREE.Color() },
    gloss: { value: 0 },
    trim: { value: 1 },
    grit: { value: grit() },
    painted: { value: paint.texture },
    carved: { value: carve.texture },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const geo = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(geo, material);
  // Clip through the wheel axis. Crossing the front of the shell an odd
  // number of times identifies solid clay, including the changing floor.
  const mask = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: `varying vec3 pos;
      void main(){if(pos.z<=0.) discard;gl_FragColor=vec4(0.);}`,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      colorWrite: false,
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.InvertStencilOp,
    }),
  );
  mask.renderOrder = 3;
  const cutFace = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 5),
    new THREE.ShaderMaterial({
      uniforms,
      stencilWrite: true,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilRef: 0,
      vertexShader: `varying vec2 at;
      void main(){
        at=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec2 at;
      uniform sampler2D grit;
      uniform vec3 clay;
      void main(){
        float grain=texture2D(grit,at).r-.64;
        float hatch=smoothstep(.87,.98,sin((at.x*6.-at.y*5.)*98.));
        vec3 face=mix(clay,vec3(.90,.63,.36),.50);
        float gradient=.53+.47*smoothstep(.0,.32,at.y);
        gl_FragColor=vec4(face*gradient*(1.+grain*.82-hatch*.125),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  cutFace.position.y = 2.5;
  cutFace.renderOrder = 4;
  mask.visible = cutFace.visible = false;
  mesh.add(mask);
  function cutaway(on) {
    uniforms.section.value = mask.visible = cutFace.visible = on;
  }
  const rimSegments = 12;
  const rows = N + 1 + rimSegments + N + 1;
  const stride = steps + 1,
    count = rows * stride;
  const attr = (name, size) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * size), size);
    geo.setAttribute(name, a);
    return a;
  };
  const positions = attr('position', 3),
    data = attr('clayData', 3),
    uv = attr('uv', 2);
  const indices = [];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < steps; i++) {
      const k = j * stride + i;
      indices.push(k, k + 1, k + stride, k + 1, k + stride + 1, k + stride);
    }
  geo.setIndex(indices);
  const columns = Array.from({ length: stride }, (_, i) => {
    const a = (i / steps - 0.5) * tau;
    return [Math.sin(a), Math.cos(a), Math.sin(a * 3.0 + 0.7), Math.cos(a * 2.0), Math.sin(5 * a + 0.2)];
  });

  function shape(piece) {
    const { radii: r, height: H, softness: soft } = piece;
    uniforms.potHeight.value = H;
    const mound = isMound(piece);
    const widths = mound ? null : analyze(piece).walls;
    const wall = mound ? r[N] - piece.bore : widths[N],
      round = Math.min(wall * 0.5, 0.084, mound && piece.bore > 0 ? (H - piece.floor) * 0.62 : 0.084);
    const top = H - round;
    mesh.userData.top = top;
    mesh.userData.widths = widths;
    let row = 0;
    function ring(y, rad, t, occlusion, softness, outer, texture = 1) {
      const blend = y < 0.08 ? y / 0.08 : 1;
      const f = (1 - softness) * texture * blend;
      const wave = t * 125 + 1.3 * Math.cos(t * 13) + 0.24 * Math.sin(t * 37.3);
      const wobble = Math.sin(12 * t),
        lip = t ** 9;
      for (let i = 0; i <= steps; i++) {
        const [s, c, small, long, tiny] = columns[i],
          j = row * stride + i;
        // Shallow, slightly wandering rings from the potter's fingertips.
        const w = wave + 0.24 * small + 0.14 * long * wobble;
        const throwing = 0.0042 * Math.sin(w) + 0.0017 * Math.cos(w * 2.1) + 0.00067 * Math.sin(w * 3.61);
        const u = rad + blend * (0.009 * small + 0.011 * long * wobble + 0.003 * tiny) + f * throwing;
        const center = mound ? piece.offset * (0.68 + 0.32 * t) : 0;
        const lean = piece.lean || [0, 0];
        const radius = rad < 0.001 ? 0 : u;
        positions.setXYZ(
          j,
          radius * s + center + lean[0] * t,
          y + lip * (0.012 * small + 0.009 * long) * Math.min(1, rad * 2),
          radius * c + lean[1] * t,
        );
        data.setXYZ(j, occlusion, softness, outer);
        uv.setXY(j, i / steps, t);
      }
      row++;
    }
    for (let j = 0; j <= N; j++) {
      const t = j / N,
        y = top * t;
      const foot = j === 0 ? 0.028 : j === 1 ? 0.006 : 0;
      ring(y, r[j] - foot, t, 0.99 - 0.78 * Math.exp(-y * 12), soft[j], 1, Math.min(1, (N - j) * 0.26));
    }
    for (let j = 1; j <= rimSegments; j++) {
      const a = (Math.PI * j) / rimSegments;
      ring(
        top + round * Math.sin(a),
        r[N] + wall * 0.5 * (Math.cos(a) - 1),
        1,
        1 - 0.58 * (j / rimSegments) ** 3,
        soft[N],
        Math.max(0, 1 - j / 8),
        0,
      );
    }
    for (let j = N - 1; j >= 0; j--) {
      const floor = mound ? Math.min(piece.floor, top) : 0.14;
      const t = j / N,
        y = floor + (top - floor) * t;
      const shade = 0.022 + 0.4 * Math.exp(-(top - y) * 5.6);
      const k = Math.min(N - 0.00001, (y / top) * N),
        b = Math.floor(k);
      const inner = mound
        ? piece.bore
        : (r[b] - widths[b]) * (1 - (k - b)) + (r[b + 1] - widths[b + 1]) * (k - b);
      ring(y, Math.max(0, inner), t, shade, soft[j], 0, 0.3);
    }
    ring(mound ? Math.min(top, piece.floor) : 0.14, 0.0, 0, 0.12, 1, 0, 0);
    for (const a of [positions, data, uv]) a.needsUpdate = true;
    geo.computeVertexNormals();
    const normals = geo.attributes.normal;
    for (let j = 0; j < rows; j++) {
      const k = j * stride;
      const avg = new THREE.Vector3()
        .fromBufferAttribute(normals, k)
        .add(new THREE.Vector3().fromBufferAttribute(normals, k + steps))
        .normalize();
      normals.setXYZ(k, avg.x, avg.y, avg.z);
      normals.setXYZ(k + steps, avg.x, avg.y, avg.z);
    }
    geo.computeBoundingSphere();
  }
  function finish(piece) {
    const { clay, glaze } = piece;
    uniforms.clay.value.set(clays[clay][1]);
    if (glaze !== null && glaze !== 0) uniforms.clay.value.lerp(new THREE.Color(glazes[glaze][1]), 0.96);
    uniforms.gloss.value = glaze === null ? 0 : 1;
  }
  function draw(mark, start) {
    (mark.tool === 'carve' ? carve : paint).stroke(mark, start);
  }
  function update(piece) {
    uniforms.trim.value = 1;
    shape(piece);
    finish(piece);
    paint.clear();
    carve.clear();
    piece.marks.forEach((m) => draw(m));
  }
  return { mesh, shape, finish, draw, update, uniforms, cutaway, cutFace };
}
