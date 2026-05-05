import { proxyMusicCoreNetlifyEvent } from "../../server/musicCoreProxy.js";

export async function handler(event) {
  return proxyMusicCoreNetlifyEvent(event);
}
