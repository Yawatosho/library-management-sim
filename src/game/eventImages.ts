import { randomEvents } from "../data/randomEvents";
import type { RandomEvent } from "./types";

export const eventImageUrl = (event: RandomEvent) =>
  `${import.meta.env.BASE_URL}assets/images/random-events/${event.imageId ?? event.id}.webp`;

// Retain the images across screen changes, without blocking the initial render.
const cachedImages = new Map<string, HTMLImageElement>();

export function preloadEventImages() {
  for (const event of randomEvents) {
    const url = eventImageUrl(event);
    if (cachedImages.has(url)) continue;
    const image = new Image();
    image.fetchPriority = "low";
    image.decoding = "async";
    image.onerror = () => cachedImages.delete(url);
    cachedImages.set(url, image);
    image.src = url;
  }
}
