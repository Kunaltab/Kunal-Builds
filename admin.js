import { sections, connect } from "./portfolio.js";
const cards = ".work-item, .certificate-card";
const tags = ".tag-list, .tool-chips";
const photos = "img, .project-preview";
const jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const dirty = new Set();
function button(label, action) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  node.addEventListener("click", action);
  return node;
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

const $ = selector => document.querySelector(selector);
const login = $("#login");
const status = $("#status");
const fields = $("#fields");
const names = {
  header:"Navigation", hero:"Introduction", about:"About", skills:"Skills",
  experience:"Experience", work:"Projects", certificates:"Certificates",
  section:"Education & achievements", contact:"Contact", footer:"Footer",
};
let service, regions, originals, auth, api, adminUid;
let active = "hero";
let busy = false;

function update(message) {
  $("#publish").disabled = $("#discard").disabled = busy || !dirty.size;
  status.textContent = message || (dirty.size ? "Unpublished changes in " +
    [...dirty].map(id => names[id]).join(", ") : "No unpublished changes");
}
function changed() {
  dirty.add(active);
  update();
}
function field(name, value, apply, multiline = true) {
  const label = document.createElement("label");
  const input = document.createElement(multiline && value.length > 65 ? "textarea" : "input");
  if (input.tagName === "TEXTAREA") input.rows = Math.ceil(value.length / 60) + 1;
  input.value = value;
  input.oninput = () => {
    apply(input.value);
    changed();
  };
  label.append(name, input);
  fields.append(label);
  return input;
}

function photoField(node) {
  const project = node.matches(".project-preview");
  const image = project ? node.querySelector("img") : node;
  if (image) fields.append(image.cloneNode());
  const picker = field(project ? "Project image" : "Portrait", "", () => {});
  picker.type = "file";
  picker.accept = "image/jpeg,image/png,image/webp";
  picker.oninput = null;
  picker.onchange = async () => {
    if (!picker.files.length) return;
    lock(true,"Processing image…");
    try {
      const src = await resizePhoto(picker.files[0]);
      const target = image || document.createElement("img");
      target.src = src;
      if (project) node.replaceChildren(target);
      changed();
      render();
    } catch {
      picker.value = "";
      alert("Could not read image. Try a JPEG or PNG.");
    } finally { lock(false); }
  };
  if (!project) field("Image description", image.alt, value => image.alt = value);
  if (project && image) fields.append(button("Restore illustration", () => {
    const template = originals.get("work").querySelector("." + node.classList[1]);
    node.replaceChildren(...template.cloneNode(true).childNodes);
    changed();
    render();
  }));
}

function certificateURL(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

function certificateField(link) {
  const saved = link.getAttribute("href");
  const input = field("Certificate link", saved === "#contact" ? "" : saved, value => {
    link.setAttribute("href", value.trim() || "#contact");
    validate();
  }, false);
  input.type = "url";
  input.placeholder = "Paste your certificate link here";
  const test = button("Test link ↗", () => {
    const url = certificateURL(input.value);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  });
  const hint = document.createElement("p");
  hint.className = "certificate-hint";
  function validate() {
    test.disabled = !certificateURL(input.value);
    hint.textContent = !input.value.trim()
      ? "No link yet. View Credential currently opens Contact."
      : test.disabled ? "Paste a complete link starting with https:// or http://."
      : "Click Publish to make View Credential open this certificate.";
  }
  validate();
  fields.append(hint, test);
}

function render() {
  $("#title").textContent = names[active];
  fields.replaceChildren();
  $("nav").replaceChildren();
  for (const id of regions.keys()) {
    const item = button(names[id], () => {
      active = id;
      render();
      window.scrollTo(0,0);
    });
    item.setAttribute("aria-current", id === active);
    $("nav").append(item);
  }
  const region = regions.get(active);
  const labels = {H1:"Name",H2:"Heading",H3:"Title",P:"Paragraph",A:"Link text",
    STRONG:"Emphasis",SMALL:"Caption",DD:"Label",LI:"List item"};
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.data.trim().replace(/^\u200b$/, "").replace(/\s+/g," ");
      if (!node.data.trim()) return;
      const parent = node.parentElement;
      const before = node.data.match(/^\s*/)[0], after = node.data.match(/\s*$/)[0];
      field(labels[parent.tagName] || labels[parent.parentElement?.tagName] || "Text", value,
        text => node.data = before + (text || "\u200b") + after);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches(photos)) return photoField(node);
    if (node.matches("svg,canvas,script,style,[aria-hidden=true]")) return;
    if (node.matches(".counter")) {
      field("Statistic", node.dataset.target ? node.dataset.target + (node.dataset.suffix || "") : node.textContent,
        value => {
          delete node.dataset.target;
          node.textContent = value;
        });
      return;
    }
    if (node.matches(cards)) {
      const title = document.createElement("h2");
      title.textContent = node.querySelector("h3")?.textContent || "Card";
      fields.append(title);
      const certificate = node.querySelector(".cert-link");
      if (certificate) certificateField(certificate);
      fields.append(button("Duplicate", () => {
        node.after(node.cloneNode(true));
        changed();
        render();
      }));
      if (region.querySelectorAll(cards).length > 1) fields.append(button("Delete", () => {
        if (!confirm("Delete this card?")) return;
        node.remove();
        changed();
        render();
      }));
    }
    if (node.matches(tags)) {
      for (const tag of node.children) {
        const text = tag.lastChild?.nodeType === Node.TEXT_NODE
          ? tag.lastChild : tag.appendChild(document.createTextNode(""));
        const input = field("Tag", tag.textContent.trim(), value => text.textContent = " " + value);
        input.parentElement.className = "tag";
        fields.append(button("Remove tag", () => { tag.remove(); changed(); render(); }));
      }
      fields.append(button("Add tag", () => {
        const tag = document.createElement("span");
        tag.textContent = "New tag";
        node.append(tag);
        changed();
        render();
      }));
      return;
    }
    if (node.matches(".email-link")) {
      field("Email address", node.textContent, value => {
        node.textContent = value;
        node.setAttribute("href", "mailto:" + value);
      });
      return;
    }
    node.childNodes.forEach(visit);
    if (node.matches("a:not(.cert-link, .logo)")) field("Destination", node.getAttribute("href"), value =>
      node.setAttribute("href", value.trim()));
  }
  visit(region);
  update();
}

function lock(value, message) {
  busy = $("#studio").inert = value;
  update(message);
}
window.onbeforeunload = event => {
  if (dirty.size) event.preventDefault();
};
$("#discard").onclick = () => {
  if (!confirm("Discard all unpublished changes?")) return;
  dirty.clear();
  location.reload();
};
$("#logout").onclick = async () => {
  if (dirty.size && !confirm("Sign out and discard unpublished changes?")) return;
  await api.signOut(auth);
};
$("#publish").onclick = async () => {
  if (busy || auth.currentUser?.uid !== adminUid) return;
  for (const id of dirty) {
    for (const link of regions.get(id).querySelectorAll("a")) {
      const url = link.getAttribute("href");
      if (link.matches(".cert-link") && url !== "#contact" && !certificateURL(url)) {
        return update("Check the certificate link for " + link.closest("article").querySelector("h3").textContent);
      }
      if (!url || !safeLink(url)) return update("Check the link for " + link.textContent + " in " + names[id]);
    }
  }
  lock(true,"Publishing…");
  try {
    await service.publish(regions, dirty);
    dirty.clear();
    lock(false,"Published. Open the site to see your updates.");
  } catch (error) { lock(false,error.message); }
};

const popup = window.parent !== window && location.search === "?popup"
  && window.frameElement?.closest("#admin-login");
if (popup) {
  login.classList.add("popup");
  login.querySelector("a").remove();
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") popup.close();
  });
  login.elements.email.focus();
}

async function start() {
  service = await connect();
  ({api,auth,adminUid} = await service.loginService());
  const message = $("#message");
  const submit = $("form button");
  const recover = $("#recover");
  let failedLoad = false;
  recover.onclick = async () => {
    const email = login.elements.email;
    if (!email.reportValidity()) return;
    recover.disabled = submit.disabled = true;
    message.textContent = "Requesting a reset link…";
    try {
      await api.sendPasswordResetEmail(auth, email.value.trim());
      message.textContent = "If this email has an account, check your inbox and spam folder for a reset link.";
    } catch (error) {
      message.textContent = error.code === "auth/user-not-found"
        ? "If this email has an account, check your inbox and spam folder for a reset link."
        : "Could not request a reset. Please try again later.";
    } finally {
      recover.disabled = submit.disabled = false;
    }
  };
  login.onsubmit = async event => {
    event.preventDefault();
    recover.disabled = submit.disabled = true;
    message.textContent = "Signing in…";
    try {
      await api.signInWithEmailAndPassword(auth,login.elements.email.value.trim(),login.elements.password.value);
    } catch {
      message.textContent = "Sign-in failed. Check your credentials and connection.";
      recover.disabled = submit.disabled = false;
    } finally { login.elements.password.value = ""; }
  };
  api.onAuthStateChanged(auth, async user => {
    if (user?.uid !== adminUid) {
      if (user) {
        message.textContent = "This account does not have administrator access.";
        await api.signOut(auth);
        return;
      }
      if (regions || failedLoad) {
        dirty.clear();
        location.reload();
        return;
      }
      recover.disabled = submit.disabled = false;
      if (message.textContent === "Connecting…") message.textContent = "";
      return;
    }
    recover.disabled = submit.disabled = true;
    if (popup) {
      window.parent.location.assign(new URL("admin.html", location.href).href);
      return;
    }
    message.textContent = "Loading portfolio…";
    try {
      const response = await fetch("./index.html",{cache:"no-store"});
      if (!response.ok) throw Error();
      const source = new DOMParser().parseFromString(await response.text(),"text/html");
      originals = sections(source);
      const draft = sections(source.cloneNode(true));
      await service.load(draft);
      if (auth.currentUser?.uid !== adminUid) return;
      regions = draft;
      render();
      login.hidden = true;
      $("#studio").hidden = false;
    } catch {
      message.textContent = "Could not load the portfolio. Check Firestore access and reload.";
      failedLoad = true;
      login.append(button("Sign out", () => api.signOut(auth)));
    }
  });
}
start().catch(() => $("#message").textContent = "Unable to connect to Firebase. Reload to retry.");
