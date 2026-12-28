/*
 * Shaders: the small programs that run on the graphics card (GLSL).
 *
 * Names starting with "u" are uniforms: values sent from engine.js.
 * Each program below has a vertex part (where to draw) and a fragment part
 * (which color). "Full screen" programs draw one image over the whole target.
 */
(() => {
  const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2D;
`;

  /*
   * Shared by "stars" and "push": works out where a star is right now.
   * Shape numbers: 0 planet, 1 nebula, 2 black hole, 3 galaxy, 4 stardust.
   */
  const STAR_POSITION = `
uniform sampler2DArray uPositions, uColors;
uniform float uTime;
uniform int uShapeFrom, uShapeTo;    // while changing from one shape to another
uniform float uFormedFrom, uFormedTo; // 0 = all stardust, 1 = object complete
uniform float uMorph;                // 0 = old shape, 1 = new shape
uniform float uViewScale, uAspect;
uniform vec3 uCamera, uForward, uRight, uUp;
uniform vec2 uShift;                 // moves the object on the screen
uniform mat3 uTilt[4];               // the tilt of each shape

const vec3 LIGHT = vec3(-.7538, .3518, .5553);

// Light on the planet, and the shadows between the planet and its rings.
vec3 shadePlanet(vec3 color, vec3 local, vec3 world) {
  float radius = length(local);
  if (radius < 1.02) {
    vec3 normal = world / radius;
    float daylight = .010 + 1.5 * pow(max(dot(normal, LIGHT), 0.), .9);
    float edge = smoothstep(.0, .2, dot(normal, normalize(uCamera - world)));
    return color * (daylight * edge);
  }
  // Rings: hide the part behind the planet, darken the part in its shadow.
  float behind = dot(world, uForward);
  if (behind > 0.) {
    color *= smoothstep(1.0, 1.03, length(world - uForward * behind));
  }
  float towardLight = dot(world, LIGHT);
  if (towardLight < 0.) {
    color *= mix(.03, 1., smoothstep(.96, 1.04, length(world - LIGHT * towardLight)));
  }
  return color;
}

// Light from the far side bends around the black hole,
// and the side that comes toward us is brighter.
void bendAroundBlackHole(vec3 local, float random, inout vec3 world, inout vec3 color) {
  float behind = dot(world, uForward);
  vec3 onScreen = world - uForward * behind;
  float distance = length(onScreen);
  vec3 direction = onScreen / max(distance, 1e-4);
  vec3 velocity = normalize(uTilt[2] * vec3(local.z, 0., -local.x));
  color *= pow(max(1. - dot(velocity, uForward) * .34, 0.), 3.);

  if (behind > 0.) {
    float bend = sqrt(distance * distance + 2. * behind);
    bool isSecondImage = random < .2;
    float bent = isSecondImage ? (distance - bend) * .5 : (distance + bend) * .5;
    color *= smoothstep(.68, .76, abs(bent)) * (isSecondImage ? .9 : 1.7);
    world = direction * bent + uForward * behind * .3;
  }
}

// Where a star sits in one finished shape.
void placeInShape(int shape, ivec2 star, float random, out vec3 world, out vec3 color, out float size) {
  vec4 position = texelFetch(uPositions, ivec3(star, shape), 0);
  vec4 colorAndSpin = texelFetch(uColors, ivec3(star, shape), 0);
  color = colorAndSpin.rgb;
  size = abs(position.w);

  // A negative size means: always face the camera.
  if (position.w < 0.) {
    world = uRight * position.x + uUp * position.y;
    return;
  }

  float angle = colorAndSpin.a * uTime;
  float c = cos(angle), s = sin(angle);
  vec3 local = vec3(position.x * c + position.z * s, position.y, -position.x * s + position.z * c);
  world = uTilt[shape] * local;

  if (shape == 0) color = shadePlanet(color, local, world);
  if (shape == 2) bendAroundBlackHole(local, random, world, color);
}

// The slow streams of loose stars, before they join an object.
vec3 placeInDust(ivec2 star, float random) {
  vec3 dust = texelFetch(uPositions, ivec3(star, 4), 0).xyz;
  dust += .10 * sin(vec3(.23, .27, .21) * uTime + dust.yzx * 1.6 + random * 2.);
  float swirl = .045 * uTime;
  dust.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * dust.xz;
  dust.yz = mat2(.857, .515, -.515, .857) * dust.yz;
  dust.x *= 1.12;
  return dust;
}

// The final place of a star: its shape, the change between two shapes,
// and how much of the object has formed.
void placeStar(ivec2 star, out vec3 world, out vec3 color, out float size, out float random) {
  random = fract(sin(dot(vec2(star), vec2(12.9898, 78.233))) * 43758.5453);
  float random2 = fract(random * 91.7 + .37);
  placeInShape(uShapeTo, star, random, world, color, size);

  // Change from the old shape. Each star leaves at a slightly different time.
  float morph = 1.;
  if (uMorph < 1.) {
    morph = smoothstep(random2 * .45, random2 * .45 + .55, uMorph);
    if (uShapeFrom != uShapeTo) {
      vec3 oldWorld, oldColor;
      float oldSize;
      placeInShape(uShapeFrom, star, random, oldWorld, oldColor, oldSize);
      vec3 detour = vec3(sin(random * 40.), sin(random2 * 50.), sin(random * 90.));
      world = mix(oldWorld, world, morph) + morph * (1. - morph) * 1.6 * detour;
      color = mix(oldColor, color, morph);
      size = mix(oldSize, size, morph);
    }
  }

  // Stars are sorted from the center outward, so the center forms first.
  ivec2 grid = textureSize(uPositions, 0).xy;
  float arrival = (float(star.y * grid.x + star.x) + random2) / float(grid.x * grid.y) * .84;
  float formed = mix(
    smoothstep(arrival, arrival + .16, uFormedFrom),
    smoothstep(arrival, arrival + .16, uFormedTo),
    morph
  );

  if (formed < 1.) {
    vec3 dust = placeInDust(star, random);
    vec3 detour = vec3(sin(random * 30. + uTime * .3), cos(random2 * 25. + uTime * .2), sin(random * 60.));
    world = mix(dust, world, formed) + formed * (1. - formed) * 1.5 * detour;

    vec3 warmDust = mix(color * 1.1, vec3(1., .66, .40), .25);
    vec3 dustColor = mix(vec3(.16, .30, .80), warmDust, step(.52, random2));
    dustColor *= .26 + 1.1 * pow(random, 6.);
    color = mix(dustColor, color, smoothstep(.55, 1., formed));
    size = mix(.75 + 1.5 * pow(random, 9.), size, formed);
    // Only some of the loose stars are visible.
    color *= mix(step(random2, .16) * 1.5, 1., smoothstep(.1, .7, formed));
  }
}

// From a place in space to a place on the screen (-1 to 1).
vec2 toScreen(vec3 world, out float depth) {
  vec3 fromCamera = world - uCamera;
  depth = dot(fromCamera, uForward);
  vec2 flat2d = vec2(dot(fromCamera, uRight) / uAspect, dot(fromCamera, uUp));
  return flat2d / (uViewScale * max(depth, .05)) + uShift;
}
`;

  /* ---------- the stars ---------- */

  // Draws every star as one point.
  const starsVertex = `${HEADER}${STAR_POSITION}
uniform sampler2D uOffsets;
uniform float uPixelScale, uBrightness;
uniform int uColumns;
out vec3 vColor;
out float vSize;

void main() {
  ivec2 star = ivec2(gl_VertexID % uColumns, gl_VertexID / uColumns);
  vec3 world, color;
  float size, random, depth;
  placeStar(star, world, color, size, random);
  world += texelFetch(uOffsets, star, 0).xyz;
  vec2 screen = toScreen(world, depth);

  float pixels = size * uPixelScale * 7. / max(depth, .5);
  color *= .72 + .28 * sin(uTime * (.6 + 2.4 * random) + random * 80.); // twinkle

  // Very small stars get darker instead of smaller, so they do not flicker.
  if (pixels < 1.4) {
    color *= pixels * pixels / 1.96;
    pixels = 1.4;
  }
  pixels = min(pixels, uPixelScale * 13.);

  vSize = pixels / uPixelScale;
  vColor = color * uBrightness * smoothstep(.8, 2.2, depth);
  gl_PointSize = pixels * (vSize > 3.6 ? 3. : 1.6);
  gl_Position = vec4(screen, 0., depth < .8 ? -2. : 1.);
}`;

  // A soft dot. Big stars also get a cross of light.
  const starsFragment = `${HEADER}
in vec3 vColor;
in float vSize;
out vec4 outColor;

void main() {
  vec2 point = gl_PointCoord * 2. - 1.;
  float radius = length(point);
  if (radius > 1.) discard;

  float light;
  if (vSize > 3.6) {
    float acrossX = exp(-abs(point.x) * 3.5) * exp(-abs(point.y) * 70.);
    float acrossY = exp(-abs(point.y) * 3.5) * exp(-abs(point.x) * 70.);
    light = exp(-radius * radius * 26.)
      + .10 * acrossX * (1. - radius) * 6.
      + .10 * acrossY * (1. - radius) * 6.;
  } else {
    light = exp(-radius * radius * 3.4) * (1. - radius * radius);
  }
  outColor = vec4(vColor * light, 1.);
}`;

  /* ---------- full screen programs ---------- */

  // One big triangle that covers the whole target.
  const fullScreenVertex = `${HEADER}
out vec2 uv;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  uv = corner;
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

  const fullScreen = (code) => ({
    vertex: fullScreenVertex,
    fragment: `${HEADER}
in vec2 uv;
out vec4 outColor;
${code}`,
  });

  // How far the pointer has pushed each star. Stars slowly drift back.
  const push = {
    vertex: fullScreenVertex,
    fragment: `${HEADER}${STAR_POSITION}
uniform sampler2D uOffsets, uVelocity;
uniform float uDeltaTime;
out vec4 outColor;

void main() {
  ivec2 star = ivec2(gl_FragCoord.xy);
  vec3 world, color;
  float size, random, depth;
  placeStar(star, world, color, size, random);

  vec3 offset = texelFetch(uOffsets, star, 0).xyz;
  vec2 screen = toScreen(world + offset, depth) * .5 + .5;
  vec2 velocity = texture(uVelocity, clamp(screen, 0., 1.)).xy;

  vec3 movement = uRight * velocity.x * uAspect
    + uUp * velocity.y
    + uForward * (random - .5) * length(velocity) * .8;
  offset += movement * uViewScale * depth * (.7 + 1.1 * random) * uDeltaTime;
  offset *= exp(-uDeltaTime * (.75 + .7 * random));
  outColor = vec4(clamp(offset, -4., 4.), 1.);
}`,
  };

  /*
   * Fluid simulation: the pointer stirs the stars like water.
   * The steps run in this order: flow, curl, swirl, divergence, pressure,
   * removePressure. uTexel is the size of one pixel.
   */

  // Moves the fluid along, slows it down, and adds the pointer movement.
  const flow = fullScreen(`
uniform sampler2D uVelocity;
uniform float uDeltaTime, uAspect;
uniform vec4 uPointerLine; // from x, from y, to x, to y
uniform vec2 uPointerSpeed;

void main() {
  vec2 source = uv - uDeltaTime * texture(uVelocity, uv).xy;
  vec2 velocity = texture(uVelocity, source).xy * exp(-uDeltaTime * 1.5);

  // Distance from this pixel to the line the pointer just drew.
  vec2 toPixel = (uv - uPointerLine.xy) * vec2(uAspect, 1.);
  vec2 line = (uPointerLine.zw - uPointerLine.xy) * vec2(uAspect, 1.);
  float along = clamp(dot(toPixel, line) / max(dot(line, line), 1e-7), 0., 1.);
  vec2 away = toPixel - line * along;
  velocity += uPointerSpeed * exp(-dot(away, away) / .0050);
  outColor = vec4(clamp(velocity, -4., 4.), 0., 1.);
}`);

  // How much the fluid turns at each point.
  const curl = fullScreen(`
uniform sampler2D uVelocity;
uniform vec2 uTexel;

void main() {
  float left = texture(uVelocity, uv - vec2(uTexel.x, 0.)).y;
  float right = texture(uVelocity, uv + vec2(uTexel.x, 0.)).y;
  float bottom = texture(uVelocity, uv - vec2(0., uTexel.y)).x;
  float top = texture(uVelocity, uv + vec2(0., uTexel.y)).x;
  outColor = vec4(.5 * ((right - left) - (top - bottom)));
}`);

  // Makes small whirls stronger, so they do not fade too soon.
  const swirl = fullScreen(`
uniform sampler2D uVelocity, uCurl;
uniform vec2 uTexel;
uniform float uDeltaTime;

void main() {
  float left = abs(texture(uCurl, uv - vec2(uTexel.x, 0.)).x);
  float right = abs(texture(uCurl, uv + vec2(uTexel.x, 0.)).x);
  float bottom = abs(texture(uCurl, uv - vec2(0., uTexel.y)).x);
  float top = abs(texture(uCurl, uv + vec2(0., uTexel.y)).x);
  float center = texture(uCurl, uv).x;
  vec2 force = vec2(top - bottom, left - right);
  force /= length(force) + 1e-4;
  outColor = vec4(texture(uVelocity, uv).xy + force * center * 7. * uDeltaTime, 0., 1.);
}`);

  // Where the fluid is squeezed together or pulled apart.
  const divergence = fullScreen(`
uniform sampler2D uVelocity;
uniform vec2 uTexel;

void main() {
  float left = texture(uVelocity, uv - vec2(uTexel.x, 0.)).x;
  float right = texture(uVelocity, uv + vec2(uTexel.x, 0.)).x;
  float bottom = texture(uVelocity, uv - vec2(0., uTexel.y)).y;
  float top = texture(uVelocity, uv + vec2(0., uTexel.y)).y;
  outColor = vec4(.5 * (right - left + top - bottom));
}`);

  // The pressure that pushes back. Runs several times to become accurate.
  const pressure = fullScreen(`
uniform sampler2D uPressure, uDivergence;
uniform vec2 uTexel;

void main() {
  float left = texture(uPressure, uv - vec2(uTexel.x, 0.)).x;
  float right = texture(uPressure, uv + vec2(uTexel.x, 0.)).x;
  float bottom = texture(uPressure, uv - vec2(0., uTexel.y)).x;
  float top = texture(uPressure, uv + vec2(0., uTexel.y)).x;
  outColor = vec4((right + left + top + bottom - texture(uDivergence, uv).x) * .25);
}`);

  // Uses the pressure to keep the fluid from piling up.
  const removePressure = fullScreen(`
uniform sampler2D uPressure, uVelocity;
uniform vec2 uTexel;

void main() {
  float left = texture(uPressure, uv - vec2(uTexel.x, 0.)).x;
  float right = texture(uPressure, uv + vec2(uTexel.x, 0.)).x;
  float bottom = texture(uPressure, uv - vec2(0., uTexel.y)).x;
  float top = texture(uPressure, uv + vec2(0., uTexel.y)).x;
  vec2 velocity = texture(uVelocity, uv).xy - .5 * vec2(right - left, top - bottom);
  outColor = vec4(velocity, 0., 1.);
}`);

  /* Glow around bright stars: a smaller, blurred copy of the image. */

  const shrink = fullScreen(`
uniform sampler2D uImage;
uniform vec2 uStep;

void main() {
  vec3 sum = texture(uImage, uv + uStep).rgb
    + texture(uImage, uv - uStep).rgb
    + texture(uImage, uv + vec2(uStep.x, -uStep.y)).rgb
    + texture(uImage, uv + vec2(-uStep.x, uStep.y)).rgb;
  outColor = vec4(sum * .25, 1.);
}`);

  // Blurs in one direction (uStep): run it once across and once down.
  const blur = fullScreen(`
uniform sampler2D uImage;
uniform vec2 uStep;

vec3 bothSides(float distance) {
  return texture(uImage, uv + uStep * distance).rgb + texture(uImage, uv - uStep * distance).rgb;
}

void main() {
  vec3 color = texture(uImage, uv).rgb * .1964;
  color += bothSides(1.41) * .2969;
  color += bothSides(3.29) * .0945;
  color += bothSides(5.18) * .0104;
  outColor = vec4(color, 1.);
}`);

  // The still background: faint clouds and far away stars.
  const sky = fullScreen(`
uniform vec2 uResolution;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 cell = floor(p), blend = fract(p);
  blend = blend * blend * (3. - 2. * blend);
  return mix(
    mix(hash(cell), hash(cell + vec2(1, 0)), blend.x),
    mix(hash(cell + vec2(0, 1)), hash(cell + 1.), blend.x),
    blend.y
  );
}

float cloudNoise(vec2 p) {
  float sum = 0., amount = .5;
  for (int i = 0; i < 6; i++) {
    sum += amount * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.;
    amount *= .5;
  }
  return sum;
}

void main() {
  vec2 p = (uv - .5) * vec2(uResolution.x / uResolution.y, 1.);

  // Faint blue and red clouds.
  vec3 color = vec3(0.);
  float blueCloud = cloudNoise(p * 1.9 + 3.);
  float redCloud = cloudNoise(p * 2.6 + blueCloud * 1.5);
  color += vec3(.0035, .007, .018) * pow(smoothstep(.40, .80, blueCloud), 1.6)
    + vec3(.011, .004, .007) * pow(smoothstep(.50, .85, redCloud), 2.);
  color *= .55 + .9 * cloudNoise(p * 7.);

  // Two layers of far stars: a few large ones, then many small ones.
  for (int i = 0; i < 2; i++) {
    float layer = float(i);
    float zoom = mix(9., 30., layer);
    vec2 grid = p * zoom + layer * 17.;
    vec2 cell = floor(grid);
    vec2 place = vec2(hash(cell + 3.1), hash(cell + 7.7));
    float distance = length(fract(grid) - .15 - .7 * place) / zoom * uResolution.y;
    float light = pow(hash(cell + 11.3), mix(30., 24., layer));
    vec3 starColor = mix(vec3(.65, .78, 1.), vec3(1., .82, .62), hash(cell + 5.));
    color += starColor * light * exp(-distance * distance * mix(.7, 1.4, layer)) * mix(.9, .5, layer);
  }
  outColor = vec4(color, 1.);
}`);

  // Puts everything together into the image you see.
  const compose = fullScreen(`
uniform sampler2D uStars, uGlow, uWideGlow, uSky;
uniform vec2 uParallax, uResolution;
uniform float uExposure, uTime;
uniform vec4 uShootingStar; // x, y, distance travelled, brightness
uniform vec4 uSolidBall;    // x, y, radius, strength: hides the sky behind an object

void main() {
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.);

  float fromBall = length((uv * 2. - 1. - uSolidBall.xy) * aspect);
  float hidden = uSolidBall.w * smoothstep(uSolidBall.z, uSolidBall.z * .985, fromBall);
  vec3 color = texture(uSky, (uv - .5) * .96 + .5 + uParallax).rgb * (1. - hidden)
    + texture(uStars, uv).rgb
    + texture(uGlow, uv).rgb * .42
    + texture(uWideGlow, uv).rgb * .30;

  if (uShootingStar.w > 0.) {
    vec2 direction = normalize(vec2(-.86, -.5));
    vec2 fromHead = (uv - uShootingStar.xy) * aspect - direction * uShootingStar.z;
    float along = dot(fromHead, -direction);
    float across = length(fromHead + direction * along);
    color += vec3(.8, .9, 1.) * step(0., along) * exp(-along * 9.) * exp(-across * across * 4e5)
      * uShootingStar.w * 1.6;
  }

  color = 1. - exp(-color * uExposure);                    // keep bright parts from burning out
  color = mix(color, vec3(dot(color, vec3(.33))), .06);    // slightly less color
  color = pow(color, vec3(1. / 2.2));                      // screen brightness (gamma)
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23)) + uTime) * 43758.5) - .5;
  outColor = vec4(color + grain / 255., 1.);               // grain hides color steps
}`);

  const shaders = {
    stars: { vertex: starsVertex, fragment: starsFragment },
    push,
    flow,
    curl,
    swirl,
    divergence,
    pressure,
    removePressure,
    shrink,
    blur,
    sky,
    compose,
  };

  window.Stardust = { ...window.Stardust, shaders };
})();
