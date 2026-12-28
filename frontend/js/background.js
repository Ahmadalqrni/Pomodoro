// Star background, used on every page.
// The drawing itself is in js/stars/. This file only says what to show.
// See the top of js/stars/engine.js for what each value means.
(() => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // Pages with a panel show a darker object, so the text stays easy to read.
  // timer.js replaces this with its own window.getStarView.
  function getPageView() {
    const shape = getShape();
    const hasPanel = document.querySelector("main.panel") !== null;
    return {
      shape,
      formed: 1,
      key: `${shape}-complete`,
      zoom: hasPanel ? 0.7 : 1,
      dim: hasPanel ? 0.45 : 0.88,
    };
  }

  const getView = () => (window.getStarView ?? getPageView)();

  function startStars() {
    const canvas = document.getElementById("stars");
    const engine = Stardust.createEngine(canvas);
    const draw = (deltaTime) => engine.drawFrame(deltaTime, getView());

    new ResizeObserver(() => {
      engine.resize();
      draw(0);
    }).observe(canvas);

    engine.jumpTo(getView());
    draw(0);

    let lastTime = 0;
    let slowFrames = 0;

    // After many slow frames, draw fewer pixels.
    function checkSpeed(milliseconds) {
      if (milliseconds <= 36) {
        slowFrames = Math.max(0, slowFrames - 1);
        return;
      }
      slowFrames++;
      if (slowFrames > 40) {
        slowFrames = 0;
        engine.lowerQuality();
      }
    }

    function animate(now) {
      const milliseconds = now - lastTime;
      lastTime = now;
      if (!reducedMotion.matches) {
        draw(Math.min(0.05, milliseconds / 1000));
        checkSpeed(milliseconds);
      }
      requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);

    // Less motion: no animation, only a new still image every second.
    setInterval(() => {
      if (!reducedMotion.matches) return;
      engine.jumpTo(getView());
      draw(0);
    }, 1000);
  }

  try {
    startStars();
  } catch (error) {
    // The website still works on a black background.
    console.warn("Stars need WebGL 2:", error.message);
  }
})();
