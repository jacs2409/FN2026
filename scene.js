const postal = document.querySelector('.postal');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
let unmountScene;
let loading = false;

const snowVertex = `
  uniform float elapsed;
  uniform float breeze;
  uniform float aspect;
  uniform float halfFov;
  uniform float pixelRatio;
  uniform vec2 pointer;
  attribute vec4 seed;
  varying float opacity;
  varying float softness;

  void main() {
    float distanceToCamera = cameraPosition.z - position.z;
    vec2 halfView = distanceToCamera * halfFov * vec2(aspect, 1.0);
    float nearCamera = clamp((40.0 - distanceToCamera) / 29.0, 0.0, 1.0);
    float fall = fract(seed.x + elapsed * seed.y * (0.95 + nearCamera * 0.6));
    float sway = sin(elapsed * 0.72 + seed.z * 6.283 + fall * 6.0) * 0.04;
    float wind = fall * (0.11 + breeze * 0.11) + sway;
    vec2 screen = vec2(position.x * 2.24 + wind, 1.13 - fall * 2.26);
    screen -= pointer * (0.012 + nearCamera * 0.032);
    vec4 view = modelViewMatrix * vec4(screen * halfView, position.z, 1.0);
    gl_Position = projectionMatrix * view;
    float depthSize = 1.0 + 1.45 * nearCamera * nearCamera * nearCamera;
    gl_PointSize = clamp((0.9 + seed.w * 1.55) * 26.0 / -view.z * depthSize, 0.9, 10.0) * pixelRatio;
    opacity = mix(0.22, 0.62, seed.w) * smoothstep(0.0, 0.09, fall)
      * (1.0 - smoothstep(0.9, 1.0, fall));
    softness = nearCamera;
  }
`;

const snowFragment = `
  varying float opacity;
  varying float softness;

  void main() {
    float radius = length(gl_PointCoord - 0.5);
    float alpha = 1.0 - smoothstep(mix(0.26, 0.04, softness), 0.48, radius);
    gl_FragColor = vec4(vec3(0.94), alpha * opacity);
  }
`;

const mistVertex = `
  varying vec2 screen;

  void main() {
    screen = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const mistFragment = `
  uniform float elapsed;
  uniform float density;
  uniform vec2 pointer;
  varying vec2 screen;

  float hash(vec2 seed) {
    vec3 cell = fract(seed.xyx * 0.1031);
    cell += dot(cell, cell.yzx + 33.33);
    return fract((cell.x + cell.y) * cell.z);
  }

  float noise(vec2 coords) {
    vec2 cell = floor(coords);
    vec2 local = fract(coords);
    vec2 ease = local * local * (3.0 - 2.0 * local);
    return mix(
      mix(hash(cell), hash(cell + vec2(1.0, 0.0)), ease.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), ease.x),
      ease.y
    );
  }

  void main() {
    vec2 p = screen + pointer * vec2(0.008, 0.004);
    float drift = elapsed * 0.021;
    float cloud = noise(p * vec2(6.0, 19.0) - vec2(drift, 0.0));
    cloud = cloud * 0.66 + noise(p * vec2(13.0, 43.0) + vec2(drift * 0.7, 1.5)) * 0.34;
    vec2 upper = (p - vec2(0.69, 0.57)) / vec2(0.46, 0.105);
    vec2 lower = (p - vec2(0.44, 0.25)) / vec2(0.62, 0.082);
    upper.y += (cloud - 0.5) * 0.58;
    lower.y -= (cloud - 0.5) * 0.86;
    float veil = exp(-dot(upper, upper) * 2.1) * 0.57 + exp(-dot(lower, lower) * 2.3);
    gl_FragColor = vec4(vec3(0.76), veil * cloud * density);
  }
`;

function createSnow(three, atmosphere, count) {
  const vertices = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  for (let index = 0; index < count; index++) {
    vertices[index * 3] = Math.random() - 0.5;
    vertices[index * 3 + 2] = -20 + Math.pow(Math.random(), 1.6) * 33;
    seeds.set([Math.random(), 0.026 + Math.random() * 0.033, Math.random(), Math.random()], index * 4);
  }

  const geometry = new three.BufferGeometry();
  geometry.setAttribute('position', new three.BufferAttribute(vertices, 3));
  geometry.setAttribute('seed', new three.BufferAttribute(seeds, 4));
  const material = new three.ShaderMaterial({
    vertexShader: snowVertex,
    fragmentShader: snowFragment,
    uniforms: {
      elapsed: atmosphere.elapsed,
      breeze: atmosphere.breeze,
      pointer: atmosphere.pointer,
      aspect: { value: 1 },
      halfFov: { value: Math.tan(43 * Math.PI / 360) },
      pixelRatio: { value: 1 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const snow = new three.Points(geometry, material);
  snow.frustumCulled = false;
  snow.renderOrder = 1;
  return snow;
}

function createMist(three, atmosphere) {
  const material = new three.ShaderMaterial({
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
    uniforms: { elapsed: atmosphere.elapsed, density: atmosphere.density, pointer: atmosphere.pointer },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mist = new three.Mesh(new three.PlaneGeometry(2, 2), material);
  mist.frustumCulled = false;
  return mist;
}

function mountScene(three, gsap, canvas, context) {
  const renderer = new three.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const camera = new three.PerspectiveCamera(43, 1, 0.1, 70);
  camera.position.z = 24;

  const atmosphere = {
    elapsed: { value: 0 },
    breeze: { value: 0.2 },
    density: { value: 0.17 },
    pointer: { value: new three.Vector2() },
  };
  const snow = createSnow(three, atmosphere, 360);
  const mist = createMist(three, atmosphere);
  const scene = new three.Scene();
  scene.add(mist, snow);

  const field = { x: 0, y: 0 };
  const setX = gsap.quickTo(field, 'x', { duration: 1.4, ease: 'power3.out' });
  const setY = gsap.quickTo(field, 'y', { duration: 1.4, ease: 'power3.out' });
  const layers = [...postal.querySelectorAll('[data-parallax]')].map(element => ({
    element,
    depth: Number(element.dataset.parallax),
  }));
  let lastX = 0;
  let lastY = 0;
  let elapsedPaint = 0;
  let lost = false;
  let mounted = true;

  function resize() {
    const { clientWidth: width, clientHeight: height } = postal;
    if (!width || !height) return;
    const compact = width < 820;
    const pixelRatio = Math.min(devicePixelRatio, compact ? 1.25 : 1.5, Math.sqrt(1450000 / (width * height)));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    snow.material.uniforms.aspect.value = camera.aspect;
    snow.material.uniforms.pixelRatio.value = pixelRatio;
    snow.geometry.setDrawRange(0, compact ? 205 : 360);
  }

  function paint(_time, ms) {
    elapsedPaint += Math.min(ms, 60);
    if (elapsedPaint < 31) return;
    atmosphere.elapsed.value += elapsedPaint / 1000;
    elapsedPaint = 0;
    atmosphere.pointer.value.set(field.x, -field.y);
    if (Math.abs(field.x - lastX) + Math.abs(field.y - lastY) > 0.001) {
      lastX = field.x;
      lastY = field.y;
      for (const { element, depth } of layers) {
        element.setAttribute('transform', `translate(${(field.x * depth).toFixed(3)} ${(field.y * depth * 0.6).toFixed(3)})`);
      }
    }
    renderer.render(scene, camera);
  }

  function move(event) {
    if (!finePointer.matches || event.pointerType === 'touch') return;
    setX(event.clientX / postal.clientWidth * 2 - 1);
    setY(event.clientY / postal.clientHeight * 2 - 1);
  }

  function center() {
    setX(0);
    setY(0);
  }

  resize();
  renderer.render(scene, camera);
  const loops = [];
  const choreography = gsap.context(() => {
    loops.push(gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } })
      .to(atmosphere.breeze, { value: 1.25, duration: 9 })
      .to(atmosphere.density, { value: 0.32, duration: 13 }, 2));
    gsap.from('.greeting', { y: 9, opacity: 0.8, duration: 1.45, ease: 'power2.out', clearProps: 'transform,opacity' });
  }, postal);

  function refreshClock() {
    const running = mounted && !document.hidden && !lost;
    gsap.ticker.remove(paint);
    elapsedPaint = 0;
    if (running) gsap.ticker.add(paint);
    for (const loop of loops) loop.paused(!running);
  }

  function handleLoss(event) {
    event.preventDefault();
    lost = true;
    postal.classList.remove('has-depth');
    refreshClock();
  }

  function handleRestore() {
    lost = false;
    resize();
    renderer.render(scene, camera);
    postal.classList.add('has-depth');
    refreshClock();
  }

  const sizes = new ResizeObserver(resize);
  sizes.observe(postal);
  postal.addEventListener('pointermove', move, { passive: true });
  postal.addEventListener('pointerleave', center);
  document.addEventListener('visibilitychange', refreshClock);
  canvas.addEventListener('webglcontextlost', handleLoss);
  canvas.addEventListener('webglcontextrestored', handleRestore);
  canvas.className = 'atmosphere';
  canvas.setAttribute('aria-hidden', 'true');
  postal.append(canvas);
  postal.classList.add('has-depth');
  refreshClock();

  return () => {
    mounted = false;
    refreshClock();
    choreography.revert();
    setX.tween.kill();
    setY.tween.kill();
    sizes.disconnect();
    postal.removeEventListener('pointermove', move);
    postal.removeEventListener('pointerleave', center);
    document.removeEventListener('visibilitychange', refreshClock);
    canvas.removeEventListener('webglcontextlost', handleLoss);
    canvas.removeEventListener('webglcontextrestored', handleRestore);
    for (const { element } of layers) element.removeAttribute('transform');
    postal.classList.remove('has-depth');
    canvas.remove();
    for (const object of [snow, mist]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

function loadGsap() {
  if (globalThis.gsap) return Promise.resolve(globalThis.gsap);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/gsap.min.js', import.meta.url).href;
    script.onload = () => resolve(globalThis.gsap);
    script.onerror = () => {
      script.remove();
      reject(new Error('No se pudo cargar GSAP.'));
    };
    document.head.append(script);
  });
}

async function syncMotion() {
  if (reducedMotion.matches) {
    unmountScene?.();
    unmountScene = undefined;
    return;
  }
  if (loading || unmountScene) return;

  loading = true;
  let context;
  try {
    const canvas = document.createElement('canvas');
    context = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
    if (!context) return;
    const [three, gsap] = await Promise.all([
      import('./vendor/three.module.min.js'),
      loadGsap(),
    ]);
    if (!reducedMotion.matches && gsap) unmountScene = mountScene(three, gsap, canvas, context);
  } catch (error) {
    // The SVG remains available when the 3D layer cannot be started.
    console.warn('No se pudo inicializar la capa 3D de la postal.', error);
  } finally {
    if (!unmountScene) context?.getExtension('WEBGL_lose_context')?.loseContext();
    loading = false;
  }
}

// Evita animar SVG y partículas cuando la pestaña no está visible.
function syncVisibility() {
  postal.classList.toggle('is-paused', document.hidden);
}
document.addEventListener('visibilitychange', syncVisibility);
syncVisibility();
reducedMotion.addEventListener('change', syncMotion);
syncMotion();
