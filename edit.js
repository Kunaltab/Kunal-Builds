import { connect, sections } from "./portfolio.js";

// Keep the bundled portfolio usable when Firebase is unreachable.
try {
  const regions = sections(document);
  const staged = new Map([...regions].map(([id, node]) => [id, node.cloneNode(true)]));
  await Promise.race([
    connect().then(service => service.load(staged)),
    new Promise((_, reject) => setTimeout(() => reject(Error("Load timeout")), 5000)),
  ]);
  for (const [id, node] of staged) regions.get(id).replaceChildren(...node.childNodes);
} catch (error) {
  console.warn("Showing bundled portfolio.", error);
} finally {
  await Promise.all([import("./script.js"), import("./projects.js"), import("./certificates.js")]);
}

const menuToggle = document.querySelector('.menu-toggle');
const siteNavigation = document.querySelector('#site-navigation');

menuToggle?.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Open menu' : 'Close menu');
  siteNavigation?.classList.toggle('is-open', !isOpen);
});

siteNavigation?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    menuToggle?.setAttribute('aria-expanded', 'false');
    menuToggle?.setAttribute('aria-label', 'Open menu');
    siteNavigation.classList.remove('is-open');
  });
});
