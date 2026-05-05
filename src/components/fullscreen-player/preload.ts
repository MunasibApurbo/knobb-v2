let fullScreenPlayerModulePromise: Promise<typeof import("./index")> | null = null;

export function preloadFullScreenPlayerModule() {
  if (!fullScreenPlayerModulePromise) {
    fullScreenPlayerModulePromise = import("./index").catch((error) => {
      fullScreenPlayerModulePromise = null;
      throw error;
    });
  }

  return fullScreenPlayerModulePromise;
}
