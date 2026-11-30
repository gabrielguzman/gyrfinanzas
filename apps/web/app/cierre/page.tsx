"use client";

import { useState } from "react";
import useSWR from "swr";
import { type Resumen } from "@/lib/api";
import { hoyISO, monto, nombrePeriodo } from "@/lib/format";
import { CategoriasBarras } from "@/components/Graficos";
import { Esqueleto, Seccion, Titulo, Vacio, inputCls } from "@/components/ui";

export default function CierrePage() {
  const actual = hoyISO().slice(0, 7);
  const [mes, setMes] = useState(actual);
  const valido = /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && Number(mes.slice(0,4)) >= 1900;
  const { data: r, error } = useSWR<Resumen>(valido ? `/resumen?mes=${mes}` : null);
  return <div className="flex flex-col gap-7">
    <Titulo>Cierre mensual</Titulo>
    <p className="text-sm text-muted">Un repaso de lo que anotaste. No hace falta cuadrar saldos con el banco.</p>
    <label className="flex max-w-xs flex-col gap-2 text-sm font-bold">Mes a revisar
      <input aria-label="Mes a revisar" type="month" min="1900-01" max={actual} value={mes} onChange={e => setMes(e.target.value)} className={inputCls} />
    </label>
    {!valido ? <p>Elegí un mes válido.</p> : error ? <p>No pude cargar el cierre. Volvé a intentar.</p> : !r ? <Esqueleto className="h-56 rounded-2xl" /> : <>
      <section className="rounded-[28px] bg-slab p-6 text-slab-ink">
        <p className="text-sm text-slab-muted">{nombrePeriodo(mes)} · pesos{mes === actual ? " · en curso" : ""}</p>
        <p className="mt-3 text-sm font-semibold">Gastos anotados</p>
        <p className="display num text-4xl font-bold">{monto(r.gastos)}</p>
        <p className="mt-4 text-sm text-slab-muted">Ingresos anotados: <b className="num text-slab-ink">{monto(r.ingresos)}</b></p>
      </section>
      <Seccion titulo="Pagos de deudas y tarjetas">
        <p className="display num text-3xl font-bold">{monto(r.pagos_deudas)}</p>
        <p className="text-sm text-muted">Es un dato informativo: no lo sumamos otra vez a los gastos. Incluye pagos de préstamos, deudas a personas y transferencias a tarjetas.</p>
      </Seccion>
      <Seccion titulo="En qué gastaste">
        {r.por_categoria.length ? <div className="rounded-[22px] bg-surface p-5"><CategoriasBarras items={r.por_categoria} total={Number(r.gastos)} /></div> : <Vacio titulo="Sin gastos anotados">No hay gastos para este mes.</Vacio>}
      </Seccion>
      <p className="text-xs text-muted">Este cierre muestra pesos. Las compras en cuotas cuentan por la cuota de cada mes; pagar la tarjeta no vuelve a contarlas. Podés seguir agregando o corrigiendo gastos de meses anteriores.</p>
    </>}
  </div>;
}
