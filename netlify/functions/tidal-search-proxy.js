import { proxyTidalSearchNetlifyEvent } from "../../server/tidalSearchProxy.js";

export async function handler(event) {
  return proxyTidalSearchNetlifyEvent(event);
}
