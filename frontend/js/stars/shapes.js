/*
 * Star shapes: decides where every star sits, and its color, in each object.
 *
 * buildStars(count) returns two lists for the GPU, 4 numbers per star:
 *   positions: x, y, z, size
 *   colors:    red, green, blue, spin speed
 *
 * Both lists hold 5 layers one after another: planet, nebula, black hole,
 * galaxy, and the loose stardust that is shown before an object is formed.
 *
 * The random numbers are seeded, so the shapes are the same on every visit.
 * Changing the ORDER of the random calls changes how the shapes look.
 */
(() => {
  const PLANET = 0;
  const NEBULA = 1;
  const BLACK_HOLE = 2;
  const GALAXY = 3;
  const DUST = 4;

  const OBJECT_COUNT = 4;
  const LAYER_COUNT = 5;
  const TWO_PI = 6.28318;

  /* ---------- random numbers ---------- */

  const START_SEED = 20261;
  let seed = START_SEED;

  // Random number from 0 to 1, always in the same sequence.
  function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  // Random number around 0: small values are common, large ones are rare.
  function randomSpread() {
    return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(TWO_PI * random());
  }

  // Random point on a ball with radius 1.
  function randomDirection() {
    const y = 2 * random() - 1;
    const angle = TWO_PI * random();
    const radius = Math.sqrt(1 - y * y);
    return [radius * Math.cos(angle), y, radius * Math.sin(angle)];
  }

  // Most stars are small, and about 1 in 80 is much bigger.
  function randomSize() {
    const size = 0.75 + 0.8 * random() ** 3;
    return size + (random() < 0.012 ? 1.6 + 2.2 * random() : 0);
  }

  /* ---------- math helpers ---------- */

  const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
  const smooth = (value) => value * value * (3 - 2 * value);
  const scale = (vector, amount) => vector.map((value) => value * amount);

  // Blend two colors: amount 0 gives the first, 1 gives the second.
  const mix = (from, to, amount) =>
    from.map((value, i) => value + (to[i] - value) * amount);

  // The same x, y, z always give the same "random" number.
  function hash(x, y, z) {
    const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return value - Math.floor(value);
  }

  // Smooth noise: blends the hash of the 8 corners around a point.
  function noise(x, y, z) {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const cellZ = Math.floor(z);
    const blendX = smooth(x - cellX);
    const blendY = smooth(y - cellY);
    const blendZ = smooth(z - cellZ);

    let total = 0;
    for (let corner = 0; corner < 8; corner++) {
      const right = corner & 1;
      const top = (corner >> 1) & 1;
      const back = corner >> 2;
      total +=
        (right ? blendX : 1 - blendX) *
        (top ? blendY : 1 - blendY) *
        (back ? blendZ : 1 - blendZ) *
        hash(cellX + right, cellY + top, cellZ + back);
    }
    return total;
  }

  // Four layers of noise, from large to fine, for a cloudy look.
  function cloudNoise(x, y, z) {
    return (
      0.53 * noise(x, y, z) +
      0.27 * noise(x * 2.1 + 5, y * 2.1, z * 2.1) +
      0.13 * noise(x * 4.3, y * 4.3 + 9, z * 4.3) +
      0.07 * noise(x * 8.7, y * 8.7, z * 8.7 + 3)
    );
  }

  /* ---------- planet with rings ---------- */

  // How many stars a ring has at this distance. Low values make the dark gaps.
  function ringDensity(radius) {
    let density = 0;
    if (radius < 1.27) density = 0;
    else if (radius < 1.5) density = 0.22 + (0.3 * (radius - 1.27)) / 0.23;
    else if (radius < 1.975) density = 1;
    else if (radius < 2.06) density = 0.03;
    else if (radius < 2.285) density = 0.72;
    else if (radius < 2.303) density = 0.05;
    else if (radius < 2.38) density = 0.62;
    else if (radius < 2.455) density = 0;
    else if (radius < 2.47) density = 0.5;
    return density * (0.45 + 0.55 * noise(radius * 55, 3, 1));
  }

  function planetSurfaceStar() {
    const direction = randomDirection();
    const [x, y, z] = direction;

    // Colored bands that follow the height, bent a little by noise.
    const clouds = cloudNoise(x * 2.2, y * 5, z * 2.2);
    const height = y + (clouds - 0.5) * 0.16;
    const band = clamp01(
      0.5 + 0.9 * Math.sin(height * 15 + 2 * Math.sin(height * 6)),
    );
    const fineBand = 0.5 + 0.5 * Math.sin(height * 37 + clouds * 5);
    let color = mix([0.8, 0.4, 0.17], [1, 0.82, 0.52], band);
    color = mix(color, [1, 0.93, 0.78], fineBand * 0.4);

    // The red storm spot.
    const stormDistance = Math.hypot(
      (Math.atan2(z, x) - 1.1) * 0.55,
      (y + 0.36) * 1.9,
    );
    if (stormDistance < 0.2) {
      color = mix([0.8, 0.22, 0.09], color, clamp01(stormDistance / 0.2) ** 3);
    }

    return {
      position: scale(direction, 1 + randomSpread() * 0.003),
      size: 0.95 + 0.45 * random(),
      color,
      spin: 0.1,
      brightness: 1.35,
    };
  }

  function planetRingStar() {
    let radius;
    do radius = 1.27 + 1.21 * random();
    while (random() > ringDensity(radius));

    const angle = TWO_PI * random();
    const tint = noise(radius * 22, 7, 2);
    return {
      position: [
        radius * Math.cos(angle),
        randomSpread() * 0.004,
        radius * Math.sin(angle),
      ],
      size: randomSize() * 0.92,
      color: mix(
        [0.98, 0.8, 0.58],
        [0.72, 0.76, 0.86],
        clamp01((radius - 1.4) * 0.8 + tint * 0.3 - 0.1),
      ),
      spin: 0.2 * (1.3 / radius) ** 1.5,
      brightness: 0.85,
    };
  }

  const planetStar = (part) =>
    part < 0.56 ? planetSurfaceStar() : planetRingStar();

  /* ---------- nebula ---------- */

  // Two large gas clouds above and below the middle.
  function nebulaCloudStar() {
    let direction;
    let filament;
    do {
      direction = randomDirection();
      const [x, y, z] = direction;
      const clouds = cloudNoise(x * 3.1 + 3, y * 3.1, z * 3.1);
      filament = 1 - Math.abs(2 * clouds - 1) * 2.1;
    } while (random() > 0.05 + clamp01(filament) ** 5);

    const [x, y, z] = direction;
    const height = Math.abs(y) ** 1.25;
    const unevenness = cloudNoise(x * 2, y * 2 + 8, z * 2) - 0.5;
    const radius =
      (0.5 + 1.62 * height) * (1 + 0.16 * unevenness) + randomSpread() * 0.018;
    const outerColor = mix(
      [0.08, 0.72, 0.66],
      [0.35, 0.42, 1],
      clamp01(height * 1.5 - 0.75),
    );
    return {
      position: scale(direction, radius),
      size: randomSize(),
      color: mix([1, 0.24, 0.16], outerColor, clamp01(height * 2.6)),
      spin: 0.045,
      brightness: 0.95,
    };
  }

  // The blue-green bubble around the middle.
  function nebulaBubbleStar() {
    const [x, y, z] = randomDirection();
    const radius =
      1 + randomSpread() * 0.03 + 0.1 * (cloudNoise(x * 4, y * 4, z * 4) - 0.5);
    return {
      position: [x * 0.52 * radius, y * 0.74 * radius, z * 0.52 * radius],
      size: randomSize(),
      color: mix([0.18, 0.8, 0.92], [0.55, 1, 0.86], random()),
      spin: 0.06,
      brightness: 0.6,
    };
  }

  // 300 small knots of gas, each with a tail pointing outward.
  function nebulaKnotStar() {
    const knot = Math.floor(random() * 300);
    const knotValue = (n) => hash(knot, n, 5);

    const y = 2 * knotValue(1) - 1;
    const angle = TWO_PI * knotValue(2);
    const flatRadius = Math.sqrt(1 - y * y);
    const tail = random() ** 2.2;
    const radius = 1.05 + 0.95 * knotValue(3) + tail * 0.55;
    const width = 0.012 + 0.03 * tail;
    return {
      position: [
        flatRadius * Math.cos(angle) * radius + randomSpread() * width,
        y * radius + randomSpread() * width,
        flatRadius * Math.sin(angle) * radius + randomSpread() * width,
      ],
      size: randomSize() * 0.9,
      color: mix([1, 0.36, 0.26], [0.95, 0.6, 0.34], knotValue(4)),
      spin: 0.045,
      brightness: 0.85 * (1 - tail * 0.75),
    };
  }

  // The orange belt around the middle.
  function nebulaBeltStar() {
    const angle = TWO_PI * random();
    const radius = 0.66 + randomSpread() * 0.05 + 0.05 * Math.sin(angle * 9);
    return {
      position: [
        radius * Math.cos(angle),
        randomSpread() * 0.045,
        radius * Math.sin(angle),
      ],
      size: randomSize(),
      color: mix([1, 0.3, 0.14], [1, 0.62, 0.3], random()),
      spin: 0.12,
      brightness: 0.9,
    };
  }

  const nebulaCoreStar = () => ({
    position: [
      randomSpread() * 0.03,
      randomSpread() * 0.03,
      randomSpread() * 0.03,
    ],
    size: 1.5,
    color: [0.75, 0.88, 1],
    spin: 0,
    brightness: 0.9,
  });

  function nebulaStar(part) {
    if (part < 0.44) return nebulaCloudStar();
    if (part < 0.66) return nebulaBubbleStar();
    if (part < 0.88) return nebulaKnotStar();
    if (part < 0.975) return nebulaBeltStar();
    return nebulaCoreStar();
  }

  /* ---------- black hole ---------- */

  // The glowing disk: nearly white near the hole, dark red at the edge.
  function blackHoleDiskStar() {
    const radius = 1.06 + 2.05 * random() ** 1.45;
    const angle = TWO_PI * random();
    const edge = clamp01((radius - 1.06) / 1.9);
    const orange = [1, 0.55, 0.2];
    return {
      position: [
        radius * Math.cos(angle),
        randomSpread() * 0.01 * radius * radius,
        radius * Math.sin(angle),
      ],
      size: randomSize(),
      color:
        edge < 0.35
          ? mix([1, 0.86, 0.66], orange, edge / 0.35)
          : mix(orange, [0.62, 0.13, 0.04], (edge - 0.35) / 0.65),
      spin: 0.95 * radius ** -1.5,
      brightness:
        (0.35 + 0.85 * noise(radius * 34, 4, 9)) * (1.15 - 0.75 * edge),
    };
  }

  // The thin ring of light around the hole.
  // Its size is negative: the shader reads that as "always face the camera".
  function blackHoleLightRingStar() {
    const angle = TWO_PI * random();
    const radius = 0.745 + Math.abs(randomSpread()) * 0.01;
    const isBottom = Math.sin(angle) < -0.12;
    return {
      position: [radius * Math.cos(angle), radius * Math.sin(angle), 0],
      size: -1.05,
      color: [1, 0.8, 0.56],
      spin: 0,
      brightness: 0.55 * (1 - 0.55 * Math.cos(angle)) * (isBottom ? 0.22 : 1),
    };
  }

  function blackHoleOuterStar() {
    const radius = 2.4 + 1.5 * random();
    const angle = TWO_PI * random();
    return {
      position: [
        radius * Math.cos(angle),
        randomSpread() * 0.09,
        radius * Math.sin(angle),
      ],
      size: randomSize() * 0.9,
      color: [0.7, 0.24, 0.12],
      spin: 0.95 * radius ** -1.5,
      brightness: 0.7,
    };
  }

  function blackHoleStar(part) {
    if (part < 0.9) return blackHoleDiskStar();
    if (part < 0.955) return blackHoleLightRingStar();
    return blackHoleOuterStar();
  }

  /* ---------- galaxy ---------- */

  function galaxyCoreStar() {
    const [x, y, z] = randomDirection();
    const radius = Math.abs(randomSpread()) * 0.27 + 0.01;
    return {
      position: [x * radius * 1.15, y * radius * 0.62, z * radius * 1.15],
      size: randomSize() * 0.95,
      color: mix([1, 0.86, 0.62], [1, 0.62, 0.32], clamp01(radius * 1.6)),
      spin: -0.055,
      brightness: 0.4,
    };
  }

  // Two main spiral arms, two weaker ones, and 90 bright clusters on them.
  function galaxyArmStar() {
    let distance;
    do distance = 0.26 - Math.log(1 - random() * 0.97) * 0.76;
    while (distance > 2.45);

    const isMainArm = random() < 0.7;
    const armSide = random() < 0.5 ? 0 : Math.PI;
    const inCluster = random() < 0.12;
    const cluster = Math.floor(random() * 90);

    const armRadius = inCluster ? 0.6 + 1.6 * hash(cluster, 1, 1) : distance;
    const armWidth = inCluster
      ? 0.03
      : (0.17 + 0.16 * random()) / armRadius ** 0.3;
    const angle =
      armSide +
      (isMainArm ? 0 : 1.45) +
      Math.log(armRadius / 0.26) * 2.75 +
      (inCluster ? (hash(cluster, 2, 2) - 0.5) * 0.3 : 0) +
      randomSpread() * armWidth * (isMainArm ? 1 : 1.5);
    const radius = armRadius + randomSpread() * (inCluster ? 0.03 : 0.05);

    const pickColor = () => {
      if (inCluster) {
        const isPink = hash(cluster, 3, 3) < 0.55;
        return isPink ? [1, 0.26, 0.46] : [0.45, 0.68, 1];
      }
      return mix(
        [0.98, 0.86, 0.76],
        [0.48, 0.68, 1],
        clamp01(armRadius * 0.9 - 0.25 + random() * 0.3),
      );
    };

    return {
      position: [
        radius * Math.cos(angle),
        randomSpread() * 0.028,
        radius * Math.sin(angle),
      ],
      size: randomSize() * (inCluster ? 1.15 : 1),
      color: pickColor(),
      spin: -0.055,
      brightness: (isMainArm ? 0.8 : 0.5) * (inCluster ? 1.35 : 1),
    };
  }

  function galaxyDiskStar() {
    let radius;
    do radius = -Math.log(1 - random() * 0.98) * 0.85;
    while (radius > 2.6);

    const angle = TWO_PI * random();
    return {
      position: [
        radius * Math.cos(angle),
        randomSpread() * 0.06,
        radius * Math.sin(angle),
      ],
      size: randomSize() * 0.85,
      color: [0.86, 0.68, 0.58],
      spin: -0.055,
      brightness: 0.42,
    };
  }

  function galaxyHaloStar() {
    const [x, y, z] = randomDirection();
    const radius = 0.5 + 2.6 * random();
    return {
      position: [x * radius, y * radius * 0.7, z * radius],
      size: randomSize(),
      color: [0.7, 0.78, 1],
      spin: -0.02,
      brightness: 0.35,
    };
  }

  function galaxyStar(part) {
    if (part < 0.21) return galaxyCoreStar();
    if (part < 0.8) return galaxyArmStar();
    if (part < 0.94) return galaxyDiskStar();
    return galaxyHaloStar();
  }

  /* ---------- loose stardust ---------- */

  // Streams across the whole screen. Only the position is used:
  // the shader picks the color and size.
  function dustPosition() {
    let x, y, z, density;
    do {
      const radius = 0.05 + 3.7 * random() ** 1.25;
      const angle = TWO_PI * random();
      x = radius * Math.cos(angle);
      z = radius * Math.sin(angle);
      y = randomSpread() * (0.1 + 0.13 * radius);

      const swirl = angle + Math.log(radius + 0.25) * 2.1;
      const swirlX = radius * Math.cos(swirl);
      const swirlZ = radius * Math.sin(swirl);
      const clouds = cloudNoise(swirlX * 1.5 + 9, y * 0.9, swirlZ * 1.5);
      density = clamp01((clouds - 0.4) * 4.2);
    } while (random() > 0.03 + density * density);
    return [x, y, z];
  }

  /* ---------- put it all together ---------- */

  // Orders the stars of each object from its center outward,
  // so they arrive in that order during a focus session.
  function sortFromCenter(positions, colors, count) {
    const BUCKETS = 1024;
    const sortedPositions = new Float32Array(count * 4);
    const sortedColors = new Float32Array(count * 4);
    const bucketOf = new Uint16Array(count);

    for (let layer = 0; layer < OBJECT_COUNT; layer++) {
      const layerStart = layer * count * 4;
      const nextSlot = new Uint32Array(BUCKETS + 1);

      // Put each star in a bucket by its distance, and count the buckets.
      for (let i = 0; i < count; i++) {
        const at = layerStart + i * 4;
        const distance = Math.hypot(
          positions[at],
          positions[at + 1],
          positions[at + 2],
        );
        const bucket = (((distance + 0.35 * random()) / 4) * BUCKETS) | 0;
        bucketOf[i] = Math.min(BUCKETS - 1, bucket);
        nextSlot[bucketOf[i] + 1]++;
      }

      // Turn the counts into the first free slot of each bucket.
      for (let k = 0; k < BUCKETS; k++) nextSlot[k + 1] += nextSlot[k];

      for (let i = 0; i < count; i++) {
        const from = layerStart + i * 4;
        const to = nextSlot[bucketOf[i]]++ * 4;
        for (let k = 0; k < 4; k++) {
          sortedPositions[to + k] = positions[from + k];
          sortedColors[to + k] = colors[from + k];
        }
      }

      positions.set(sortedPositions, layerStart);
      colors.set(sortedColors, layerStart);
    }
  }

  function buildStars(count) {
    seed = START_SEED;
    const positions = new Float32Array(count * 4 * LAYER_COUNT);
    const colors = new Float32Array(count * 4 * LAYER_COUNT);

    const addStar = (layer, i, star) => {
      const at = (layer * count + i) * 4;
      // The power makes the colors deeper before the glow is added.
      const glow = (channel) => channel ** 1.9 * star.brightness;
      positions.set([...star.position, star.size], at);
      colors.set([...star.color.map(glow), star.spin], at);
    };

    for (let i = 0; i < count; i++) {
      // Spreads the stars evenly over the parts of an object (0 to 1).
      const part = (i * 0.61803399) % 1;
      addStar(PLANET, i, planetStar(part));
      addStar(NEBULA, i, nebulaStar(part));
      addStar(BLACK_HOLE, i, blackHoleStar(part));
      addStar(GALAXY, i, galaxyStar(part));
      positions.set([...dustPosition(), 0], (DUST * count + i) * 4);
    }

    sortFromCenter(positions, colors, count);
    return { positions, colors, layerCount: LAYER_COUNT };
  }

  window.Stardust = { ...window.Stardust, buildStars };
})();
