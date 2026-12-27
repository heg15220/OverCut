/** What the player prefers on this computer, whatever the career: only whether scenes are shown. */
const KEY = "overcut.manager.scenes";
export const scenesOn = () => {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
export const setScenes = (on) => {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Blocked storage: the choice lasts as long as the page.
  }
};
