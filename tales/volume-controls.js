(() => {
  const kinds = ["music", "effects"];
  const key = kind => "dark-fairy-tale:volume:" + kind;

  function savedVolume(kind) {
    try {
      if (sessionStorage.getItem("dark-fairy-tale:" + kind) === "off") return 0;
      const saved = sessionStorage.getItem(key(kind));
      if (saved === null) return 1;
      const volume = Number(saved);
      return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
    } catch {
      return 1;
    }
  }

  window.bindFairyTaleVolume = (container, update) => {
    const volume = Object.fromEntries(kinds.map(kind => [kind, savedVolume(kind)]));
    const controls = Object.fromEntries(kinds.map(kind => [kind, {
      opener: container.querySelector('[data-volume-opener="' + kind + '"]'),
      panel: container.querySelector('[data-volume-panel="' + kind + '"]'),
      input: container.querySelector('[data-volume="' + kind + '"]'),
    }]));
    let opened = null;

    function show(kind) {
      opened = kind;
      for (const [name, { opener, panel }] of Object.entries(controls)) {
        const visible = name === kind;
        opener.setAttribute("aria-expanded", String(visible));
        panel.inert = !visible;
        panel.toggleAttribute("data-open", visible);
      }
    }

    for (const [kind, { opener, input }] of Object.entries(controls)) {
      opener.addEventListener("click", () => show(opened === kind ? null : kind));
      input.value = String(Math.round(volume[kind] * 100));
      input.style.setProperty("--volume-fill", input.value + "%");
      opener.dataset.enabled = String(volume[kind] > 0);
      input.addEventListener("input", () => {
        volume[kind] = input.valueAsNumber / 100;
        opener.dataset.enabled = String(volume[kind] > 0);
        input.style.setProperty("--volume-fill", input.value + "%");
        try {
          sessionStorage.setItem(key(kind), String(volume[kind]));
          sessionStorage.removeItem("dark-fairy-tale:" + kind);
        } catch {}
        update(volume);
      });
    }
    document.addEventListener("pointerdown", event => {
      if (opened && !container.contains(event.target)) show(null);
    });
    container.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !opened) return;
      event.stopPropagation();
      const { opener } = controls[opened];
      show(null);
      opener.focus();
    });

    update(volume);
  };
})();
