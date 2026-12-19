import { ADSENSE_CLIENT } from "./AdVignetteConfig";

let pending;
let script;
let cancel;

// All visible slots share the same SDK, including simultaneous mounts in StrictMode.
export function loadAdSense() {
  if (pending) return pending;
  pending = new Promise((resolve, reject) => {
    const node = document.createElement("script");
    script = node;
    node.async = true;
    node.crossOrigin = "anonymous";
    node.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADSENSE_CLIENT;
    const finish = ok => {
      clearTimeout(timer);
      node.onload = node.onerror = cancel = null;
      if (ok) resolve();
      else {
        node.remove();
        reject(new Error("AdSense unavailable"));
      }
    };
    const timer = setTimeout(() => finish(false), 10000);
    node.onload = () => finish(true);
    node.onerror = cancel = () => finish(false);
    document.head.appendChild(node);
  });
  return pending;
}

export function resetAdSense() {
  cancel?.();
  script?.remove();
  script = pending = null;
}
