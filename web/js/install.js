// Installing the page as an app, and handing over to Bluefy on iOS (docs/web-client.md).

export function isIOS({ userAgent = "", platform = "", maxTouchPoints = 0 } = {}) {
  // iPads present themselves as Macs, but Macs have no touch screen
  return /iPhone|iPad|iPod/.test(`${userAgent} ${platform}`) || (/Mac/.test(platform) && maxTouchPoints > 1);
}

/** Link that opens a page in Bluefy. */
export function bluefyLink(pageUrl) {
  const url = new URL(pageUrl);
  url.hash = "";
  return `bluefy://open?url=${encodeURIComponent(url.href)}`;
}

/**
 * How the page can be installed here:
 *   "prompt": the browser offered its install dialog (Chrome, Edge)
 *   "safari": running in Bluefy, which cannot add home screen icons, but Safari can
 *   null: already installed, or no way to
 */
export function installMethod({ ios, standalone, bluetooth, prompt }) {
  if (standalone) return null;
  if (prompt) return "prompt";
  return ios && bluetooth ? "safari" : null;
}

const $ = (id) => document.getElementById(id);

/** @param {{ storage: { get: Function, set: Function } }} context */
export function setupInstall({ storage }) {
  const ios = isIOS(navigator);
  const bluetooth = "bluetooth" in navigator;
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  let prompt = null; // the browser's install dialog, usable once
  let dismissed = storage.get("rk.installDismissed", "0") === "1";

  function render() {
    const method = installMethod({ ios, standalone, bluetooth, prompt: prompt !== null });
    $("install").hidden = method === null || dismissed;
    $("install-prompt").hidden = method !== "prompt";
    $("install-safari").hidden = method !== "safari";
    $("install-again").hidden = method === null || !dismissed;
  }

  function setDismissed(value) {
    dismissed = value;
    storage.set("rk.installDismissed", value ? "1" : "0");
    render();
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    render();
  });
  window.addEventListener("appinstalled", () => {
    prompt = null;
    render();
  });

  $("install-now").addEventListener("click", async () => {
    const event = prompt;
    prompt = null;
    // If declined, the browser may offer again later with a new event
    await event?.prompt();
    render();
  });
  $("install-dismiss").addEventListener("click", () => setDismissed(true));
  $("install-again").addEventListener("click", () => {
    setDismissed(false);
    $("install").scrollIntoView({ block: "center" });
  });

  const page = new URL("./", location.href).href;
  $("install-url").textContent = page;
  const copy = $("install-copy");
  copy.hidden = !navigator.clipboard?.writeText;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(page);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Copy failed";
    }
    setTimeout(() => (copy.textContent = "Copy address"), 2000);
  });

  // Safari and home screen apps on iOS have no Bluetooth: offer Bluefy
  if (ios && !bluetooth) {
    const link = bluefyLink(page);
    $("unsupported-browsers").hidden = true;
    $("unsupported-ios").hidden = false;
    $("unsupported-ios-install").hidden = standalone;
    $("open-bluefy").href = link;
    if (standalone) {
      // Opened from the home screen icon: go straight on. The button stays as a fallback.
      const open = () => {
        if (document.visibilityState === "visible") location.href = link;
      };
      document.addEventListener("visibilitychange", open);
      open();
    }
  }

  render();
}
