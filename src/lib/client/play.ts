/** Connects a Bunny stream to a <video>. The player code is only downloaded when a video is needed. */
export async function attachStream(
  video: HTMLVideoElement,
  url: string,
  options: { quality?: "auto" | "lowest" | "highest"; onError?: (message: string) => void } = {},
): Promise<() => void> {
  const { default: Hls } = await import("hls.js");
  if (Hls.isSupported()) {
    const hls = new Hls({
      capLevelToPlayerSize: options.quality === "auto" || !options.quality,
      startLevel: options.quality === "lowest" ? 0 : -1,
      maxBufferLength: options.quality === "lowest" ? 6 : 30,
    });
    let recovered = false;
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (options.quality === "lowest") hls.autoLevelCapping = 0;
      if (options.quality === "highest") hls.currentLevel = hls.levels.length - 1;
    });
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (!data.fatal) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
        recovered = true;
        hls.recoverMediaError();
        return;
      }
      options.onError?.("The video could not be loaded. Check your connection and try again.");
      hls.destroy();
    });
    hls.loadSource(url);
    hls.attachMedia(video);
    return () => hls.destroy();
  }
  if (video.canPlayType("application/vnd.apple.mpegurl")) {
    const fail = () => options.onError?.("The video could not be loaded. Check your connection and try again.");
    video.addEventListener("error", fail);
    video.src = url;
    return () => {
      video.removeEventListener("error", fail);
      video.removeAttribute("src");
      video.load();
    };
  }
  options.onError?.("This browser cannot play this video.");
  return () => {};
}
