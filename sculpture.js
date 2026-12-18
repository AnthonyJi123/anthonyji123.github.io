import { makeKnot, rotation } from './knot.js';

const canvas = document.querySelector('figure canvas');
const poster = document.querySelector('.knot');
const caption = document.querySelector('figcaption');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const vertex = `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 smoothNormal;
  layout(location=3) in vec2 surface;
  uniform mat3 orientation;
  uniform vec3 frame;
  out vec3 color;

  void main() {
    vec3 p = orientation * position;
    gl_Position = vec4((p.xy - frame.xy) * frame.z, -p.z * .2, 1.);
    vec3 n = orientation * normal;
    vec3 light = vec3(-.42, .77, .47);
    float soft = dot(orientation * smoothNormal, light);
    float key = dot(n, light);
    float l = (.42 + .58 * max(-.45, soft)) * (.82 + .18 * max(-.6, key))
            * (.52 + .48 * surface.y) * surface.x;
    float spec = (.22 * pow(max(0., dot(n, vec3(-.24, .5, .83))), 10.)
                + .18 * pow(max(0., dot(n, vec3(.7, .68, .22))), 6.)) * surface.x;
    color = vec3(1.17, .42, .105) * pow(vec3(l), vec3(.47, 1.12, 1.6))
          + spec * vec3(1., .95, .72);
  }`;

const fragment = `#version 300 es
  precision highp float;
  in vec3 color;
  out vec4 pixel;
  void main() { pixel = vec4(color, 1.); }`;

function createRenderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  const orientation = gl.getUniformLocation(program, 'orientation');
  const frame = gl.getUniformLocation(program, 'frame');
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  const { vertices, indices } = makeKnot();
  for (const [target, data] of [[gl.ARRAY_BUFFER, vertices], [gl.ELEMENT_ARRAY_BUFFER, indices]]) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }
  const stride = 11;
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 3 ? 2 : 3, gl.FLOAT, false, stride * 4, i * 12);
  }
  const count = indices.length;
  // Only retain sparse points on the CPU for framing the rotating silhouette.
  const points = [];
  for (let i = 0; i < vertices.length; i += 31 * stride) {
    points.push(vertices[i], vertices[i + 1], vertices[i + 2]);
  }
  return (matrix) => {
    let left = 5, right = -5, bottom = 5, top = -5;
    for (let i = 0; i < points.length; i += 3) {
      const x = matrix[0] * points[i] + matrix[3] * points[i+1] + matrix[6] * points[i+2];
      const y = matrix[1] * points[i] + matrix[4] * points[i+1] + matrix[7] * points[i+2];
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
    const scale = 1.94 / Math.max(6.8, right - left, top - bottom);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(orientation, false, matrix);
    gl.uniform3f(frame, (left + right) / 2, (top + bottom) / 2, scale);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
  };
}

function interact(draw) {
  const home = [.17, -.16];
  let [pitch, yaw] = home;
  let vx = 0, vy = 0, animation = 0, pointer;
  function paint() {
    draw(rotation(pitch, yaw, .39));
    canvas.dispatchEvent(new CustomEvent('turn', { detail: yaw }));
  }
  function stop() {
    cancelAnimationFrame(animation);
    vx = vy = 0;
  }
  function coast() {
    if (Math.abs(vx) + Math.abs(vy) < .001) return;
    yaw += vx *= .89;
    pitch += vy *= .89;
    paint();
    animation = requestAnimationFrame(coast);
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    stop();
    pointer = event;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.pointerId !== event.pointerId) return;
    const speed = Math.PI / canvas.clientWidth;
    const dx = (event.clientX - pointer.clientX) * speed;
    const dy = (event.clientY - pointer.clientY) * speed;
    const dt = Math.max(8, event.timeStamp - pointer.timeStamp);
    vx = dx * 16 / dt;
    vy = dy * 16 / dt;
    yaw += dx;
    pitch += dy;
    pointer = event;
    cancelAnimationFrame(animation);
    animation = requestAnimationFrame(paint);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (pointer?.pointerId !== event.pointerId) return;
    if (!reducedMotion.matches && event.timeStamp - pointer.timeStamp < 70) coast();
    pointer = null;
  });
  canvas.addEventListener('keydown', event => {
    switch (event.key) {
      case 'ArrowUp': pitch -= .2; break;
      case 'ArrowDown': pitch += .2; break;
      case 'ArrowLeft': yaw -= .2; break;
      case 'ArrowRight': yaw += .2; break;
      case 'Home': [pitch, yaw] = home; break;
      default: return;
    }
    event.preventDefault();
    stop();
    paint();
  });
  const resize = () => {
    const size = Math.min(1500, Math.round(poster.clientWidth * Math.max(2, devicePixelRatio)));
    canvas.width = canvas.height = size;
    paint();
  };
  new ResizeObserver(resize).observe(poster);
  resize();
  canvas.hidden = caption.hidden = false;
  poster.style.visibility = 'hidden';
}

const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
if (gl) {
  canvas.addEventListener('webglcontextlost', () => {
    canvas.hidden = caption.hidden = true;
    poster.style.visibility = '';
  });
  interact(createRenderer(gl));
}
