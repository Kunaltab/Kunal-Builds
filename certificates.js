/* Show four certifications by default; allow the full list on demand. */
(() => {
  const section = document.getElementById("certificates");
  if (!section) return;
  section.classList.add("certificates-collapsed");
  let grid;
  function syncCertificates() {
    const nextGrid = section.querySelector(".certificates-grid");
    if (!nextGrid) return;
    nextGrid.querySelectorAll(".certificate-card").forEach(card => card.classList.add("is-revealed"));
    grid = nextGrid;
    grid.id = "certificate-list";
    const count = grid.querySelectorAll(":scope > .certificate-card").length;
    let wrapper = section.querySelector(".certificates-more");
    if (count <= 4) { wrapper?.remove(); return; }
    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = "certificates-more";
      wrapper.dataset.adminUi = "";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "outline-link";
      toggle.setAttribute("aria-controls", grid.id);
      toggle.addEventListener("click", () => {
        const collapsed = section.classList.toggle("certificates-collapsed");
        if (!collapsed) grid.querySelectorAll(".certificate-card").forEach(card => card.classList.add("is-revealed"));
        syncCertificates();
        if (collapsed) toggle.focus({preventScroll: true});
      });
      wrapper.append(toggle);
      grid.after(wrapper);
    }
    const toggle = wrapper.querySelector("button");
    const expanded = !section.classList.contains("certificates-collapsed");
    const label = expanded ? "View Less" : "View More (" + (count - 4) + ")";
    if (toggle.textContent !== label) toggle.textContent = label;
    toggle.setAttribute("aria-expanded", String(expanded));
  }
  syncCertificates();
  new MutationObserver(syncCertificates).observe(section, { childList: true, subtree: true });
})();
