"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Camera, FileCheck2, Pencil } from "lucide-react";
import { api, ApiError, type MedioPago, type Categoria, type Cuenta, type Tope, type Frecuente, type Interpretacion, type Movimiento } from "@/lib/api";
import { useMediosPreferidos } from "@/lib/medios-preferidos";
import { encolar } from "@/lib/cola";
import { hoyISO, monto } from "@/lib/format";
import { vibrar } from "@/lib/hooks";
import { CategoriaPicker, FechaChips, MedioChips, CuentaChips, TipoToggle } from "./Selectores";
import { Sheet } from "./Sheet";
import { duracion } from "./Garantias";
import { anteriorALaCuenta, useCuentaDe } from "./FueraDeSaldo";
import { useApp } from "./Shell";
import { Boton, IconoCat, Mensaje, cx } from "./ui";

const EJEMPLOS = ["nafta 40k visa", "café 2500 mp", "cobré el sueldo 1.45M", "heladera 850k garantía 1 año"];
const TIPO = { gasto: "Gasto", ingreso: "Ingreso", transferencia: "Transferencia" } as const;

/** El texto con lo reconocido resaltado, debajo de un textarea transparente. */
function Espejo({ texto, partes }: { texto: string; partes: Interpretacion["partes"] }) {
  const trozos: React.ReactNode[] = [];
  let i = 0;
  partes.forEach((p, k) => {
    if (p.inicio > i) trozos.push(texto.slice(i, p.inicio));
    trozos.push(<mark key={k} data-t={p.tipo}>{texto.slice(p.inicio, p.fin)}</mark>);
    i = p.fin;
  });
  trozos.push(texto.slice(i) + "​");
  return <div className="espejo pointer-events-none absolute inset-0 text-transparent" aria-hidden>{trozos}</div>;
}

export function CapturaSheet({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const { aviso, refrescar } = useApp();
  const { ultimo, recordar } = useMediosPreferidos();
  const { data: medios } = useSWR<MedioPago[]>(abierto ? "/medios-pago" : null);
  const guardandoRef = useRef(false);
  const borrador = useRef<Movimiento | null>(null);
  const { data: frecuentes } = useSWR<Frecuente[]>(abierto ? "/captura/frecuentes" : null);
  const [texto, setTexto] = useState("");
  const [vista, setVista] = useState<(Interpretacion & { para: string }) | null>(null);
  const [medio, setMedio] = useState<string | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [fuera, setFuera] = useState<boolean | null>(null);
  const [tipoElegido, setTipoElegido] = useState<"gasto" | "ingreso" | null>(null);
  const [cuenta, setCuenta] = useState<string | null>(null);
  const { data: cuentasTodas } = useSWR<Cuenta[]>(abierto ? "/cuentas" : null);
  const { data: categoriasTodas } = useSWR<Categoria[]>(abierto ? "/categorias" : null);
  const [verCategorias, setVerCategorias] = useState(false);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  useEffect(() => {
    const actualizar = () => setSinConexion(!navigator.onLine);
    actualizar(); window.addEventListener("online", actualizar); window.addEventListener("offline", actualizar);
    return () => { window.removeEventListener("online", actualizar); window.removeEventListener("offline", actualizar); };
  }, []);
  const [error, setError] = useState<string | null>(null);
  const fotoRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (abierto) window.setTimeout(() => areaRef.current?.focus(), 280);
  }, [abierto]);

  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [texto, abierto]);

  useEffect(() => {
    setError(null);
    if (texto.trim().length < 2) {
      setVista(null);
      return;
    }
    let cancelado = false;
    const para = texto;
    const t = window.setTimeout(async () => {
      try {
        const v = await api.post<Interpretacion>("/captura/previsualizar", { texto: para });
        if (!cancelado) setVista({ ...v, para });
      } catch {
        if (!cancelado) setVista(null);
      }
    }, 220);
    return () => { cancelado = true; window.clearTimeout(t); };
  }, [texto]);

  const tipoVista = vista?.tipo === "ingreso" ? "ingreso" : "gasto";
  const tipoFinal = tipoElegido ?? tipoVista;
  const cambioTipo = !!vista && tipoFinal !== tipoVista;
  const ultimoValido = medios?.find(m => m.id === ultimo && !m.archivado && (!(vista?.cuotas && vista.cuotas > 1) || m.tipo === "credito"))?.id ?? null;
  const medioFinal = medio ?? vista?.medio_pago_id ?? (tipoFinal === "gasto" ? ultimoValido : null);
  // Los ingresos van a una cuenta (no a un medio de pago); la del medio que entendió el texto sirve de punto de partida
  const cuentaTexto = cuentasTodas?.find((c) => c.id === vista?.cuenta_id && c.tipo !== "tarjeta_credito")?.id ?? null;
  const cuentaFinal = tipoFinal === "ingreso" ? (cuenta ?? cuentaTexto) : null;
  const categoriaFinal = categoria ?? (cambioTipo ? null : vista?.categoria_id ?? null);
  const catElegida = categoria ? categoriasTodas?.find((c) => c.id === categoria) ?? null : null;
  const fechaFinal = fecha ?? vista?.fecha ?? hoyISO();
  const cuentaMov = useCuentaDe(tipoFinal === "ingreso" ? null : medioFinal, cuentaFinal);
  const sugerirFuera = anteriorALaCuenta(fechaFinal, cuentaMov);
  const fueraFinal = fuera ?? sugerirFuera;
  const partes = vista && vista.para === texto ? vista.partes : [];

  function reiniciar(continuar = false) {
    borrador.current = null;
    setTexto("");
    setVista(null);
    setMedio(null);
    setCategoria(null);
    setFecha(continuar ? fechaFinal : null);
    setFuera(null);
    setTipoElegido(null);
    setCuenta(null);
    setVerCategorias(false);
    setArchivo(null);
    setError(null);
  }

  async function guardar(continuar = false) {
    if (!texto.trim() || guardandoRef.current) return;
    if (!navigator.onLine) {
      encolar(texto, medioFinal, fechaFinal);
      aviso("Sin conexión: lo guardé y se envía cuando vuelva la red");
      reiniciar(continuar);
      if (continuar) window.setTimeout(() => areaRef.current?.focus(), 0);
      else onCerrar();
      return;
    }
    if (!vista || vista.para !== texto) { setError("Esperá un momento a que termine de leer el gasto."); return; }
    guardandoRef.current = true;
    setGuardando(true);
    try {
      let mov = borrador.current ?? await api.post<Movimiento>("/captura", { texto });
      borrador.current = mov;
      const cambios: Record<string, unknown> = {};
      if (tipoFinal !== mov.tipo && mov.tipo !== "transferencia" && !mov.deuda_id) {
        cambios.tipo = tipoFinal;
        cambios.categoria_id = categoria;  // la categoría que entendió era del otro tipo
        cambios.cuotas = null;
      }
      if (tipoFinal === "ingreso" && !mov.deuda_id) {
        if (cuentaFinal && cuentaFinal !== mov.cuenta_id) cambios.cuenta_id = cuentaFinal;
        if (mov.medio_pago_id && (cuentaFinal || cuentasTodas?.find((c) => c.id === mov.cuenta_id)?.tipo === "tarjeta_credito")) {
          cambios.medio_pago_id = null;  // manda la cuenta (un ingreso no entra a una tarjeta por defecto)
          if (!cuentaFinal) cambios.cuenta_id = null;
        }
      } else if (medioFinal && medioFinal !== mov.medio_pago_id) cambios.medio_pago_id = medioFinal;
      if (categoria && categoria !== mov.categoria_id) cambios.categoria_id = categoria;
      if (fecha && fecha !== mov.fecha) cambios.fecha = fecha;
      if (fueraFinal && mov.tipo !== "transferencia") cambios.fuera_de_saldo = true;
      if (Object.keys(cambios).length) mov = await api.patch<Movimiento>(`/movimientos/${mov.id}`, cambios);
      if (archivo) await api.subir(`/movimientos/${mov.id}/adjuntos/subir`, archivo, { rol: "ticket" });
      borrador.current = mov;
      const id = mov.id;
      if (mov.medio_pago_id || mov.cuenta_id) {
        await api.post(`/movimientos/${id}/confirmar`);
        vibrar();
        let resto = "";
        if (mov.tipo === "gasto") {
          const topes = mov.categoria_id ? await api.get<Tope[]>("/topes").catch(() => []) : [];
          const t = topes.find((x) => x.categoria_id === mov.categoria_id);
          // Si la categoría tiene tope y viene ajustada, eso es lo más útil de decir
          if (t && t.estado === "pasado") resto = ` · te pasaste del tope de ${t.categoria}`;
          else if (t && t.estado === "cerca") resto = ` · ${t.porcentaje}% del tope de ${t.categoria}, quedan ${monto(Math.round(Number(t.queda)))}`;
        }
        aviso(`Guardado: ${mov.descripcion} ${monto(mov.monto, mov.moneda)}${resto}`, { deshacer: () => api.del(`/movimientos/${id}`) });
      } else {
        aviso(mov.tipo === "ingreso" ? "Quedó en la bandeja: falta a qué cuenta entró" : "Quedó en la bandeja: falta con qué pagaste", { deshacer: () => api.del(`/movimientos/${id}`) });
      }
      if (mov.medio_pago_id && mov.tipo === "gasto") recordar(mov.medio_pago_id);
      refrescar();
      reiniciar(continuar);
      if (continuar) window.setTimeout(() => areaRef.current?.focus(), 0);
      else onCerrar();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
      else setError("No pude completar el guardado. Reintentá con conexión; conservo el registro para evitar duplicarlo.");
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  }

  const ingreso = tipoFinal === "ingreso";

  return (
    <Sheet abierto={abierto} onCerrar={onCerrar} titulo="¿Qué pasó?">
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <div className="flex flex-col gap-2">
          <div className="relative rounded-[20px] border-2 border-accent bg-surface text-[18px] font-semibold">
            <Espejo texto={texto} partes={partes} />
            <textarea
              ref={areaRef}
              readOnly={guardando || !!borrador.current}
              rows={1}
              value={texto}
              onChange={(e) => setTexto(e.target.value.replace(/\n/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  guardar();
                }
              }}
              placeholder="nafta 40k visa"
              aria-label="Escribí el gasto como te salga"
              autoComplete="off"
              enterKeyHint="done"
              className="espejo-input relative block w-full resize-none overflow-hidden bg-transparent text-ink caret-accent outline-none placeholder:text-faint"
            />
          </div>
          <p className="text-xs text-faint">
            Escribilo como te salga. Resalto lo que entiendo: el <span className="font-bold text-accent">monto</span>, el{" "}
            <span className="font-bold text-ok">medio</span> y la <span className="font-bold text-warn">categoría</span>.
          </p>
        </div>

        {!texto && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-bold">{frecuentes?.length ? "Lo que más cargás" : "Probá con"}</span>
            <div className="flex flex-wrap gap-1.5">
              {frecuentes?.length
                ? frecuentes.map((f) => (
                    <button
                      key={f.texto}
                      type="button"
                      onClick={() => setTexto(f.texto)}
                      className="press inline-flex min-h-11 items-center gap-2 rounded-2xl border border-line-strong bg-surface py-1 pr-3 pl-1.5 text-[13px] font-bold"
                    >
                      <IconoCat icono={f.categoria_icono} color={f.categoria_color} size={30} />
                      {f.descripcion}
                      <span className="num font-semibold text-muted">{monto(f.monto)}</span>
                    </button>
                  ))
                : EJEMPLOS.map((e) => (
                    <button key={e} type="button" onClick={() => setTexto(e)} className="press min-h-10 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-bold">
                      {e}
                    </button>
                  ))}
            </div>
          </div>
        )}

        {vista && (
          <div key={vista.descripcion} className="anim-aparecer flex items-center gap-3 rounded-[22px] bg-surface p-4 shadow-soft">
            {vista.deuda_tipo ? (
              <IconoCat icono="persona" color={vista.deuda_tipo === "me_deben" ? "green" : "orange"} size={46} />
            ) : (
              <IconoCat icono={catElegida ? catElegida.icono : cambioTipo ? null : vista.categoria_icono} color={catElegida ? catElegida.color : cambioTipo ? null : vista.categoria_color} size={46} />
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              {!vista.deuda_tipo && vista.tipo !== "transferencia" && (
                <div className="mb-1"><TipoToggle valor={tipoFinal} onCambio={(t) => { setTipoElegido(t); setCategoria(null); }} /></div>
              )}
              <span className="text-xs font-semibold text-muted">
                {vista.deuda_tipo === "me_deben" ? `Se suma a lo que te debe ${vista.deuda_nombre}` : vista.deuda_tipo === "debo" ? `Se anota en lo que le debés a ${vista.deuda_nombre}` : vista.tipo === "transferencia" ? TIPO[vista.tipo] : null}
                {vista.cuotas ? ` en ${vista.cuotas} cuotas${vista.monto ? ` de ${monto(Math.round(Number(vista.monto) / vista.cuotas))}` : ""}` : ""}
                {vista.garantia_meses ? ` · garantía ${duracion(vista.garantia_meses)}` : ""}
                {vista.etiquetas?.length ? <span data-cat="pink" className="font-bold text-[var(--cat-fg)]"> · {vista.etiquetas.map((t) => `#${t}`).join(" ")}</span> : ""}
              </span>
              <span className="truncate text-lg font-extrabold">{vista.descripcion}</span>
              {!vista.deuda_tipo && <button
                type="button"
                onClick={() => setVerCategorias((v) => !v)}
                className="flex w-fit items-center gap-1 text-[13px] font-semibold text-muted underline-offset-2 hover:underline"
              >
                {catElegida ? catElegida.nombre : cambioTipo ? "Elegí la categoría" : (vista.categoria ?? "Sin categoría")} <Pencil size={12} />
              </button>}
            </div>
            <span className={cx("display num shrink-0 text-[26px] font-bold", ingreso && "text-ok")}>
              {vista.monto ? monto(vista.monto, vista.moneda, ingreso ? "+" : "-") : "¿monto?"}
            </span>
          </div>
        )}

        {vista?.aviso && <Mensaje>{vista.aviso}</Mensaje>}

        {vista?.cuotas && vista.cuotas > 1 && !/cuotas?\s+(fijas\s+)?de\s/i.test(texto) && (
          <p className="-mt-2 text-xs text-faint">
            ¿Tiene interés? Escribí el valor de la cuota («{vista.cuotas} cuotas de 110k») y anoto lo que vas a pagar de verdad.
          </p>
        )}

        {vista && verCategorias && (
          <CategoriaPicker
            valor={categoriaFinal}
            tipo={ingreso ? "ingreso" : "gasto"}
            onCambio={(id) => {
              setCategoria(id);
              setVerCategorias(false);
            }}
          />
        )}

        {vista && (
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] font-bold">{ingreso ? "¿A qué cuenta entró?" : "Pagaste con"}</span>
              <span className="text-xs text-faint">{(ingreso ? cuenta : medio) ? "elegido por vos" : ingreso ? (cuentaFinal ? "según lo que escribiste" : "elegí una") : (vista.medio_pago_id ? (vista.motivo_medio ?? "según lo que escribiste") : ultimoValido ? "último que usaste" : "elegí uno")}</span>
            </div>
            {ingreso && !vista.deuda_tipo ? (
              <CuentaChips valor={cuentaFinal} onCambio={setCuenta} moneda={vista.moneda} />
            ) : (
              <MedioChips valor={medioFinal} onCambio={setMedio} soloCredito={!!vista?.cuotas && vista.cuotas > 1 && !vista.deuda_tipo} />
            )}
          </div>
        )}

        {vista && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-bold">Cuándo</span>
            <FechaChips valor={fechaFinal} onCambio={setFecha} />
          </div>
        )}


        {error && <Mensaje>{error}</Mensaje>}

        <input
          ref={fotoRef}
          type="file"
          accept="image/*,application/pdf"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            setArchivo(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => fotoRef.current?.click()}
            aria-label={archivo ? `Comprobante: ${archivo.name}` : "Sacar foto del ticket"}
            title={archivo ? archivo.name : "Sacar foto del ticket"}
            className={cx(
              "press flex min-h-14 w-14 shrink-0 items-center justify-center rounded-2xl border",
              archivo ? "border-ok bg-ok-soft text-ok" : "border-line-strong bg-surface text-ink"
            )}
          >
            {archivo ? <FileCheck2 size={22} /> : <Camera size={22} />}
          </button>
          <Boton type="submit" variante="acento" disabled={!texto.trim() || guardando || (!sinConexion && (!vista || vista.para !== texto))} className="min-h-14 flex-1 text-base font-extrabold">
            {guardando ? "Guardando…" : (ingreso && !vista?.deuda_tipo ? cuentaFinal : medioFinal) || !vista ? "Guardar" : "Guardar en la bandeja"}
          </Boton>
        </div>
        <Boton type="button" variante="linea" disabled={!texto.trim() || guardando || (!sinConexion && (!vista || vista.para !== texto))} onClick={() => guardar(true)}>Guardar y agregar otro</Boton>
      </form>
    </Sheet>
  );
}
