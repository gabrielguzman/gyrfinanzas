"use client";

import { useEffect, useState } from "react";

type Preferencias = { favoritos: string[]; ultimo: string | null };
const vacias: Preferencias = { favoritos: [], ultimo: null };
const evento = "gyr-medios-preferidos";
function clave() { return `gyr-medios:${sessionStorage.getItem("gyr-identidad") || "local"}`; }
function leer(): Preferencias {
  try {
    const p = JSON.parse(localStorage.getItem(clave()) || "null");
    return { favoritos: Array.isArray(p?.favoritos) ? p.favoritos.filter((x: unknown) => typeof x === "string") : [], ultimo: typeof p?.ultimo === "string" ? p.ultimo : null };
  } catch { return vacias; }
}
export function useMediosPreferidos() {
  const [prefs, setPrefs] = useState<Preferencias>(vacias);
  useEffect(() => {
    const actualizar = () => setPrefs(leer());
    actualizar(); window.addEventListener(evento, actualizar); window.addEventListener("storage", actualizar);
    return () => { window.removeEventListener(evento, actualizar); window.removeEventListener("storage", actualizar); };
  }, []);
  function guardar(p: Preferencias) {
    setPrefs(p);
    try { localStorage.setItem(clave(), JSON.stringify(p)); } catch { /* Sigue funcionando sin persistencia. */ }
    window.dispatchEvent(new Event(evento));
  }
  return {
    ...prefs,
    recordar: (id: string) => guardar({ ...leer(), ultimo: id }),
    alternar: (id: string) => { const p = leer(); guardar({ ...p, favoritos: p.favoritos.includes(id) ? p.favoritos.filter(x => x !== id) : [...p.favoritos, id] }); },
  };
}
