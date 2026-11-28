type Listener = () => void;
const listeners = new Set<Listener>();

/** Notify screens that local data changed so they re-query. */
export function emitDbChange() {
  for (const l of listeners) l();
}

export function onDbChange(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
