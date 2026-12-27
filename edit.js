import { connect, sections } from "./portfolio.js";

const dialog = document.querySelector("#admin-login");
const frame = dialog.querySelector("iframe");
document.addEventListener("click", event => {
  if (!event.target.closest(".site-header .logo")) return;
  event.preventDefault();
  frame.src = "admin.html?popup";
  dialog.showModal();
});
dialog.querySelector("button").onclick = () => dialog.close();
dialog.onclick = event => {
  if (event.target === dialog) dialog.close();
};
dialog.onclose = () => frame.removeAttribute("src");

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
