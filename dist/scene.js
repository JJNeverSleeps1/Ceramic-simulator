import * as THREE from './vendor/three.module.min.js';
import { createVessel } from './vessel.js';
import { createWheel } from './wheel.js';
import { createHands } from './hands.js';
import { isMound } from './lesson.js';

function shadow() {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.24, 4.24),
    new THREE.ShaderMaterial({
      uniforms: { radius: { value: 0.78 } },
      vertexShader: `
    varying vec2 at;
    void main(){
      at=vec2(position.x,-position.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec2 at;
    uniform float radius;
    void main(){
      float d=length(at);
      float contact=1.-smoothstep(radius-.04,radius+.08,d);
      float soft=1.-smoothstep(radius-.20,radius+.74,d);
      float castShadow=1.-smoothstep(.86,1.64,length((at-vec2(.65,-.18))*vec2(.75,1.12)));
      float a=(1.-(1.-.76*castShadow)*(1.-.76*soft)*(1.-.89*contact));
      gl_FragColor=vec4(.012,.008,.01,a*(1.-smoothstep(2.02,2.09,d)));
    }`,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002;
  return mesh;
}

export function createStudio(canvas, piece, events) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    stencil: true,
    powerPreference: 'high-performance',
  });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 80);
  const sun = new THREE.DirectionalLight(0xc4e6ff, 1.65);
  sun.position.set(-5, 5, 1);
  const bounce = new THREE.DirectionalLight(0xffab64, 0.91);
  bounce.position.set(6, 3, -5);
  const touch = shadow(),
    vessel = createVessel(),
    wheel = createWheel(THREE);
  scene.add(
    new THREE.HemisphereLight(0xa4bdd7, 0xcc9274, 0.78),
    sun,
    bounce,
    wheel,
    touch,
    vessel.mesh,
    vessel.cutFace,
  );
  const hands = createHands(scene, vessel, piece, events, frame);
  let hover = null;
  const axis = wheel.userData.disc;
  const ray = new THREE.Raycaster();
  const cursor = document.querySelector('#cursor');
  let width,
    height,
    scale,
    base,
    active = null,
    angle = 0.23,
    spin = 0,
    turning = false;
  let dirty = true,
    lastTime = 0,
    queued = null,
    paused = false,
    rpm = 32,
    collapse = null;
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(width, height, false);
    frame();
  }
  function frame() {
    const mobile = matchMedia(
      '(max-width: 760px) and (orientation:portrait), (max-aspect-ratio: 9/10)',
    ).matches;
    angle = isMound(piece) ? (piece.task === 'center' ? 0.44 : 0.53) : 0.23;
    const training = document.querySelector('#hands[aria-pressed="true"]:enabled') !== null;
    const top = mobile
      ? Math.max(0.27 * height, document.querySelector('.instructions').getBoundingClientRect().bottom + 12)
      : (training ? 0.186 : 0.125) * height;
    hands.layout(mobile, top, height);
    const tray = document.querySelector('#techniques').getBoundingClientRect().top;
    const bounds = mobile ? tray - 66 : Math.min(tray - 20, height * 0.79);
    const unit = mobile ? (training ? 0.165 : 0.198) * width : (training ? 0.12 : 0.134) * width;
    const target = mobile ? 0.645 * height : 0.611 * height;
    const room = Math.max(1, (bounds - top) / 3.98);
    // Headroom increases automatically for a taller vessel. Keep the wheel in place.
    const normal = Math.min(room, unit, height * 0.162);
    base = Math.min(target, bounds - 0.93 * normal);
    if (mobile)
      base = Math.min(bounds - 0.93 * normal, (top + bounds + (training ? 2.42 : 2.15) * normal) / 2);
    if (isMound(piece)) base -= normal * 0.39;
    scale = Math.max(
      1,
      Math.min(
        normal,
        (base - top) / (piece.height * Math.cos(angle) + piece.radii.at(-1) * Math.sin(angle)),
      ),
    );
    camera.left = -width / 2 / scale;
    camera.right = -camera.left;
    camera.top = base / scale;
    camera.bottom = -(height - base) / scale;
    camera.position.set(0, Math.sin(angle) * 20, Math.cos(angle) * 20);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    dirty = true;
  }
  function update(mode = 'all') {
    if (mode === 'color') vessel.finish(piece);
    else if (mode === 'shape') vessel.shape(piece);
    else vessel.update(piece);
    touch.material.uniforms.radius.value = piece.radii[0];
    if (mode !== 'color') frame();
    dirty = true;
  }
  function rotate(delta) {
    vessel.mesh.rotation.y = axis.rotation.y = (axis.rotation.y + delta) % (2 * Math.PI);
    dirty = true;
  }
  function hit(x, y) {
    ray.setFromCamera({ x: (x / width) * 2 - 1, y: 1 - (y / height) * 2 }, camera);
    vessel.mesh.updateMatrixWorld();
    return ray.intersectObject(vessel.mesh, false)[0];
  }
  function handlePointer(e) {
    const { clientX: x, clientY: y } = e;
    if (collapse || (active && e.pointerId !== active.id)) return;
    if (active?.rotate) {
      rotate(((x - active.prevX) / scale) * 0.88);
      active.prevX = x;
      return;
    }
    const contact = hit(x, y),
      tool = events.tool();
    hover = contact
      ? {
          t: contact.uv.y,
          azimuth: Math.atan2(contact.point.x, Math.max(0.0001, contact.point.z)),
          x: contact.point.x,
          z: contact.point.z,
        }
      : null;
    if (active && hover) active.contact = hover;
    if (active) {
      const prevX = active.dx,
        prevY = active.dy;
      active.dx = (x - active.x) / active.startScale;
      active.dy = (active.y - y) / active.startScale;
      active.travel += Math.hypot(active.dx - prevX, active.dy - prevY);
      active.force = e.pointerType === 'pen' ? e.pressure : 0;
      events.move(active, contact, active.dx, active.dy, active.force);
    }
    const visible = contact && e.pointerType !== 'touch' && !paused;
    canvas.style.cursor = visible ? 'none' : active ? 'grabbing' : 'grab';
    cursor.hidden = !visible;
    if (visible) {
      cursor.dataset.tool = tool;
      cursor.style.width = events.cursorSize(scale) + 'px';
      cursor.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
    }
  }
  function end(e) {
    if (!active || (e && e.pointerId !== active.id)) return;
    if (queued) {
      handlePointer(queued);
      queued = null;
    }
    if (e?.type === 'pointerup' && !active.rotate && isMound(piece)) handlePointer(e);
    if (!active.rotate && !collapse) events.end(active);
    active = null;
    hover = null;
    cursor.hidden = true;
    canvas.style.cursor = 'grab';
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (active || paused || collapse) return;
    queued = null;
    canvas.setPointerCapture(e.pointerId);
    const x = e.clientX,
      y = e.clientY,
      contact = hit(x, y);
    const rotate = !contact || e.shiftKey || e.button > 0;
    active = {
      id: e.pointerId,
      x,
      y,
      lastX: x,
      lastY: y,
      prevX: x,
      startScale: scale,
      rotate,
      side: x >= width / 2 ? 1 : -1,
      age: 0,
      speed: 0,
      travel: 0,
      turns: 0,
      dx: 0,
      dy: 0,
    };
    if (!rotate) events.start(active, contact);
    handlePointer(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (active && active.id !== e.pointerId) return;
    // Keep a peak push when a pointer reverses between animation frames.
    if (
      active &&
      !active.rotate &&
      queued &&
      ((piece.task === 'open' && e.clientY < queued.clientY) ||
        (piece.task === 'widen' && Math.abs(e.clientX - active.x) < Math.abs(queued.clientX - active.x)))
    ) {
      handlePointer(queued);
    }
    queued = e;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    cursor.hidden = true;
    queued = null;
  });
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  window.addEventListener('blur', () => end());
  window.addEventListener('resize', resize);
  function animate(now) {
    requestAnimationFrame(animate);
    let delta = Math.min(0.07, (now - lastTime) / 1000);
    lastTime = now;
    if (paused || document.hidden) return;
    if (collapse) {
      if (collapse.time >= 1.28) return;
      collapse.time += delta;
      events.sound(delta, (Math.max(0, 1 - collapse.time / 0.8) * spin * 30) / Math.PI, false, 0);
      const t = Math.min(1, collapse.time / 1.15);
      const drop = t * t * (3 - 2 * t);
      vessel.uniforms.fold.value = drop;
      vessel.uniforms.strain.value = 1 - drop * 0.88;
      rotate(delta * spin * (1 - t));
      renderer.render(scene, camera);
      return;
    }
    const moving = turning && !active?.rotate;
    const target = moving ? (rpm * Math.PI) / 30 : 0;
    spin += (target - spin) * Math.min(1, delta * 6);
    if (!active?.rotate && spin > 0.002) {
      rotate(delta * spin);
      if (active) active.turns += (delta * spin) / (Math.PI * 2);
      if (active && !queued && events.continuous())
        queued = {
          pointerId: active.id,
          clientX: active.lastX,
          clientY: active.lastY,
          pointerType: 'mouse',
        };
    }
    if (queued) {
      if (active) {
        active.lastX = queued.clientX;
        active.lastY = queued.clientY;
      }
      handlePointer(queued);
      queued = null;
    }
    events.tick(delta, active, (spin * 30) / Math.PI);
    if (!collapse && hands.step(delta, active, hover)) dirty = true;
    const touching = active && !active.rotate && !active.stopped && !collapse;
    if (!collapse) events.sound(delta, (spin * 30) / Math.PI, !!touching, hands.pressure());
    if (dirty) {
      renderer.render(scene, camera);
      dirty = false;
    }
  }
  function portrait() {
    const ctx = document.createElement('canvas').getContext('2d');
    const w = 1080,
      h = 1200;
    ctx.canvas.width = w;
    ctx.canvas.height = h;
    const scale = Math.min(w / (2.55 * Math.max(...piece.radii)), h / (piece.height + 1.25));
    const mid = piece.height * 0.48;
    const lens = new THREE.OrthographicCamera(
      -w / scale / 2,
      w / scale / 2,
      mid + h / scale / 2,
      mid - h / scale / 2,
      0.1,
      80,
    );
    lens.position.copy(camera.position);
    lens.quaternion.copy(camera.quaternion);
    const cut = vessel.cutFace.visible;
    vessel.cutaway(false);
    hands.hide();
    wheel.visible = false;
    touch.visible = false;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    renderer.render(scene, lens);
    const back = ctx.createRadialGradient(w * 0.23, h * 0.19, 0, w * 0.45, h * 0.5, h * 0.69);
    back.addColorStop(0, '#29434a');
    back.addColorStop(0.65, '#112023');
    back.addColorStop(1, '#070b0b');
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, w, h);
    const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    sh.addColorStop(0, '#010202');
    sh.addColorStop(0.51, '#010202cc');
    sh.addColorStop(1, '#01020200');
    ctx.save();
    ctx.translate(w / 2, h / 2 + mid * scale);
    ctx.scale((piece.radii[0] + 0.59) * scale, (piece.radii[0] + 0.59) * 0.23 * scale);
    ctx.fillStyle = sh;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.drawImage(canvas, 0, 0);
    vessel.cutaway(cut);
    wheel.visible = true;
    touch.visible = true;
    resize();
    renderer.render(scene, camera);
    return ctx.canvas;
  }
  resize();
  update();
  requestAnimationFrame(animate);
  return {
    update,
    rotate,
    portrait,
    frame,
    focus(level) {
      hover = { t: level };
    },
    cutaway(on) {
      vessel.cutaway(on);
      dirty = true;
    },
    busy() {
      return !!active;
    },
    speed(value) {
      rpm = value;
    },
    wobble(amount, angle) {
      amount = Math.min(1, amount);
      if (amount === 0 && vessel.uniforms.strain.value === 0) return;
      vessel.uniforms.strain.value = amount;
      vessel.uniforms.bend.value.set(Math.sin(angle), Math.cos(angle));
      dirty = true;
    },
    collapse() {
      hands.hide();
      hover = null;
      collapse = { time: 0 };
      events.impact();
      active = null;
      queued = null;
      cursor.hidden = true;
      canvas.style.cursor = 'default';
    },
    recover() {
      collapse = null;
      vessel.uniforms.fold.value = 0;
      vessel.uniforms.strain.value = 0;
      dirty = true;
      spin = 0;
      canvas.style.cursor = 'grab';
    },
    stroke(m, i) {
      vessel.draw(m, i);
      dirty = true;
    },
    trim(v) {
      vessel.uniforms.trim.value = v;
    },
    play(on) {
      turning = on;
      if (!on) spin = 0;
    },
    pause(on) {
      paused = on;
      if (on) events.sound(0, 0, false, 0);
      cursor.hidden = true;
    },
    direction() {
      return axis.rotation.y;
    },
  };
}
