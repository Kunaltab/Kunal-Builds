import { adminUid, firebaseConfig } from "./firebase-config.js";

const regions = new Map([
  ["header", document.querySelector(".site-header")],
  ...Array.from(document.querySelectorAll("main > section"), section => [
    section.id || section.classList[0], section,
  ]),
  ["footer", document.querySelector(".site-footer")],
].filter(([, element]) => element));

const cards = ".work-item, .certificate-card";
const tags = ".tag-list, .tool-chips";
const photos = "img, .project-preview";
const sdk = "https://www.gstatic.com/firebasejs/13.4.0";
const maxRegionBytes = 900_000;
const jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const dirty = new Set();
let selectedLink;
let editing = false;
let busy = false;

function button(label, action) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  node.addEventListener("click", action);
  return node;
}

function textEditor(text) {
  const span = document.createElement("span");
  span.dataset.adminText = "";
  span.contentEditable = "plaintext-only";
  span.textContent = text;
  span.style.outline = "1px dashed currentColor";
  return span;
}

function safeLink(value) {
  try {
    return ["http:", "https:", "mailto:", "tel:"].includes(
      new URL(value, location.href).protocol,
    );
  } catch {
    return false;
  }
}

function controls(target, buttons) {
  const group = document.createElement("div");
  group.dataset.adminUi = "";
  group.style.cssText = "display:flex;flex-wrap:wrap;gap:.35rem;margin:.35rem 0";
  group.append(...buttons);
  target.append(group);
}

function markDirty(element) {
  for (const [id, region] of regions) {
    if (region.contains(element)) dirty.add(id);
  }
}

function decorate(region) {
  const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.data.trim() && !node.parentElement.closest(
      "[data-admin-ui], [data-admin-text], script, style, svg, canvas, [aria-hidden=true]",
    )) nodes.push(node);
  }
  for (const node of nodes) node.replaceWith(textEditor(node.data));

  for (const card of region.querySelectorAll(cards)) {
    controls(card, [
      button("Copy card", () => {
        const copy = card.cloneNode(true);
        clean(copy);
        copy.removeAttribute("id");
        copy.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
        card.after(copy);
        markDirty(copy);
        decorate(copy);
      }),
      button("Delete card", () => {
        if (!confirm("Delete this card?")) return;
        markDirty(card);
        card.remove();
      }),
    ]);
  }
  for (const list of region.querySelectorAll(tags)) {
    for (const tag of list.children) {
      if (!tag.matches("span")) continue;
      const remove = button("×", () => {
        markDirty(list);
        tag.remove();
      });
      remove.dataset.adminUi = "";
      remove.setAttribute("aria-label", "Remove tag");
      tag.append(remove);
    }
    controls(list, [button("Add tag", () => {
      const label = prompt("Tag text")?.trim();
      if (!label) return;
      const tag = document.createElement("span");
      tag.append(textEditor(label));
      const remove = button("×", () => {
        markDirty(list);
        tag.remove();
      });
      remove.dataset.adminUi = "";
      remove.setAttribute("aria-label", "Remove tag");
      tag.append(remove);
      list.insertBefore(tag, list.lastElementChild);
      markDirty(list);
    })]);
  }
}

function clean(region) {
  region.querySelectorAll("[data-admin-ui]").forEach(node => node.remove());
  region.querySelectorAll("[data-admin-text]").forEach(node => {
    const text = node.textContent.replace(/\u00a0/g, " ");
    const counter = node.parentElement.closest("[data-target], [data-count]");
    if (counter) {
      const attribute = counter.hasAttribute("data-target") ? "data-target" : "data-count";
      if (text.trim() !== counter.textContent.trim() || node.dataset.adminChanged) {
        counter.removeAttribute(attribute);
      }
    }
    node.replaceWith(document.createTextNode(text));
  });
}

async function resizePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let scale = Math.min(1, 1000 / Math.max(image.width, image.height));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.78);
      if (jpeg.test(data) && data.length <= 125_000) return data;
      scale *= 0.75;
    }
    throw new Error("The photo could not be compressed.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function start() {
  const linkedInCertificates = document.querySelector("#certificates .certificates-grid")?.cloneNode(true);
  const githubProjects = document.querySelector("#work .work-list")?.cloneNode(true);
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !adminUid) return;
  const [app, authApi, store, { default: purifier }] = await Promise.all([
    import(`${sdk}/firebase-app.js`),
    import(`${sdk}/firebase-auth.js`),
    import(`${sdk}/firebase-firestore.js`),
    import("https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.es.mjs"),
  ]);
  const firebase = app.initializeApp(firebaseConfig);
  const auth = authApi.getAuth(firebase);
  const db = store.getFirestore(firebase);
  const collection = store.collection(db, "regions");

  function sanitize(html) {
    const fragment = purifier.sanitize(html, {
      RETURN_DOM_FRAGMENT: true,
      FORBID_TAGS: ["style", "form", "iframe", "object", "embed", "input"],
      FORBID_ATTR: ["style", "srcset", "contenteditable"],
    });
    for (const image of fragment.querySelectorAll("img[src]")) {
      const src = image.getAttribute("src");
      if (!(jpeg.test(src) && src.length <= 125_000) && !/^[-\w./]+\.(jpg|jpeg|png|webp|svg)$/i.test(src)) {
        image.removeAttribute("src");
      }
    }
    return fragment;
  }

  let ready = false;
  let loadTimer;
  try {
    const snapshot = await Promise.race([
      store.getDocsFromServer(collection),
      new Promise((_, reject) => {
        loadTimer = setTimeout(() => reject(new Error("Connection timed out")), 4500);
      }),
    ]);
    snapshot.forEach(entry => {
      const region = regions.get(entry.id);
      const { html } = entry.data();
      if (region && typeof html === "string") region.replaceChildren(sanitize(html));
      // Upgrade the original hero metrics without replacing custom admin content.
      if (entry.id === "hero") {
        const strip = region?.querySelector(".metric-strip");
        const labels = [...(strip?.querySelectorAll("dd") || [])].map(node => node.textContent.trim().toLowerCase());
        if (labels.join("|") === "analytics builds|core tools|workflow stages|open for work") {
          const focusAreas = [["Analyze","Discover meaningful insights"],["Visualize","Communicate through data"],["Predict","Build intelligent models"],["Automate","Develop efficient solutions"]];
          strip.replaceChildren(...focusAreas.map(([title, description]) => {
            const cell = document.createElement("div");
            const term = document.createElement("dt");
            const detail = document.createElement("dd");
            term.textContent = title;
            detail.textContent = description;
            cell.append(term, detail);
            return cell;
          }));
          strip.dataset.focusAreas = "true";
          strip.setAttribute("aria-label", "Professional focus areas");
        }
      }
      // Remove only repeated About headings, preserving custom wording.
      if (entry.id === "about") {
        const headings = [...(region?.querySelectorAll("h2[id='about-title']") || [])];
        const first = headings[0];
        for (const duplicate of headings.slice(1)) {
          if (duplicate.textContent.trim() === first.textContent.trim()) duplicate.remove();
          else duplicate.removeAttribute("id");
        }
      }
      // Update the previous toolbox grouping once while retaining other saved skills.
      if (entry.id === "skills") {
        const toolbox = region?.querySelector(".toolbox");
        if (toolbox && !toolbox.dataset.toolboxVersion) {
          const rows = [...toolbox.querySelectorAll(".tool-row")];
          const languages = rows.find(row => /^(Languages|Programming Languages)$/i.test(row.querySelector("h3")?.textContent.trim()));
          const databases = rows.find(row => /^(Databases|Databases & Querying)$/i.test(row.querySelector("h3")?.textContent.trim()));
          function addSkill(row, name, icon) {
            const chips = row?.querySelector(".tool-chips");
            if (!chips || [...chips.children].some(chip => chip.textContent.trim() === name)) return;
            const chip = document.createElement("span");
            const glyph = document.createElement("i");
            glyph.className = icon + " colored";
            chip.append(glyph, " " + name);
            chips.append(chip);
          }
          if (languages) {
            languages.querySelector("h3").textContent = "Programming Languages";
            for (const chip of languages.querySelectorAll(".tool-chips > span")) {
              if (["JavaScript", "SQL"].includes(chip.textContent.trim())) chip.remove();
            }
            addSkill(languages, "C++", "devicon-cplusplus-plain");
          }
          if (databases) {
            databases.querySelector("h3").textContent = "Databases & Querying";
            addSkill(databases, "SQL", "devicon-azuresqldatabase-plain");
            addSkill(databases, "MongoDB", "devicon-mongodb-plain");
            addSkill(databases, "Redis", "devicon-redis-plain");
            if (languages) languages.after(databases);
          }
          toolbox.dataset.toolboxVersion = "2026-12-27";
        }
      }
      // Remove MySQL from the toolbox only, preserving project technology tags.
      if (entry.id === "skills") {
        const toolbox = region?.querySelector(".toolbox");
        if (toolbox && (!toolbox.dataset.toolboxVersion || toolbox.dataset.toolboxVersion === "2026-12-27")) {
          const databases = [...toolbox.querySelectorAll(".tool-row")].find(row => /^(Databases|Databases & Querying)$/i.test(row.querySelector("h3")?.textContent.trim()));
          for (const chip of databases?.querySelectorAll(".tool-chips > span") || []) {
            if (chip.textContent.trim() === "MySQL") chip.remove();
          }
          toolbox.dataset.toolboxVersion = "2026-12-27-v2";
        }
      }
      // Add the selected development tools to older saved workflow rows.
      if (entry.id === "skills") {
        const toolbox = region?.querySelector(".toolbox");
        if (toolbox && (!toolbox.dataset.toolboxVersion || ["2026-12-27", "2026-12-27-v2"].includes(toolbox.dataset.toolboxVersion))) {
          const row = [...toolbox.querySelectorAll(".tool-row")].find(row => row.querySelector("h3")?.textContent.trim() === "Workflow");
          const chips = row?.querySelector(".tool-chips");
          if (chips) {
            const existing = name => [...chips.children].find(chip => chip.textContent.trim() === name);
            const create = (name, icon) => {
              const chip = document.createElement("span");
              const glyph = document.createElement("i");
              glyph.className = icon + " colored";
              chip.append(glyph, " " + name);
              return chip;
            };
            if (!existing("Git")) chips.insertBefore(create("Git", "devicon-git-plain"), existing("GitHub") || chips.firstChild);
            const jupyter = existing("Jupyter");
            if (jupyter && !existing("Jupyter Notebook")) jupyter.replaceWith(create("Jupyter Notebook", "devicon-jupyter-plain"));
            else if (!existing("Jupyter Notebook")) chips.append(create("Jupyter Notebook", "devicon-jupyter-plain"));
            if (!existing("VS Code")) {
              const eda = [...chips.children].find(chip => chip.textContent.trim().startsWith("EDA"));
              chips.insertBefore(create("VS Code", "devicon-vscode-plain"), eda || null);
            }
          }
          toolbox.dataset.toolboxVersion = "2026-12-27-v3";
        }
      }
      // Add the frameworks row to the saved toolbox once.
      if (entry.id === "skills") {
        const toolbox = region?.querySelector(".toolbox");
        if (toolbox && toolbox.dataset.toolboxVersion !== "2026-12-27-v4") {
          const rows = [...toolbox.querySelectorAll(".tool-row")];
          if (!rows.some(row => row.querySelector("h3")?.textContent.trim() === "Frameworks & APIs")) {
            const row = document.createElement("div");
            row.className = "tool-row";
            const heading = document.createElement("h3");
            heading.textContent = "Frameworks & APIs";
            const chips = document.createElement("div");
            chips.className = "tool-chips";
            for (const [name, icon] of [["Flask", "devicon-flask-original"], ["FastAPI", "devicon-fastapi-plain"], ["Streamlit", "devicon-streamlit-plain"]]) {
              const chip = document.createElement("span");
              const glyph = document.createElement("i");
              glyph.className = icon + " colored";
              chip.append(glyph, " " + name);
              chips.append(chip);
            }
            row.append(heading, chips);
            const workflow = rows.find(row => row.querySelector("h3")?.textContent.trim() === "Workflow");
            toolbox.insertBefore(row, workflow || null);
          }
          toolbox.dataset.toolboxVersion = "2026-12-27-v4";
        }
      }
      // Upgrade the old project placeholders from the selected public GitHub repositories.
      if (entry.id === "work") {
        const title = region?.querySelector("#work-title");
        if (title?.textContent.trim() === "Four things worth opening") title.textContent = "Projects & Case Studies";
        const subtitle = region?.querySelector(".section-subtitle");
        if (subtitle?.textContent.trim() === "Focused analytics projects with clear questions, measured outputs, and clean presentation.") {
          subtitle.textContent = "Hands-on projects in data analytics, machine learning, computer vision, full-stack development and SQL.";
        }
        const savedList = region?.querySelector(".work-list");
        if (savedList && githubProjects && !savedList.dataset.githubProjects) {
          savedList.replaceWith(githubProjects.cloneNode(true));
        }
        for (const link of region?.querySelectorAll(".work-copy a[href^='https://github.com/']") || []) {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
      }
      // Upgrade the old certificate placeholders once; keep later admin edits.
      if (entry.id === "certificates") {
        const savedGrid = region?.querySelector(".certificates-grid");
        if (savedGrid && linkedInCertificates && !savedGrid.dataset.linkedinCertificates) {
          savedGrid.replaceWith(linkedInCertificates.cloneNode(true));
        }
        for (const credential of region?.querySelectorAll(".cert-link[href^='https://']") || []) {
          credential.setAttribute("target", "_blank");
          credential.setAttribute("rel", "noopener noreferrer");
        }
      }
      // Replace only the original education placeholders in saved page content.
      if (entry.id === "section" || entry.id === "rest-section") {
        const education = region?.querySelector(".rest-grid article:first-child");
        const replacements = [
          [
            "Data analysis and data science learning",
            "Python, SQL, dashboards, and statistics foundations",
            "Master of Computer Applications (MCA)",
            "Lovely Professional University | 2023–2026 | CGPA: 7.89/10"
          ],
          [
            "Portfolio practice",
            "Business datasets, reporting flows, and dashboard design",
            "Bachelor of Computer Applications (BCA)",
            "Lovely Professional University | 2020–2023 | CGPA: 6.89/10"
          ]
        ];
        for (const item of education?.querySelectorAll("li") || []) {
          const title = item.querySelector("strong");
          const detail = item.querySelector("span");
          const replacement = replacements.find(([oldTitle, oldDetail]) =>
            title?.textContent.trim() === oldTitle && detail?.textContent.trim() === oldDetail);
          if (replacement) {
            title.textContent = replacement[2];
            detail.textContent = replacement[3];
          }
        }
      }
      // Migrate the original process placeholders to the user's achievements.
      if (entry.id === "section" || entry.id === "rest-section") {
        const heading = region?.querySelector("#rest-title");
        const panel = region?.querySelector(".rest-grid article:nth-child(2)");
        const panelHeading = panel?.querySelector("h3");
        if (heading?.textContent.trim() === "Education & Process") heading.textContent = "Education & Achievements";
        if (panelHeading?.textContent.trim() === "Process") panelHeading.textContent = "Achievements";
        const replacements = [
          [
            "Ask",
            "Clarify the business question and decision.",
            "University Project Award",
            "Won ₹10,000 for a university-level project at Lovely Professional University."
          ],
          [
            "Prepare",
            "Clean, combine, and validate the data.",
            "Research Publication",
            "Published a research paper on an AI-Enhanced Examination System."
          ],
          [
            "Present",
            "Show the insight in a way people can use.",
            "Problem-Solving",
            "Solved 100+ LeetCode problems, strengthening data structures, algorithms, SQL and analytical thinking."
          ]
        ];
        for (const item of panel?.querySelectorAll("li") || []) {
          const title = item.querySelector("strong");
          const detail = item.querySelector("span");
          const replacement = replacements.find(([oldTitle, oldDetail]) =>
            title?.textContent.trim() === oldTitle && detail?.textContent.trim() === oldDetail);
          if (replacement) {
            title.textContent = replacement[2];
            detail.textContent = replacement[3];
          }
        }
      }
      // Add the LeetCode link to older saved achievement content.
      if (entry.id === "section" || entry.id === "rest-section") {
        const titles = region?.querySelectorAll(".rest-grid article:nth-child(2) li strong") || [];
        for (const title of titles) {
          if (title.textContent.trim() !== "Problem-Solving") continue;
          let link = title.querySelector("a");
          if (!link) {
            link = document.createElement("a");
            link.href = "https://leetcode.com/u/kkunalll/";
            link.textContent = title.textContent;
            title.replaceChildren(link);
          }
          link.classList.add("achievement-link");
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
      }
      // Migrate the old resume placeholder without overwriting a custom resume URL.
      if (entry.id === "header") {
        const resume = region?.querySelector(".resume-link");
        if (resume?.getAttribute("href") === "#contact") resume.setAttribute("href", "Kunal_cv.pdf");
        if (resume?.getAttribute("href") === "Kunal_cv.pdf") {
          resume.setAttribute("target", "_blank");
          resume.setAttribute("rel", "noopener noreferrer");
        }
      }
    });
    ready = true;
  } catch (error) {
    console.warn("Portfolio edits could not load.", error);
  } finally {
    clearTimeout(loadTimer);
  }

  const photoStyle = document.createElement("style");
  photoStyle.textContent = ".project-preview > img { display:block; max-width:100%; height:auto; }";
  document.head.append(photoStyle);

  const footer = regions.get("footer");
  const login = document.createElement("button");
  login.type = "button";
  login.textContent = "Admin login";
  login.setAttribute("aria-haspopup", "dialog");
  login.setAttribute("aria-controls", "admin-login");
  login.style.cssText = "display:block;min-height:40px;margin:.75rem auto 1.5rem;padding:.5rem .9rem;border:2px solid #111;border-radius:999px;background:#ffd83d;color:#111;font-family:inherit;font-size:.8rem;font-weight:800;box-shadow:3px 3px 0 #111";
  footer.after(login);

  const dialog = document.createElement("dialog");
  dialog.id = "admin-login";
  dialog.innerHTML = `
    <form>
      <p><label>Email <input type="email" name="email" autocomplete="username" required></label></p>
      <p><label>Password <input type="password" name="password" autocomplete="current-password" required></label></p>
      <p role="status"></p>
      <button type="submit">Log in</button>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  form.append(button("Cancel", () => dialog.close()));
  login.addEventListener("click", () => dialog.showModal());
  dialog.addEventListener("close", () => {
    form.reset();
    form.querySelector("[role=status]").textContent = "";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      const result = await authApi.signInWithEmailAndPassword(
        auth, form.elements.email.value.trim(), form.elements.password.value,
      );
      if (result.user.uid !== adminUid) {
        await authApi.signOut(auth);
        throw new Error("Wrong account");
      }
      dialog.close();
    } catch {
      form.querySelector("[role=status]").textContent = "Could not log in with those credentials.";
    } finally {
      submit.disabled = false;
    }
  });

  const toolbar = document.createElement("aside");
  toolbar.hidden = true;
  toolbar.setAttribute("aria-label", "Portfolio editor");
  toolbar.style.cssText = "position:fixed;bottom:1rem;left:1rem;z-index:10001;padding:.7rem;background:#fff;color:#111;border:2px solid;max-width:calc(100% - 2rem)";
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  const link = button("Change link URL", () => {
    const url = prompt("Link URL", selectedLink.getAttribute("href"));
    if (url === null) return;
    if (!url.trim() || !safeLink(url.trim())) {
      status.textContent = "Enter a valid web, email, phone, or page link.";
      return;
    }
    selectedLink.setAttribute("href", url.trim());
    markDirty(selectedLink);
  });
  link.hidden = true;

  const edit = button("Edit page", () => {
    editing = true;
    document.dispatchEvent(new Event("portfolio:edit-start"));
    edit.hidden = true;
    save.hidden = cancel.hidden = false;
    status.textContent = "Click text or a photo to edit it. Select a link to change its URL.";
    for (const region of regions.values()) decorate(region);
  });

  const cancel = button("Cancel edits", () => {
    if (!busy && confirm("Discard your unsaved edits?")) location.reload();
  });
  const save = button("Save", async () => {
    if (busy || auth.currentUser?.uid !== adminUid) return;
    busy = true;
    save.disabled = true;
    for (const region of regions.values()) region.inert = true;
    status.textContent = "Saving…";
    try {
      const batch = store.writeBatch(db);
      for (const id of dirty) {
        const copy = regions.get(id).cloneNode(true);
        clean(copy);
        copy.replaceChildren(sanitize(copy.innerHTML));
        const html = copy.innerHTML;
        if (new TextEncoder().encode(html).length > maxRegionBytes) {
          throw new Error("A section has too many photos. Remove a photo card before saving.");
        }
        batch.set(store.doc(collection, id), { html });
      }
      if (dirty.size) await batch.commit();
      location.reload();
    } catch (error) {
      status.textContent = error.message || "Save failed. Try again.";
      busy = save.disabled = false;
      for (const region of regions.values()) region.inert = false;
    }
  });
  const logout = button("Log out", async () => {
    if (busy || (editing && !confirm("Log out and discard your unsaved edits?"))) return;
    await authApi.signOut(auth);
    if (editing) location.reload();
  });
  save.hidden = cancel.hidden = true;
  toolbar.append(edit, save, cancel, link, logout, status);
  document.body.append(toolbar);

  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/*";
  picker.hidden = true;
  document.body.append(picker);
  let photo;
  picker.addEventListener("change", async () => {
    const file = picker.files[0];
    picker.value = "";
    if (!file || busy || !editing) return;
    busy = save.disabled = true;
    try {
      const src = await resizePhoto(file);
      if (!editing) return;
      markDirty(photo);
      if (photo.matches("img")) {
        photo.src = src;
      } else {
        const image = document.createElement("img");
        image.src = src;
        image.alt = "";
        image.width = 600;
        photo.replaceChildren(image);
      }
      status.textContent = "Photo ready to save.";
    } catch {
      status.textContent = "Could not open that photo. Try a JPEG or PNG.";
    } finally {
      busy = save.disabled = false;
    }
  });

  const isRegion = target => Array.from(regions.values()).some(region => region.contains(target));
  document.addEventListener("click", event => {
    if (busy || !editing || !isRegion(event.target) || event.target.closest("[data-admin-ui]")) return;
    const target = event.target;
    event.stopPropagation();
    selectedLink = target.closest("a[href]");
    link.hidden = !selectedLink;
    if (selectedLink) event.preventDefault();
    const image = target.closest(photos);
    if (image && !busy) {
      photo = image;
      picker.click();
    }
    target.closest("[data-admin-text]")?.focus();
  }, true);
  document.addEventListener("input", event => {
    if (editing && event.target.matches("[data-admin-text]")) {
      event.target.dataset.adminChanged = "";
      markDirty(event.target);
    }
  });
  document.addEventListener("keydown", event => {
    if (!editing || !event.target.matches("[data-admin-text]")) return;
    event.stopPropagation();
    if (event.key === "Enter") event.preventDefault();
  }, true);

  authApi.onAuthStateChanged(auth, user => {
    const isAdmin = user?.uid === adminUid;
    login.hidden = isAdmin;
    login.style.display = isAdmin ? "none" : "block";
    toolbar.hidden = !isAdmin;
    edit.disabled = !ready;
    if (!ready) status.textContent = "Could not load saved edits. Reload the page to try again.";
    if (!isAdmin && editing) {
      editing = false;
      location.reload();
    }
  });
}

try {
  await start();
} catch (error) {
  console.warn("The portfolio editor could not start.", error);
} finally {
  await import("./script.js");
}
