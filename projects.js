/* Project viewer: smooth, overlapping, compositor-friendly slides. */
(() => {
  const section = document.getElementById("work");
  if (!section) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hoverDevice = window.matchMedia("(hover: hover) and (pointer: fine)");
  const HOLD_MS = 4000;
  const SLIDE_MS = 650;
  let editing = false;
  let active = 0;
  let list, controls, previous, next, observer;
  let cards = [];
  let onscreen = false;
  let hover = false;
  let focused = false;
  let holdTimer, finishTimer;
  let moving = false;
  let departing = -1;
  let direction = 1;

  const enabled = () => !editing && !reduced.matches && cards.length > 1;
  const canAuto = () => enabled() && onscreen && !hover && !focused && !document.hidden;
  function clearHold() {
    clearTimeout(holdTimer);
    holdTimer = undefined;
  }
  function schedule() {
    clearHold();
    if (canAuto() && !moving) holdTimer = setTimeout(() => go(1), HOLD_MS);
  }
  function render() {
    if (!list) return;
    const carousel = enabled();
    section.classList.toggle("project-carousel", carousel);
    section.classList.toggle("project-carousel-moving", carousel && moving);
    section.classList.toggle("project-carousel-backward", direction < 0);
    section.classList.toggle("project-carousel-away", !onscreen || document.hidden);
    cards.forEach((card, i) => {
      const current = carousel && i === active;
      const leaving = carousel && moving && i === departing;
      card.classList.toggle("is-current-project", current);
      card.classList.toggle("is-entering-project", current && moving);
      card.classList.toggle("is-leaving-project", leaving);
      card.classList.add("is-revealed");
      // Hidden slides must not capture keyboard focus or clicks.
      if (carousel && !current) {
        card.inert = true;
        card.setAttribute("aria-hidden", "true");
      } else {
        card.inert = false;
        card.removeAttribute("aria-hidden");
      }
    });
    if (controls) {
      controls.hidden = editing || cards.length < 2;
      previous.hidden = next.hidden = !carousel;
    }
  }
  function finish() {
    clearTimeout(finishTimer);
    finishTimer = undefined;
    moving = false;
    departing = -1;
    render();
    schedule();
  }
  function go(step) {
    if (!enabled() || moving) return;
    clearHold();
    direction = step < 0 ? -1 : 1;
    departing = active;
    active = (active + direction + cards.length) % cards.length;
    moving = true;
    render();
    // animationend normally finishes the move; a timeout covers hidden tabs
    // or an interrupted animation without letting autoplay get stuck.
    finishTimer = setTimeout(finish, SLIDE_MS + 100);
  }
  function createButton(label, className, ariaLabel, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
    button.addEventListener("click", handler);
    return button;
  }
  function mountControls() {
    controls = document.createElement("div");
    controls.className = "project-view-controls";
    controls.dataset.adminUi = "";
    previous = createButton("←", "project-nav", "Previous project", () => go(-1));
    next = createButton("→", "project-nav", "Next project", () => go(1));
    const all = document.createElement("a");
    all.className = "outline-link";
    all.textContent = "All Projects";
    all.href = "https://github.com/Kunaltab?tab=repositories";
    all.target = "_blank";
    all.rel = "noopener noreferrer";
    all.style.margin = "0";
    controls.append(previous, next, all);
    list.before(controls);
  }
  function resetMotion() {
    clearHold();
    clearTimeout(finishTimer);
    moving = false;
    departing = -1;
  }
  function sync() {
    const currentList = section.querySelector(".work-list");
    if (!currentList) return;
    const currentCards = [...currentList.querySelectorAll(":scope > .work-item")];
    if (list !== currentList) {
      resetMotion();
      if (controls?.isConnected) controls.remove();
      observer?.disconnect();
      list = currentList;
      list.id = "project-list";
      cards = currentCards;
      active = 0;
      onscreen = !("IntersectionObserver" in window);
      hover = hoverDevice.matches && list.matches(":hover");
      focused = list.contains(document.activeElement);
      mountControls();
      list.addEventListener("pointerenter", event => {
        if (!hoverDevice.matches || event.pointerType === "touch") return;
        hover = true;
        schedule();
      });
      list.addEventListener("pointerleave", () => {
        hover = false;
        schedule();
      });
      list.addEventListener("focusin", () => { focused = true; schedule(); });
      list.addEventListener("focusout", () => {
        queueMicrotask(() => {
          focused = list.contains(document.activeElement);
          schedule();
        });
      });
      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver(entries => {
          for (const entry of entries) {
            if (entry.target !== list) continue;
            onscreen = entry.isIntersecting;
            section.classList.toggle("project-carousel-away", !onscreen || document.hidden);
            schedule();
          }
        }, { threshold: 0.03 });
        observer.observe(list);
      }
      render();
      schedule();
    } else if (currentCards.length !== cards.length || currentCards.some((card, i) => card !== cards[i])) {
      resetMotion();
      cards = currentCards;
      active = Math.min(active, Math.max(0, cards.length - 1));
      render();
      schedule();
    }
  }
  section.addEventListener("animationend", event => {
    if (moving && event.target === cards[active] && /^project-slide-in-/.test(event.animationName)) finish();
  });
  document.addEventListener("visibilitychange", () => {
    section.classList.toggle("project-carousel-away", !onscreen || document.hidden);
    if (document.hidden && moving) finish();
    else schedule();
  });
  document.addEventListener("portfolio:edit-start", () => {
    editing = true;
    resetMotion();
    render();
  });
  reduced.addEventListener?.("change", () => {
    resetMotion();
    render();
    schedule();
  });
  sync();
  new MutationObserver(sync).observe(section, { childList: true, subtree: true });
})();
