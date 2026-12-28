/*
 * Star engine: draws the stars on a <canvas> with WebGL 2.
 * Needs shapes.js and shaders.js to be loaded first.
 *
 *   const engine = Stardust.createEngine(canvas);
 *   engine.drawFrame(seconds, view);  // draw the next image
 *   engine.jumpTo(view);              // skip the camera and shape animation
 *   engine.resize();                  // call when the canvas changes size
 *   engine.lowerQuality();            // call when drawing is too slow
 *
 * A "view" says what to show:
 *   shape:  0 planet, 1 nebula, 2 black hole, 3 galaxy
 *   formed: how complete the object is, 0 to 1
 *   key:    any text. When it changes, the stars fly to the new view
 *   zoom:   1 is normal, higher is further away
 *   up:     moves the object up on the screen
 *   dim:    brightness, 1 is normal
 *   still:  true turns off the pointer effects
 *   flash:  true gives a short flash of light
 */
(() => {
  // Size of the star grid (columns, rows). More stars need a faster device.
  const STAR_GRID_SMALL = [192, 144];
  const STAR_GRID_TOUCH = [256, 208];
  const STAR_GRID_DESKTOP = [352, 224];
  const DESKTOP_STAR_COUNT = 352 * 224;

  const FLUID_WIDTH = 160;
  const FLUID_HEIGHT = 90;
  const PRESSURE_STEPS = 8;

  const MORPH_SECONDS = 5.5;
  const CAMERA_DISTANCE = 7;
  const DEFAULT_VIEW_SCALE = 0.305;
  const MIN_PIXEL_RATIO = 0.65;

  // Size of the solid ball in each shape. Only the planet and the black hole have one.
  const SOLID_BALL_RADIUS = [1, 0, 0.75, 0];

  /* ---------- math helpers ---------- */

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // How far to move toward a target this frame. A higher speed arrives sooner.
  const easeAmount = (deltaTime, speed) => 1 - Math.exp(-deltaTime * speed);

  function rotateX(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
      [1, 0, 0],
      [0, c, -s],
      [0, s, c],
    ];
  }

  function rotateZ(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
      [c, -s, 0],
      [s, c, 0],
      [0, 0, 1],
    ];
  }

  function multiply(a, b) {
    return a.map((row) =>
      [0, 1, 2].map(
        (col) => row[0] * b[0][col] + row[1] * b[1][col] + row[2] * b[2][col],
      ),
    );
  }

  // WebGL reads a matrix column by column.
  const toColumns = (m) =>
    [0, 1, 2].flatMap((col) => [m[0][col], m[1][col], m[2][col]]);

  const SHAPE_TILTS = new Float32Array(
    [
      multiply(rotateZ(-0.36), rotateX(0.36)), // planet
      multiply(rotateZ(0.62), rotateX(0.55)), // nebula
      multiply(rotateZ(0.17), rotateX(0.15)), // black hole
      multiply(rotateZ(-0.38), rotateX(0.92)), // galaxy
    ].flatMap(toColumns),
  );

  function createEngine(canvas) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "high-performance",
    });
    const canDrawFloats =
      gl &&
      (gl.getExtension("EXT_color_buffer_float") ||
        gl.getExtension("EXT_color_buffer_half_float"));
    if (!canDrawFloats) throw Error("WebGL 2 is not available");

    const isTouch = matchMedia("(pointer:coarse)").matches;
    const isSmallScreen = Math.min(innerWidth, innerHeight) < 600;

    let starGrid = STAR_GRID_DESKTOP;
    if (isSmallScreen) starGrid = STAR_GRID_SMALL;
    else if (isTouch) starGrid = STAR_GRID_TOUCH;
    const [columns, rows] = starGrid;
    const starCount = columns * rows;

    /* ---------- WebGL helpers ---------- */

    function createProgram({ vertex, fragment }) {
      const program = gl.createProgram();
      const parts = [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ];
      for (const [type, source] of parts) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw Error(gl.getShaderInfoLog(shader));
        }
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error(gl.getProgramInfoLog(program));
      }

      const locations = {};
      return {
        program,
        location: (name) =>
          (locations[name] ??= gl.getUniformLocation(program, name)),
      };
    }

    // Sends numbers to a program: { uTime: 1, uTexel: [x, y] }
    function setUniforms(program, values) {
      for (const [name, value] of Object.entries(values)) {
        const location = program.location(name);
        if (typeof value === "number") gl.uniform1f(location, value);
        else if (value.length === 2) gl.uniform2fv(location, value);
        else if (value.length === 3) gl.uniform3fv(location, value);
        else gl.uniform4fv(location, value);
      }
    }

    // An image we can draw into and read from later.
    function createTarget(width, height, filter = gl.LINEAR) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0,
      );
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture, framebuffer, width, height };
    }

    function deleteTarget(target) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }

    // A program cannot read and write the same image, so we keep two and swap.
    function createTargetPair(width, height, filter) {
      return {
        read: createTarget(width, height, filter),
        write: createTarget(width, height, filter),
        swap() {
          [this.read, this.write] = [this.write, this.read];
        },
      };
    }

    // Star data: one layer for each shape.
    function createStarTexture(data, layerCount) {
      const texture = gl.createTexture();
      const type = gl.TEXTURE_2D_ARRAY;
      gl.bindTexture(type, texture);
      gl.texStorage3D(type, 1, gl.RGBA16F, columns, rows, layerCount);
      gl.texSubImage3D(
        type,
        0,
        0,
        0,
        0,
        columns,
        rows,
        layerCount,
        gl.RGBA,
        gl.FLOAT,
        data,
      );
      gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(type, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return texture;
    }

    // Chooses the program, and where to draw. No target means the screen.
    function useProgram(program, target) {
      const { framebuffer, width, height } = target ?? {
        framebuffer: null,
        width: canvas.width,
        height: canvas.height,
      };
      gl.useProgram(program.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, width, height);
    }

    function bindTexture(program, name, texture, unit, type = gl.TEXTURE_2D) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(type, texture);
      gl.uniform1i(program.location(name), unit);
    }

    const drawFullScreen = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Runs one full screen program: images in, one image out.
    function runPass(program, target, images, uniforms) {
      useProgram(program, target);
      Object.entries(images).forEach(([name, image], unit) =>
        bindTexture(program, name, image.texture, unit),
      );
      setUniforms(program, uniforms);
      drawFullScreen();
    }

    /* ---------- programs, star data and images ---------- */

    const programs = {};
    for (const [name, source] of Object.entries(Stardust.shaders)) {
      programs[name] = createProgram(source);
    }

    gl.bindVertexArray(gl.createVertexArray());

    const stars = Stardust.buildStars(starCount);
    const positionTexture = createStarTexture(
      stars.positions,
      stars.layerCount,
    );
    const colorTexture = createStarTexture(stars.colors, stars.layerCount);

    const velocity = createTargetPair(FLUID_WIDTH, FLUID_HEIGHT);
    const pressure = createTargetPair(FLUID_WIDTH, FLUID_HEIGHT);
    const curl = createTarget(FLUID_WIDTH, FLUID_HEIGHT);
    const divergence = createTarget(FLUID_WIDTH, FLUID_HEIGHT);
    const offsets = createTargetPair(columns, rows, gl.NEAREST);

    // These depend on the canvas size, so resize() makes them.
    let screen = null;

    /* ---------- what is happening now ---------- */

    let pixelRatio = Math.min(devicePixelRatio || 1, isSmallScreen ? 2 : 1.5);
    let aspect = 1;
    let viewScale = DEFAULT_VIEW_SCALE;

    const state = {
      time: 20,
      viewKey: undefined,
      shapeFrom: 0,
      shapeTo: 0,
      formedFrom: 1,
      formedTo: 1,
      morph: 1, // 0 = old shape, 1 = new shape
      exposure: 1,
      dim: 1,
      zoom: 1,
      shift: [0, 0],
      camera: [0, 0.1],
    };

    const pointer = {
      active: false,
      x: 0.5,
      y: 0.5,
      lastX: 0.5,
      lastY: 0.5,
      // From -1 to 1. The camera follows this. Touch does not change it.
      lookX: 0,
      lookY: 0,
    };

    const shootingStar = {
      x: 0,
      y: 0,
      travelled: 0,
      light: 0,
      waitSeconds: 20,
    };

    /* ---------- size and quality ---------- */

    function resize() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.max(2, Math.floor(width * pixelRatio));
      canvas.height = Math.max(2, Math.floor(height * pixelRatio));
      aspect = width / height;
      // On a narrow screen, look wider so the object still fits.
      viewScale = Math.max(
        DEFAULT_VIEW_SCALE,
        2.75 / (CAMERA_DISTANCE * aspect),
      );

      if (screen) Object.values(screen).forEach(deleteTarget);
      const createScreenTarget = (divideBy) =>
        createTarget(
          Math.max(1, Math.floor(canvas.width / divideBy)),
          Math.max(1, Math.floor(canvas.height / divideBy)),
        );
      screen = {
        stars: createScreenTarget(1),
        glow: createScreenTarget(4),
        glowTemp: createScreenTarget(4),
        wideGlow: createScreenTarget(16),
        wideGlowTemp: createScreenTarget(16),
        sky: createScreenTarget(1),
      };

      // The sky does not move, so it is drawn only once for each size.
      const uResolution = [canvas.width, canvas.height];
      runPass(programs.sky, screen.sky, {}, { uResolution });
    }

    function lowerQuality() {
      if (pixelRatio <= MIN_PIXEL_RATIO) return;
      pixelRatio *= 0.8;
      resize();
    }

    /* ---------- movement ---------- */

    function updateView(deltaTime, view) {
      state.time += deltaTime * 0.3;
      state.morph = Math.min(1, state.morph + deltaTime / MORPH_SECONDS);

      if (view.key !== state.viewKey) {
        const isFirstView = state.viewKey === undefined;
        if (!isFirstView) {
          state.shapeFrom = state.shapeTo;
          state.formedFrom = state.formedTo;
          state.morph = 0;
        }
        state.viewKey = view.key;
        if (view.flash) state.exposure = 2.4;
      }
      state.shapeTo = view.shape;
      state.formedTo = view.formed;

      state.exposure += (1 - state.exposure) * easeAmount(deltaTime, 1.6);
      const ease = easeAmount(deltaTime, 1.5);
      state.zoom += ((view.zoom || 1) - state.zoom) * ease;
      state.shift[1] += ((view.up || 0) - state.shift[1]) * ease;
      state.dim += ((view.dim || 1) - state.dim) * ease;

      // The camera leans a little toward the pointer.
      const cameraEase = easeAmount(deltaTime, 1.2);
      const follow = view.still ? 0 : 1;
      const cameraX = pointer.lookX * 0.7 * follow;
      const cameraY = 0.1 + pointer.lookY * 0.45 * follow;
      state.camera[0] += (cameraX - state.camera[0]) * cameraEase;
      state.camera[1] += (cameraY - state.camera[1]) * cameraEase;
    }

    function updateShootingStar(deltaTime) {
      shootingStar.waitSeconds -= deltaTime;
      if (shootingStar.waitSeconds < 0) {
        shootingStar.x = 0.25 + 0.7 * Math.random();
        shootingStar.y = 0.65 + 0.3 * Math.random();
        shootingStar.travelled = 0;
        shootingStar.light = 1;
        shootingStar.waitSeconds = 25 + 30 * Math.random();
      }
      shootingStar.travelled += deltaTime * 0.7;
      shootingStar.light = Math.max(0, shootingStar.light - deltaTime * 0.7);
    }

    // The camera always looks at the center of the object.
    function getCamera() {
      const [x, y] = state.camera;
      const z = CAMERA_DISTANCE * state.zoom;
      const length = Math.hypot(x, y, z);
      const forward = [-x / length, -y / length, -z / length];

      const flatLength = Math.hypot(-forward[2], 0, forward[0]);
      const right = [-forward[2] / flatLength, 0, forward[0] / flatLength];
      const up = [
        right[1] * forward[2] - right[2] * forward[1],
        right[2] * forward[0] - right[0] * forward[2],
        right[0] * forward[1] - right[1] * forward[0],
      ];
      return { position: [x, y, z], forward, right, up };
    }

    // The values that STAR_POSITION in shaders.js needs.
    function setStarUniforms(program) {
      const layers = gl.TEXTURE_2D_ARRAY;
      bindTexture(program, "uPositions", positionTexture, 4, layers);
      bindTexture(program, "uColors", colorTexture, 5, layers);

      const camera = getCamera();
      setUniforms(program, {
        uTime: state.time,
        uFormedFrom: state.formedFrom,
        uFormedTo: state.formedTo,
        uMorph: state.morph,
        uViewScale: viewScale,
        uAspect: aspect,
        uShift: state.shift,
        uCamera: camera.position,
        uForward: camera.forward,
        uRight: camera.right,
        uUp: camera.up,
      });
      gl.uniform1i(program.location("uShapeFrom"), state.shapeFrom);
      gl.uniform1i(program.location("uShapeTo"), state.shapeTo);
      gl.uniformMatrix3fv(program.location("uTilt"), false, SHAPE_TILTS);
    }

    // Moves the fluid that the pointer stirs.
    function updateFluid(deltaTime, view) {
      const uTexel = [1 / FLUID_WIDTH, 1 / FLUID_HEIGHT];
      const uDeltaTime = deltaTime;

      let uPointerSpeed = [0, 0];
      if (pointer.active && !view.still) {
        const seconds = Math.max(deltaTime, 0.001);
        const speed = (distance) => clamp((distance / seconds) * 0.15, -1, 1);
        uPointerSpeed = [
          speed(pointer.x - pointer.lastX),
          speed(pointer.y - pointer.lastY),
        ];
      }

      runPass(
        programs.flow,
        velocity.write,
        { uVelocity: velocity.read },
        {
          uDeltaTime,
          uAspect: aspect,
          uPointerLine: [pointer.lastX, pointer.lastY, pointer.x, pointer.y],
          uPointerSpeed,
        },
      );
      velocity.swap();
      pointer.lastX = pointer.x;
      pointer.lastY = pointer.y;

      runPass(programs.curl, curl, { uVelocity: velocity.read }, { uTexel });
      runPass(
        programs.swirl,
        velocity.write,
        { uVelocity: velocity.read, uCurl: curl },
        { uTexel, uDeltaTime },
      );
      velocity.swap();

      runPass(
        programs.divergence,
        divergence,
        { uVelocity: velocity.read },
        { uTexel },
      );
      for (let i = 0; i < PRESSURE_STEPS; i++) {
        runPass(
          programs.pressure,
          pressure.write,
          { uPressure: pressure.read, uDivergence: divergence },
          { uTexel },
        );
        pressure.swap();
      }
      runPass(
        programs.removePressure,
        velocity.write,
        { uPressure: pressure.read, uVelocity: velocity.read },
        { uTexel },
      );
      velocity.swap();
    }

    // The fluid pushes the stars.
    function pushStars(deltaTime) {
      useProgram(programs.push, offsets.write);
      setStarUniforms(programs.push);
      bindTexture(programs.push, "uOffsets", offsets.read.texture, 0);
      bindTexture(programs.push, "uVelocity", velocity.read.texture, 1);
      setUniforms(programs.push, { uDeltaTime: deltaTime });
      drawFullScreen();
      offsets.swap();
    }

    /* ---------- drawing ---------- */

    function drawStars() {
      useProgram(programs.stars, screen.stars);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // Add the light of stars that overlap.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      setStarUniforms(programs.stars);
      bindTexture(programs.stars, "uOffsets", offsets.read.texture, 0);
      gl.uniform1i(programs.stars.location("uColumns"), columns);
      setUniforms(programs.stars, {
        uPixelScale:
          (canvas.height / 810) *
          (DEFAULT_VIEW_SCALE / viewScale) *
          (isSmallScreen ? 1.8 : 1.4),
        // Fewer stars on small devices, so each one is brighter.
        uBrightness: Math.sqrt(DESKTOP_STAR_COUNT / starCount) * 1.25,
      });
      gl.drawArrays(gl.POINTS, 0, starCount);
      gl.disable(gl.BLEND);
    }

    function shrinkImage(from, to) {
      const uStep = [1 / from.width, 1 / from.height];
      runPass(programs.shrink, to, { uImage: from }, { uStep });
    }

    function blurImage(image, temp) {
      const across = [1 / temp.width, 0];
      const down = [0, 1 / image.height];
      runPass(programs.blur, temp, { uImage: image }, { uStep: across });
      runPass(programs.blur, image, { uImage: temp }, { uStep: down });
    }

    function drawGlow() {
      shrinkImage(screen.stars, screen.glow);
      blurImage(screen.glow, screen.glowTemp);
      shrinkImage(screen.glow, screen.wideGlow);
      blurImage(screen.wideGlow, screen.wideGlowTemp);
      blurImage(screen.wideGlow, screen.wideGlowTemp);
    }

    // The planet and the black hole hide the sky behind them.
    // Returns x, y, radius and strength.
    function getSolidBall() {
      // How much of a shape is on the screen now, 0 to 1.
      const visibleAmount = (shape) => {
        let amount = 0;
        if (shape === state.shapeTo) amount += state.morph * state.formedTo;
        if (shape === state.shapeFrom && state.morph < 1) {
          amount += (1 - state.morph) * state.formedFrom;
        }
        return amount;
      };

      const shape = visibleAmount(0) > visibleAmount(2) ? 0 : 2;
      const radius = SOLID_BALL_RADIUS[shape];
      const distance = CAMERA_DISTANCE * state.zoom;
      const radiusOnScreen =
        radius / (viewScale * Math.sqrt(distance * distance - radius * radius));
      const strength = Math.min(1, visibleAmount(shape)) ** 6;
      return [...state.shift, radiusOnScreen, strength];
    }

    function drawToScreen() {
      const { x, y, travelled, light } = shootingStar;
      runPass(
        programs.compose,
        null,
        {
          uStars: screen.stars,
          uGlow: screen.glow,
          uWideGlow: screen.wideGlow,
          uSky: screen.sky,
        },
        {
          uParallax: [state.camera[0] * 0.006, state.camera[1] * 0.006],
          uResolution: [canvas.width, canvas.height],
          uExposure: 1.25 * state.exposure * state.dim,
          uTime: state.time % 10,
          uShootingStar: [x, y, travelled, light],
          uSolidBall: getSolidBall(),
        },
      );
    }

    // deltaTime is the seconds since the last frame. With 0, nothing moves.
    function drawFrame(deltaTime, view) {
      updateView(deltaTime, view);
      gl.disable(gl.BLEND);
      if (deltaTime > 0) {
        updateFluid(deltaTime, view);
        pushStars(deltaTime);
      }
      drawStars();
      drawGlow();
      updateShootingStar(deltaTime);
      drawToScreen();
    }

    function jumpTo(view) {
      state.morph = 1;
      state.zoom = view.zoom || 1;
      state.dim = view.dim || 1;
      state.shift[1] = view.up || 0;
    }

    /* ---------- pointer ---------- */

    function onPointer(event) {
      const box = canvas.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = 1 - (event.clientY - box.top) / box.height;

      // A new touch must not draw a line from the last one.
      if (!pointer.active || event.type === "pointerdown") {
        pointer.lastX = x;
        pointer.lastY = y;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;

      if (event.pointerType !== "touch") {
        pointer.lookX = x * 2 - 1;
        pointer.lookY = y * 2 - 1;
      }
    }

    addEventListener("pointermove", onPointer);
    addEventListener("pointerdown", onPointer);
    document.addEventListener("pointerleave", () => {
      pointer.active = false;
    });

    resize();
    return { drawFrame, jumpTo, resize, lowerQuality };
  }

  window.Stardust = { ...window.Stardust, createEngine };
})();
