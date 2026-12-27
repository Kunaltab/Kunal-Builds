/* Show one personalized greeting per tab's browsing session. */
(() => {
  const sessionKey = "kp:greeting-shown:v1";
  function showGreeting() {
    if (document.visibilityState === "hidden") return;
    document.removeEventListener("visibilitychange", showGreeting);
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, "1");
    } catch {
      // If session storage is unavailable, the greeting can still work on this page.
    }
    const hour = new Date().getHours();
    const message = hour >= 5 && hour < 12 ? "Good Morning!"
      : hour >= 12 && hour < 17 ? "Good Afternoon!"
      : hour >= 17 && hour < 21 ? "Good Evening!"
      : "Welcome, Night Owl!";
    const cloud = document.createElement("div");
    cloud.className = "greeting-cloud";
    cloud.setAttribute("role", "status");
    cloud.setAttribute("aria-live", "polite");
    const title = document.createElement("strong");
    title.className = "greeting-cloud-title";
    title.textContent = message;
    const detail = document.createElement("span");
    detail.className = "greeting-cloud-copy";
    detail.textContent = "Welcome to my portfolio.";
    cloud.append(title, detail);
    document.body.append(cloud);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      cloud.classList.add("is-visible");
      // Allow the slide-in to finish, then keep the greeting on screen for 4 seconds.
      setTimeout(() => {
        cloud.classList.add("is-leaving");
        setTimeout(() => cloud.remove(), 480);
      }, 4450);
    }));
  }
  if (document.visibilityState === "hidden") {
    document.addEventListener("visibilitychange", showGreeting);
  } else {
    showGreeting();
  }
})();
