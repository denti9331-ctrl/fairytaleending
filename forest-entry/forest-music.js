(() => {
  const forest = document.querySelector("#forest-overture");
  const library = document.querySelector("#library-theme");
  const button = document.querySelector("#forest-music-toggle");
  const controls = document.querySelector("#sound-controls");
  const intro = document.querySelector("#main-intro");
  const navLinks = document.querySelector(".main-navigation__links");
  const frame = document.querySelector("#book-library-frame");
  const pageTurn = document.querySelector("#library-page-turn");

  const archiveTurn = document.querySelector("#archive-card-turn");
  const loader = document.querySelector("#site-intro-loader");
  let active = null;
  let introReady = !loader;
  let pausedByUser = false;
  let effectsEnabled = true;
  let waitingForInteraction = false;

  const bookObserver = new MutationObserver(updateBook);
  let bookBody;
  let bookIndex;
  let hoveredBook;
  let lastHoverSound = -Infinity;

  function observeBooks() {
    bookObserver.disconnect();
    bookBody?.ownerDocument.removeEventListener("fairytale:book-open", playBookOpen);
    bookBody?.removeEventListener("pointerover", hoverFallback);
    bookBody?.removeEventListener("click", startOnInteraction, true);
    bookBody = frame.contentDocument?.body;
    bookIndex = bookBody?.dataset.tale;
    hoveredBook = bookBody?.dataset.hoveredBook;
    if (!bookBody) return;

    bookBody.ownerDocument.addEventListener("fairytale:book-open", playBookOpen);
    bookBody.addEventListener("pointerover", hoverFallback);
    bookBody.addEventListener("click", startOnInteraction, true);
    bookObserver.observe(bookBody, { attributes: true, attributeFilter: ["data-tale", "data-hovered-book"] });
  }

  function playBookOpen() {
    playPageTurn(false, true);
  }

  function playPageTurn(onHover = false, opening = false) {
    if (active !== library || !effectsEnabled ||
        (!opening && (bookBody?.classList.contains("reading") || bookBody?.classList.contains("opening")))) return;
    if (onHover) {
      const now = performance.now();
      if ((!pageTurn.paused && !pageTurn.ended) || now - lastHoverSound < 350) return;
      lastHoverSound = now;
    }

    pageTurn.currentTime = 0;
    pageTurn.play().catch(() => {});
  }

  function hoverFallback(event) {
    if (event.pointerType !== "mouse" || bookBody.dataset.hoveredBook !== undefined) return;
    const slot = event.target.closest(".book-slot");
    if (slot && !slot.contains(event.relatedTarget)) playPageTurn(true);
  }

  function updateBook() {
    const next = bookBody.dataset.tale;
    const nextHover = bookBody.dataset.hoveredBook;
    const changed = bookIndex !== undefined && next !== bookIndex;
    const entered = nextHover !== undefined && nextHover !== "-1" && nextHover !== hoveredBook;
    bookIndex = next;
    hoveredBook = nextHover;

    if (changed) playPageTurn();
    else if (entered) playPageTurn(true);
  }

  document.addEventListener("fairytale:book-open", playBookOpen);
  frame.addEventListener("load", observeBooks);
  observeBooks();

  async function play(track) {
    try {
      await track.play();
    } catch (error) {
      if (track !== active || pausedByUser) return;
      if (error.name === "NotAllowedError") {
        waitingForInteraction = true;
      } else if (error.name !== "AbortError") {
        button.setAttribute("aria-label", "Music unavailable");
        button.disabled = true;
      }
    }
  }

  const loadingVolume = 0.06;
  const forestLevel = { track: forest, gain: 1, target: 1 };
  const libraryLevel = { track: library, gain: 1, target: 1 };
  let musicVolume = 1;
  let enteringLibrary = false;

  function setGain(level, gain) {
    level.gain = gain;
    level.track.volume = musicVolume * gain;
  }

  window.bindFairyTaleVolume(controls, volume => {
    const wasSilent = pausedByUser;
    const hadEffects = effectsEnabled;
    pausedByUser = volume.music === 0;
    effectsEnabled = volume.effects > 0;
    musicVolume = volume.music;
    setGain(forestLevel, forestLevel.gain);
    setGain(libraryLevel, libraryLevel.gain);
    pageTurn.volume = volume.effects;
    archiveTurn.volume = volume.effects;
    if (active && pausedByUser !== wasSilent) {
      waitingForInteraction = false;
      if (pausedByUser) active.pause();
      else play(active);
    }
    if (hadEffects && !effectsEnabled) {
      pageTurn.pause();
      archiveTurn.pause();
    }
  });

  function fadeVolume(level, target, duration) {
    if (level.target === target) return;
    level.target = target;
    cancelAnimationFrame(level.frame);
    const from = level.gain;
    const start = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      setGain(level, from + (target - from) * progress);
      if (progress < 1) level.frame = requestAnimationFrame(step);
    }

    level.frame = requestAnimationFrame(step);
  }

  function updateScene() {
    const loadingBooks = document.body.classList.contains("journey-loading");
    fadeVolume(forestLevel, loadingBooks ? loadingVolume : 1, loadingBooks ? 180 : 420);
    const inLibrary = document.body.classList.contains("library-entered");
    const libraryReady = document.body.classList.contains("main-nav-visible");
    const next = inLibrary ? (libraryReady ? library : null) : (introReady ? forest : null);
    if (next === active) return;

    if (active) {
      active.pause();
      active.currentTime = 0;
    }
    if (active === library) {
      pageTurn.pause();
    }
    active = next;
    waitingForInteraction = false;
    controls.hidden = !active;
    button.disabled = false;
    if (!active) return;

    const container = inLibrary ? navLinks : intro;
    if (controls.parentElement !== container) container.append(controls);
    if (!pausedByUser) play(active);
    if (active === library && enteringLibrary) {
      enteringLibrary = false;
      fadeVolume(libraryLevel, 1, 1250);
    }
  }

  function startOnInteraction(event) {
    if (!event.isTrusted || pausedByUser || controls.contains(event.target)) return;
    if (!introReady && !document.body.classList.contains("library-entered") && forest.paused) {
      play(forest);
      return;
    }
    if (!waitingForInteraction || !active) return;
    waitingForInteraction = false;
    play(active);
  }

  document.addEventListener("click", startOnInteraction, { capture: true });

  document.addEventListener("fairytale:archive-card-turn", () => {
    if (!effectsEnabled) return;
    archiveTurn.currentTime = 0;
    archiveTurn.play().catch(() => {});
  });

  window.addEventListener("fairytale:book-loading", () => {
    enteringLibrary = true;
    setGain(forestLevel, Math.min(forestLevel.gain, .2));
    fadeVolume(forestLevel, loadingVolume, 180);
    cancelAnimationFrame(libraryLevel.frame);
    libraryLevel.target = loadingVolume;
    setGain(libraryLevel, loadingVolume);
  });
  window.addEventListener("fairytale:intro-reveal", () => {
    introReady = true;
    updateScene();
  }, { once: true });
  new MutationObserver(updateScene).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  updateScene();
})();
