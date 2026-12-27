/* Project viewer: CSS controls the enter/hold/exit animation. */
(() => {
  const section = document.getElementById("work");
  if (!section) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let allMode = reduced.matches;
  let paused = false;
  let editing = false;
  let staticFrame = false;
  let active = 0;
  let list;
  let cards = [];
  let controls;
  let previous, next, pause, all;
  let observer;
  const createButton = (label, className, ariaLabel, handler) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
    button.addEventListener("click", handler);
    return button;
  };
  function render() {
    if (!list) return;
    const carousel = !allMode && cards.length > 1 && !editing;
    section.classList.toggle("project-carousel", carousel);
    section.classList.toggle("project-carousel-paused", paused);
    section.classList.toggle("project-carousel-static", staticFrame || reduced.matches);
    for (let i = 0; i < cards.length; i++) {
      cards[i].classList.toggle("is-current-project", carousel && i === active);
      cards[i].classList.add("is-revealed");
    }
    if (!controls) return;
    controls.hidden = editing || cards.length < 2;
    previous.hidden = next.hidden = !carousel;
    pause.hidden = !carousel || reduced.matches;
    pause.textContent = paused ? "Play" : "Pause";
    pause.setAttribute("aria-pressed", String(paused));
    all.textContent = carousel ? "All Projects" : "Slideshow";
    all.setAttribute("aria-expanded", String(!carousel));
  }
  function go(direction, manual = false) {
    if (allMode || editing || cards.length < 2) return;
    staticFrame = manual && (paused || reduced.matches);
    active = (active + direction + cards.length) % cards.length;
    render();
  }
  function setAllMode(value) {
    allMode = value;
    staticFrame = false;
    paused = false;
    render();
  }
  function mountControls() {
    controls = document.createElement("div");
    controls.className = "project-view-controls";
    controls.dataset.adminUi = "";
    previous = createButton("←", "project-nav", "Previous project", () => go(-1, true));
    next = createButton("→", "project-nav", "Next project", () => go(1, true));
    pause = createButton("Pause", "project-nav", null, () => {
      paused = !paused;
      if (!paused) staticFrame = false;
      render();
    });
    all = createButton("All Projects", "outline-link", null, () => setAllMode(!allMode));
    all.setAttribute("aria-controls", "project-list");
    controls.append(previous, next, pause, all);
    list.before(controls);
  }
  function sync() {
    const currentList = section.querySelector(".work-list");
    if (!currentList) return;
    const currentCards = [...currentList.querySelectorAll(":scope > .work-item")];
    if (list !== currentList) {
      if (controls?.isConnected) controls.remove();
      observer?.disconnect();
      list = currentList;
      list.id = "project-list";
      cards = currentCards;
      active = 0;
      mountControls();
      if ("IntersectionObserver" in window) {
        section.classList.add("project-carousel-away");
        observer = new IntersectionObserver(entries => {
          for (const entry of entries) {
            section.classList.toggle("project-carousel-away", !entry.isIntersecting);
          }
        }, { threshold: 0.03 });
        observer.observe(list);
      }
      render();
    } else if (currentCards.length !== cards.length || currentCards.some((card, index) => card !== cards[index])) {
      cards = currentCards;
      active = Math.min(active, Math.max(0, cards.length - 1));
      render();
    }
  }
  section.addEventListener("animationend", event => {
    if (event.animationName === "project-card-slide" && event.target === cards[active] && !allMode && !editing) go(1);
  });
  document.addEventListener("portfolio:edit-start", () => {
    editing = true;
    setAllMode(true);
  });
  if (reduced.addEventListener) reduced.addEventListener("change", () => {
    if (reduced.matches) setAllMode(true);
    else render();
  });
  sync();
  new MutationObserver(sync).observe(section, { childList: true, subtree: true });
})();
