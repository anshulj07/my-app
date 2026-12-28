// The place the user chose to browse, shared by Home and Explore. null = where they are.
import { useSyncExternalStore } from "react";

export type Place = { name: string; lat: number; lng: number };

let current: Place | null = null;
const listeners = new Set<() => void>();

export function setChosenPlace(place: Place | null) {
  current = place;
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};

export const useChosenPlace = () => useSyncExternalStore(subscribe, () => current);
