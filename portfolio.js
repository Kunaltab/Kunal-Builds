import { adminUid, firebaseConfig } from "./firebase-config.js";

export function sections(document) {
  return new Map([
    ["header", document.querySelector(".site-header")],
    ...Array.from(document.querySelectorAll("main > section"), section => [
      section.id || section.classList[0], section,
    ]),
    ["footer", document.querySelector(".site-footer")],
  ].filter(([, element]) => element));
}
const sdk = "https://www.gstatic.com/firebasejs/13.4.0";
const maxRegionBytes = 900_000;
const jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
export async function connect() {
  const [app, store, { default: purifier }] = await Promise.all([
    import(`${sdk}/firebase-app.js`),
    import(`${sdk}/firebase-firestore.js`),
    import("https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.es.mjs"),
  ]);
  const firebase = app.initializeApp(firebaseConfig);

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

  async function load(regions) {
    const snapshot = await store.getDocsFromServer(collection);
    const linkedInCertificates = regions.get("certificates")?.querySelector(".certificates-grid");
    const githubProjects = regions.get("work")?.querySelector(".work-list");
    snapshot.forEach(entry => {
      const region = regions.get(entry.id);
      const { html } = entry.data();
      if (region && typeof html === "string") region.replaceChildren(sanitize(html));
      if (entry.id === "header") {
        const logo = region?.querySelector(".logo");
        if (logo) {
          logo.setAttribute("href", "admin.html");
          logo.setAttribute("aria-label", "KP admin login");
          logo.setAttribute("aria-haspopup", "dialog");
        }
      }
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
  }

  async function publish(regions, dirty) {
    const batch = store.writeBatch(db);
    for (const id of dirty) {
      const copy = regions.get(id).cloneNode(true);
      copy.replaceChildren(sanitize(copy.innerHTML));
      const html = copy.innerHTML;
      if (new TextEncoder().encode(html).length > maxRegionBytes) {
        throw new Error(id + " is too large. Remove an image or card.");
      }
      batch.set(store.doc(collection, id), { html });
    }
    await batch.commit();
  }

  async function loginService() {
    const api = await import(`${sdk}/firebase-auth.js`);
    const auth = api.getAuth(firebase);
    await api.setPersistence(auth, api.browserSessionPersistence);
    return { api, auth, adminUid };
  }
  return { load, publish, loginService };
}
