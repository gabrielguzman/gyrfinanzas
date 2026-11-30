"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { api, type Movimiento } from "@/lib/api";
import { hoyISO, monto } from "@/lib/format";
import { MovimientoFila } from "./MovimientoFila";
import { Esqueleto, Lista, Seccion, Vacio } from "./ui";

async function todos(path: string) {
  const out: Movimiento[] = [];
  for (let offset = 0; ; offset += 500) {
    const pagina = await api.get<Movimiento[]>(`${path}&limit=500&offset=${offset}`);
    out.push(...pagina);
    if (pagina.length < 500) return out;
  }
}
export function GastosHoy() {
  const [dia, setDia] = useState(hoyISO);
  useEffect(() => {
    const t = window.setInterval(() => setDia(hoyISO()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const { data, error } = useSWR(`/movimientos?estado=confirmado&tipo=gasto&desde=${dia}&hasta=${dia}`, todos);
  return (
    <Seccion titulo="Hoy" extra={<span className="text-sm text-muted">{dia.slice(8)}/{dia.slice(5, 7)}</span>}>
      {error ? <p className="text-sm text-danger">No pude cargar los gastos de hoy. Reintentá cuando vuelva la conexión.</p> : !data ? <Esqueleto className="h-24 rounded-2xl" /> : data.length ? <>
        <div className="flex flex-wrap gap-3 text-sm font-bold">
          {(["ARS", "USD"] as const).map(moneda => {
            const gastos = data.filter(m => m.moneda === moneda);
            return gastos.length ? <span key={moneda}>Total anotado: <span className="num">{monto(gastos.reduce((a, m) => a + Number(m.monto), 0), moneda)}</span></span> : null;
          })}
        </div>
        <Lista>{data.map(m => <MovimientoFila key={m.id} mov={m} />)}</Lista>
        <p className="text-xs text-muted">Tocá un gasto para corregirlo o borrarlo. Las compras en cuotas muestran acá el total de la compra.</p>
      </> : <Vacio titulo="Todavía no anotaste gastos hoy">Cada gasto que guardes con fecha de hoy aparece acá.</Vacio>}
      <Link href="/movimientos" className="text-sm font-bold text-accent">Ver otros días</Link>
    </Seccion>
  );
}
