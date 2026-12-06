import * as THREE from 'three';
import { createPointerController } from './deformation';
import { createLogo } from './createLogo';

export interface SceneContext {
  container: HTMLElement;
  handlePointerMove: (e: PointerEvent) => void;
  handlePointerLeave: () => void;
  dispose: () => void;
}

// Default pose: facing the camera. The cursor tilts the emblem around it until the
// emblem is spun by hand; a double-click or double-tap returns it here.
const REST_PITCH = 0;
const REST_YAW = 0;
const REST_ROLL = 0;

/**
 * Direction in which the emblem's front faces mirror the camera at the rest pose.
 * The key softbox is placed along it, so the faces always pick up the key.
 */
function restReflectionDirection(): THREE.Vector3 {
  const normal = new THREE.Vector3(0, 0, 1).applyEuler(
    new THREE.Euler(REST_PITCH, REST_YAW, REST_ROLL),
  );
  const view = new THREE.Vector3(0, 0, -1);
  return view.sub(normal.multiplyScalar(2 * view.dot(normal))).normalize();
}

/**
 * Product-photography reflection studio, captured into a PMREM environment map.
 *
 * The emblem is fully metallic, so everything it shows is a reflection of this scene:
 * - a large, graded softbox behind the camera (upper left) turns the front faces silver,
 *   brighter toward the upper left and falling off to the lower right;
 * - thin, hard strips at grazing angles land on the narrow bevels as crisp white edge lines;
 * - the rest of the studio is near-black, so sidewalls facing away from the key stay dark.
 */
function createStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const reflectionScene = new THREE.Scene();
  reflectionScene.background = new THREE.Color(0x050506);

  const disposables: { dispose: () => void }[] = [];

  const addCard = (
    w: number,
    h: number,
    intensity: number,
    pos: [number, number, number],
    map?: THREE.Texture,
  ) => {
    const geom = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(intensity, intensity, intensity),
      map,
      side: THREE.DoubleSide,
    });
    const card = new THREE.Mesh(geom, mat);
    card.position.set(...pos);
    card.lookAt(0, 0, 0);
    reflectionScene.add(card);
    disposables.push(geom, mat);
  };

  // Diagonal falloff for the key softbox: bright upper-left corner, dim lower-right.
  const gradientCanvas = document.createElement('canvas');
  gradientCanvas.width = gradientCanvas.height = 256;
  const g = gradientCanvas.getContext('2d')!;
  const grad = g.createLinearGradient(0, 256, 256, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#8a8a8a');
  grad.addColorStop(1, '#2a2a2a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const gradientTexture = new THREE.CanvasTexture(gradientCanvas);
  gradientTexture.colorSpace = THREE.SRGBColorSpace;
  disposables.push(gradientTexture);

  // Key softbox texture: dim steel-gray overall with a soft, off-centre hot spot.
  // The front faces only see the middle of the key (about ±13° around the reflection
  // direction), so the hot spot paints a highlight-to-shadow sweep across the logo instead
  // of flat white. Tilting slides the sweep around gradually rather than switching it off.
  // Seen from the emblem, canvas right is world left, so the spot sits right of centre
  // to land on the upper-left of the logo.
  const keyCanvas = document.createElement('canvas');
  keyCanvas.width = keyCanvas.height = 512;
  const k = keyCanvas.getContext('2d')!;
  // A bright, tight core with a darker ring around it gives the face-on view a strong
  // highlight-to-shadow sweep (and makes the brushed streaks visible). Beyond the ring the
  // base stays even, so tilts only slide the highlight rather than going dark.
  k.fillStyle = '#8a8a8a';
  k.fillRect(0, 0, 512, 512);
  const spot = k.createRadialGradient(290, 215, 0, 290, 215, 180);
  spot.addColorStop(0, '#ffffff');
  spot.addColorStop(0.15, '#d8d8d8');
  spot.addColorStop(0.38, '#6a6a6a');
  spot.addColorStop(0.7, '#8a8a8a');
  spot.addColorStop(1, '#8a8a8a');
  k.fillStyle = spot;
  k.fillRect(0, 0, 512, 512);
  const keyTexture = new THREE.CanvasTexture(keyCanvas);
  keyTexture.colorSpace = THREE.SRGBColorSpace;
  disposables.push(keyTexture);

  // Key softbox along the front faces' reflection direction, wide enough that tilted
  // faces still pick up its dim base until the 45° fills take over.
  const key = restReflectionDirection().multiplyScalar(7);
  addCard(14, 11, 1.15, [key.x, key.y, key.z], keyTexture);

  // Fill softboxes around the studio, so the emblem keeps reading as lit steel at any
  // spin angle rather than only at the rest pose. Gaps between them stay black for contrast.
  addCard(6, 2.6, 1.8, [0.5, 6, -2.5], gradientTexture); // top, slightly behind
  addCard(2.6, 6, 1.5, [-6.5, -0.5, -1.5], gradientTexture); // left
  addCard(2.6, 6, 1.1, [6.5, 0.5, 1.5], gradientTexture); // right, slightly in front
  addCard(4, 3, 1.3, [1.5, 1, -7], gradientTexture); // behind the emblem
  addCard(5, 2, 0.7, [-1, -6, 2]); // low floor bounce
  addCard(2.6, 6, 1.6, [-5, 1, 5], gradientTexture); // front-left, for faces turned ~45°
  addCard(2.6, 6, 1.1, [5, -0.5, 5], gradientTexture); // front-right

  // Hard strips at grazing angles: picked up only by bevels, as thin edge lines.
  addCard(10, 0.5, 30, [-1.0, 5.2, 1.0]); // overhead: top edges
  addCard(0.5, 10, 26, [-5.2, 0.6, 1.2]); // left: left-facing edges
  addCard(0.3, 9, 5, [5.2, 0.4, 0.6]); // right: faint counter-edge
  addCard(7, 0.3, 3, [0.5, -5.0, 1.0]); // floor bounce: faint bottom edges

  const cubeTarget = new THREE.WebGLCubeRenderTarget(512, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });

  const cubeCamera = new THREE.CubeCamera(0.1, 100, cubeTarget);
  cubeCamera.update(renderer, reflectionScene);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileCubemapShader();
  const envTarget = pmremGenerator.fromCubemap(cubeTarget.texture);

  disposables.forEach((d) => d.dispose());
  cubeTarget.dispose();
  pmremGenerator.dispose();

  return envTarget;
}

/**
 * Fine horizontal streaks for a brushed-steel finish, used as a roughness map.
 * Extruded caps get planar UVs in model units, so the streaks run horizontally across
 * the front faces, matching the anisotropy direction.
 */
function createBrushedRoughnessTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgb(150,150,150)';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 9000; i++) {
    const y = Math.random() * size;
    const x = Math.random() * size;
    const len = 60 + Math.random() * 420;
    const v = 100 + Math.random() * 110;
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.25 + Math.random() * 0.35})`;
    ctx.lineWidth = 0.6 + Math.random() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.8, 0.8);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

export function initOctacityScene(container: HTMLElement): SceneContext {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  // 1. Scene: Background seen by camera remains pure black
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  // Height offset for logo positioning: placed slightly higher for balanced vertical hierarchy
  const LOGO_CENTER_Y = 0.28;

  // 2. Camera
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
  const updateCameraPosition = () => {
    const aspect = camera.aspect;
    if (aspect < 1.0) {
      camera.position.set(0, 0.0, 5.2 / Math.max(aspect, 0.55));
    } else {
      camera.position.set(0, 0.0, 4.7);
    }
    camera.lookAt(0, 0.0, 0);
  };
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  updateCameraPosition();

  // 3. Renderer (Physically correct rendering with ACESFilmic tone mapping)
  const renderer = new THREE.WebGLRenderer({
    powerPreference: 'high-performance',
    antialias: true,
    alpha: false,
    stencil: false,
    depth: true,
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  container.appendChild(renderer.domElement);

  // 4. HDR Studio Reflection Environment
  const envTarget = createStudioEnvMap(renderer);
  scene.environment = envTarget.texture;

  // 5. 3D Logo Emblem (positioned slightly higher)
  const { group: logo, inner, outer, material, geometries } = createLogo();
  logo.position.y = LOGO_CENTER_Y;

  // Brushed, polished steel. Fully metallic: all shading comes from the studio env map,
  // so there are no direct lights to flatten the faces.
  const brushedTexture = createBrushedRoughnessTexture();
  brushedTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  material.color.set(0xc9c9cd);
  material.metalness = 1.0;
  material.roughness = 0.3; // scaled by the brushed map to roughly 0.12-0.25
  material.roughnessMap = brushedTexture;
  material.clearcoat = 0.6;
  material.clearcoatRoughness = 0.06;
  material.envMapIntensity = 1.0;
  material.needsUpdate = true;

  scene.add(logo);

  // 8. Pointer Controller
  const pointerController = createPointerController();

  // Reduced motion preference. Windows turns this on whenever "Animation effects" is off,
  // so rather than freezing the emblem, reduced motion gets a gentle version: no fast
  // 360-degree intro spin and no flick momentum, a smaller idle sway, and everything else
  // (hover tilt, idle split, icon light) unchanged.
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = mediaQuery.matches;
  const handleMotionChange = (e: MediaQueryListEvent) => {
    isReducedMotion = e.matches;
  };
  mediaQuery.addEventListener('change', handleMotionChange);

  // 9. Interaction Handlers (Displacement calculated relative to projected logo center)
  const projectedLogoCenter = new THREE.Vector3();

  const handlePointerMove = (e: PointerEvent) => {
    // Once spun by hand, the emblem keeps its orientation and ignores the cursor
    // until it is reset.
    // Touch has no hover: a finger on the screen is a spin, not a cursor.
    if (dragPointerId !== null || isSpun || e.pointerType === 'touch') return;

    const rect = container.getBoundingClientRect();

    // Pointer in standard viewport NDC
    const pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const pointerY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    // Project the actual 3D logo center into screen/NDC space
    projectedLogoCenter.copy(logo.position);
    projectedLogoCenter.project(camera);

    // Displacement relative to logo center (0,0 when pointer is directly over logo)
    const relativeX = pointerX - projectedLogoCenter.x;
    const relativeY = pointerY - projectedLogoCenter.y;

    const sensitivity = 1.35;
    const x = THREE.MathUtils.clamp(relativeX * sensitivity, -1, 1);
    const y = THREE.MathUtils.clamp(relativeY * sensitivity, -1, 1);

    pointerController.setTargetPointer(x, y, true);
  };

  const handlePointerLeave = () => {
    pointerController.setTargetPointer(0, 0, false);
  };

  // 10. Hover tilt limits around the current orientation
  const MAX_YAW = THREE.MathUtils.degToRad(18);
  const MAX_PITCH = THREE.MathUtils.degToRad(13);

  // 10b. Press-and-drag spin (mouse, pen and touch). Unlimited rotation on any axis:
  // horizontal drags turn the emblem around the screen's vertical axis, vertical drags
  // around the horizontal axis. On release it keeps spinning with decaying momentum and
  // then stays where it stopped. A double-click or double-tap eases it back to rest.
  const restQuaternion = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(REST_PITCH, REST_YAW, REST_ROLL),
  );
  const spinQuaternion = restQuaternion.clone();
  const hoverQuaternion = new THREE.Quaternion();
  const hoverEuler = new THREE.Euler();
  const stepQuaternion = new THREE.Quaternion();
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const AXIS_Y = new THREE.Vector3(0, 1, 0);

  const RADIANS_PER_PIXEL = 0.009;
  const MOMENTUM_DECAY = 2.5; // per second
  const MAX_SPIN_SPEED = Math.PI * 3; // rad/s, caps a hard flick at 1.5 turns per second
  const RESET_RATE = 7; // per second, for the eased return to rest
  const DRAG_THRESHOLD = 4; // px a press must move before it counts as a spin
  const DOUBLE_TAP_MS = 320;
  const DOUBLE_TAP_PX = 30;

  // Intro: shortly after load the emblem does one full turn and settles face-on, so it
  // reads as a 3D object that moves before anyone touches it. The direction is picked at
  // random from the eight screen directions (top, right, bottom, left and the diagonals).
  const INTRO_DELAY = 0.5; // seconds after the first frame
  const INTRO_DURATION = 1.8; // seconds
  const INTRO_ANGLE = Math.PI * 2;
  const INTRO_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
    [0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1],
  ];
  const [introDx, introDy] = INTRO_DIRECTIONS[Math.floor(Math.random() * INTRO_DIRECTIONS.length)];
  // Axis that makes the front face move toward (dx, dy) on screen.
  const introAxis = new THREE.Vector3(-introDy, introDx, 0).normalize();
  let introActive = !isReducedMotion;
  let introStart: number | null = null;
  // Time the idle sway starts from, so it begins at zero right where the intro ends.
  let swayStart = 0;

  // Idle sway around the face-on pose: slow enough to read as calm, wide enough for the
  // sidewalls and bevels to catch the light.
  const SWAY_YAW = THREE.MathUtils.degToRad(10);
  const SWAY_PITCH = THREE.MathUtils.degToRad(3.5);
  const SWAY_YAW_PERIOD = 7; // seconds
  const SWAY_PITCH_PERIOD = 9.5;
  const REDUCED_SWAY_SCALE = 0.5; // sway amplitude under reduced motion

  // Idle split: after 30 s with no pointer movement or touch, the hub and inner spokes
  // lift forward off the ring and turn clockwise, then the outer handles slide out and
  // turn counter-clockwise, then both settle back. Turns are 90 degrees, two spoke
  // steps, so the emblem looks identical when the parts merge again.
  const SPLIT_IDLE_MS = 30_000;
  const SPLIT_TURN = Math.PI / 2;
  const SPLIT_INNER_LIFT = 0.22; // toward the viewer
  const SPLIT_OUTER_DROP = 0.12; // away from the viewer
  const SPLIT_OUTER_SPREAD = 0.06; // radial scale, clears the handles off the ring
  // Phase boundaries in seconds: separate, inner turn, outer turn, merge.
  const SPLIT_SEPARATE_END = 0.6;
  const SPLIT_INNER_END = 1.5;
  const SPLIT_OUTER_END = 2.4;
  const SPLIT_DURATION = 3.0;
  let lastActivity = performance.now();
  let splitStart: number | null = null;

  const easeInOut = (t: number) => {
    const c = THREE.MathUtils.clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  };

  const setSplitPose = (apart: number, innerTurn: number, outerTurn: number) => {
    inner.position.z = SPLIT_INNER_LIFT * apart;
    inner.rotation.z = innerTurn;
    outer.position.z = -SPLIT_OUTER_DROP * apart;
    outer.scale.setScalar(1 + SPLIT_OUTER_SPREAD * apart);
    outer.scale.z = 1;
    outer.rotation.z = outerTurn;
  };

  // Pose at t seconds into the split.
  const setSplitPoseAt = (t: number) => {
    const apart =
      t < SPLIT_SEPARATE_END
        ? easeInOut(t / SPLIT_SEPARATE_END)
        : 1 - easeInOut((t - SPLIT_OUTER_END) / (SPLIT_DURATION - SPLIT_OUTER_END));
    const innerTurn =
      -SPLIT_TURN * easeInOut((t - SPLIT_SEPARATE_END) / (SPLIT_INNER_END - SPLIT_SEPARATE_END));
    const outerTurn =
      SPLIT_TURN * easeInOut((t - SPLIT_INNER_END) / (SPLIT_OUTER_END - SPLIT_INNER_END));
    setSplitPose(apart, innerTurn, outerTurn);
  };

  const endSplit = () => {
    splitStart = null;
    setSplitPose(0, 0, 0);
  };

  // Any pointer movement, press or touch counts as activity and restarts the countdown.
  const markActivity = () => {
    lastActivity = performance.now();
  };

  // Angular velocity in rad/s: x around the vertical axis, y around the horizontal axis.
  const spinVelocity = new THREE.Vector2();
  let dragPointerId: number | null = null;
  let lastDragX = 0;
  let lastDragY = 0;
  let lastDragTime = 0;
  let dragStartX = 0;
  let dragStartY = 0;
  // True once the emblem has been turned by hand; disables the cursor tilt.
  let isSpun = false;
  let isResetting = false;
  let lastTapTime = -Infinity;
  let lastTapX = 0;
  let lastTapY = 0;

  const resetToRest = () => {
    isSpun = false;
    introActive = false;
    isResetting = true;
    spinVelocity.set(0, 0);
  };

  const rotateBy = (aroundY: number, aroundX: number) => {
    spinQuaternion.premultiply(stepQuaternion.setFromAxisAngle(AXIS_Y, aroundY));
    spinQuaternion.premultiply(stepQuaternion.setFromAxisAngle(AXIS_X, aroundX));
    spinQuaternion.normalize();
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (dragPointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;

    // Double-click / double-tap: handled here rather than with 'dblclick', which touch
    // browsers do not fire reliably on a canvas with touch-action: none.
    const isDoubleTap =
      e.timeStamp - lastTapTime < DOUBLE_TAP_MS &&
      Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < DOUBLE_TAP_PX;
    lastTapTime = isDoubleTap ? -Infinity : e.timeStamp;
    lastTapX = e.clientX;
    lastTapY = e.clientY;
    if (isDoubleTap) {
      endSplit();
      resetToRest();
      return;
    }

    // Grabbing the emblem mid-split snaps it back together, so a spin always turns
    // the whole emblem.
    if (splitStart !== null) endSplit();

    dragPointerId = e.pointerId;
    container.setPointerCapture(e.pointerId);
    container.classList.add('is-dragging');
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    lastDragTime = e.timeStamp;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    spinVelocity.set(0, 0);
  };

  const handleDragMove = (e: PointerEvent) => {
    if (e.pointerId !== dragPointerId) return;

    // A press only becomes a spin once it moves, so a plain click leaves the pose alone.
    if (!isSpun) {
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < DRAG_THRESHOLD) return;
      // Fold the current cursor tilt into the spin so taking over does not jump.
      spinQuaternion.copy(logo.quaternion);
      pointerController.setTargetPointer(0, 0, false);
      pointerController.update(1, true); // drop the smoothed tilt to zero immediately
      isSpun = true;
      isResetting = false;
      introActive = false;
    }

    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    const dt = Math.max((e.timeStamp - lastDragTime) / 1000, 1 / 240);
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    lastDragTime = e.timeStamp;

    const aroundY = dx * RADIANS_PER_PIXEL;
    const aroundX = dy * RADIANS_PER_PIXEL;
    rotateBy(aroundY, aroundX);

    // Smoothed release velocity, so a flick keeps spinning.
    spinVelocity.lerp(new THREE.Vector2(aroundY / dt, aroundX / dt), 0.5);
    spinVelocity.clampLength(0, MAX_SPIN_SPEED);
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (e.pointerId !== dragPointerId) return;
    dragPointerId = null;
    container.classList.remove('is-dragging');
    if (container.hasPointerCapture(e.pointerId)) {
      container.releasePointerCapture(e.pointerId);
    }
    // A pause before letting go means no flick.
    if (e.timeStamp - lastDragTime > 80 || isReducedMotion) {
      spinVelocity.set(0, 0);
    }
  };

  window.addEventListener('pointermove', markActivity);
  window.addEventListener('pointerdown', markActivity);
  window.addEventListener('wheel', markActivity, { passive: true });
  container.addEventListener('pointerdown', handlePointerDown);
  container.addEventListener('pointermove', handleDragMove);
  container.addEventListener('pointerup', handlePointerUp);
  container.addEventListener('pointercancel', handlePointerUp);

  // 11. Animation Loop
  let animationFrameId: number;
  let lastTime = performance.now();
  let isVisible = document.visibilityState === 'visible';

  const handleVisibilityChange = () => {
    isVisible = document.visibilityState === 'visible';
    if (isVisible) {
      lastTime = performance.now();
      lastActivity = lastTime;
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  const animate = (currentTime: number) => {
    animationFrameId = requestAnimationFrame(animate);

    if (!isVisible) return;

    const delta = Math.min((currentTime - lastTime) / 1000, 0.1);
    lastTime = currentTime;

    pointerController.update(delta, false);
    const smoothed = pointerController.getSmoothedPointer();
    const active = pointerController.getSmoothedActive();

    // Intro turn-in, momentum after a flick, or the eased return after a reset.
    if (introActive) {
      if (introStart === null) introStart = currentTime + INTRO_DELAY * 1000;
      const t = THREE.MathUtils.clamp((currentTime - introStart) / 1000 / INTRO_DURATION, 0, 1);
      const remaining = Math.pow(1 - t, 3); // ease-out cubic
      spinQuaternion.setFromAxisAngle(introAxis, -INTRO_ANGLE * remaining);
      swayStart = currentTime;
      if (t >= 1) introActive = false;
    } else if (dragPointerId === null) {
      if (isResetting) {
        spinQuaternion.slerp(restQuaternion, 1 - Math.exp(-RESET_RATE * delta));
        if (spinQuaternion.angleTo(restQuaternion) < 1e-3) {
          spinQuaternion.copy(restQuaternion);
          isResetting = false;
        }
      } else if (spinVelocity.lengthSq() > 1e-4) {
        rotateBy(spinVelocity.x * delta, spinVelocity.y * delta);
        spinVelocity.multiplyScalar(Math.exp(-MOMENTUM_DECAY * delta));
      }
    }

    // Idle split: start once nothing has moved for SPLIT_IDLE_MS and the emblem is at
    // rest (no intro, drag, momentum or reset in progress).
    if (
      splitStart === null &&
      !introActive &&
      !isResetting &&
      dragPointerId === null &&
      spinVelocity.lengthSq() <= 1e-4 &&
      currentTime - lastActivity > SPLIT_IDLE_MS
    ) {
      splitStart = currentTime;
    }
    if (splitStart !== null) {
      const t = (currentTime - splitStart) / 1000;
      if (t >= SPLIT_DURATION) {
        endSplit();
        lastActivity = currentTime; // next split after another full idle period
      } else {
        setSplitPoseAt(t);
      }
    }

    const swayTime = (currentTime - swayStart) * 0.001;

    // Idle sway in the default pose; fades out while the cursor tilts the emblem,
    // and stops once it has been spun by hand.
    const idleAmount =
      (isSpun || introActive ? 0 : 1.0 - active) * (isReducedMotion ? REDUCED_SWAY_SCALE : 1);
    const idleYaw = Math.sin((swayTime / SWAY_YAW_PERIOD) * Math.PI * 2) * SWAY_YAW * idleAmount;
    const idlePitch =
      Math.sin((swayTime / SWAY_PITCH_PERIOD) * Math.PI * 2) * SWAY_PITCH * idleAmount;

    // Cursor tilt, applied on top of the spun orientation
    hoverEuler.set(-smoothed.y * MAX_PITCH + idlePitch, smoothed.x * MAX_YAW + idleYaw, 0);
    hoverQuaternion.setFromEuler(hoverEuler);
    logo.quaternion.copy(hoverQuaternion).multiply(spinQuaternion);

    renderer.render(scene, camera);
  };

  animationFrameId = requestAnimationFrame(animate);

  // 12. Resize Handling
  const handleResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    updateCameraPosition();

    renderer.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);

  // 13. Teardown
  const dispose = () => {
    cancelAnimationFrame(animationFrameId);
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    mediaQuery.removeEventListener('change', handleMotionChange);
    window.removeEventListener('pointermove', markActivity);
    window.removeEventListener('pointerdown', markActivity);
    window.removeEventListener('wheel', markActivity);
    container.removeEventListener('pointerdown', handlePointerDown);
    container.removeEventListener('pointermove', handleDragMove);
    container.removeEventListener('pointerup', handlePointerUp);
    container.removeEventListener('pointercancel', handlePointerUp);

    geometries.forEach((g) => g.dispose());
    material.dispose();
    brushedTexture.dispose();
    envTarget.dispose();
    renderer.dispose();

    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    container,
    handlePointerMove,
    handlePointerLeave,
    dispose,
  };
}
