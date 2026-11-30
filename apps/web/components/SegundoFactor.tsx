"use client";
import { useState } from "react";
import useSWR from "swr";
import { api, ApiError } from "@/lib/api";
import { Boton, Campo, Mensaje, inputCls } from "./ui";

export function SegundoFactor() {
  const { data }=useSWR<{habilitada:boolean;disponible:boolean}>("/auth/2fa");
  const [actual,setActual]=useState("");const [codigo,setCodigo]=useState("");
  const [secreto,setSecreto]=useState("");const [uri,setUri]=useState("");
  const [rescates,setRescates]=useState<string[]>([]);const [error,setError]=useState("");const [ocupado,setOcupado]=useState(false);
  async function ejecutar(fn:()=>Promise<void>) {setError("");setOcupado(true);try{await fn()}catch(e){setError(e instanceof ApiError?e.message:"No pude conectar.")}finally{setOcupado(false)}}
  if(!data)return null;
  return <section className="flex flex-col gap-4 rounded-[24px] bg-surface p-6 shadow-soft">
    <h2 className="text-lg font-bold">Verificación en dos pasos</h2>
    {rescates.length?<><p className="text-sm">Guardá estos códigos en tu gestor de contraseñas. Cada uno sirve una vez si perdés el autenticador. No se vuelven a mostrar.</p><pre className="select-all rounded-xl bg-ground p-4 text-sm">{rescates.join("\n")}</pre><Boton onClick={()=>{const blob=new Blob([rescates.join("\n")],{type:"text/plain"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="gyrfinanzas-codigos-rescate.txt";a.click();URL.revokeObjectURL(url)}}>Descargar códigos de rescate</Boton><Boton variante="acento" onClick={()=>window.location.href="/entrar"}>Ya los guardé · iniciar sesión</Boton></>:<>
      <p className="text-sm text-muted">{data.habilitada?"Activada. Tu contraseña sola ya no alcanza para entrar.":"Sumá una app autenticadora, como Google Authenticator, Microsoft Authenticator o 1Password."}</p>
      {!data.disponible?<Mensaje>La configuración del servidor todavía está pendiente.</Mensaje>:<>
        <Campo label="Contraseña actual"><input className={inputCls} type="password" autoComplete="current-password" value={actual} onChange={e=>setActual(e.target.value)}/></Campo>
        {!data.habilitada&&!secreto?<Boton disabled={ocupado||!actual} onClick={()=>ejecutar(async()=>{const r=await api.post<{secreto:string;uri:string}>("/auth/2fa/preparar",{actual});setSecreto(r.secreto);setUri(r.uri);setActual("")})}>Configurar autenticador</Boton>:<>
          {secreto&&<><p className="text-sm">Agregá una cuenta en tu autenticador con esta clave, tipo <b>basado en tiempo</b>:</p><code className="break-all select-all rounded-xl bg-ground p-3 text-sm">{secreto}</code><a href={uri} className="text-sm font-bold text-accent">Abrir en el autenticador</a></>}
          <Campo label="Código del autenticador o de rescate"><input className={inputCls} autoComplete="one-time-code" value={codigo} onChange={e=>setCodigo(e.target.value)}/></Campo>
          <Boton variante={data.habilitada?"linea":"acento"} disabled={ocupado||!codigo||(data.habilitada&&!actual)} onClick={()=>ejecutar(async()=>{if(data.habilitada){await api.post("/auth/2fa/desactivar",{actual,codigo});window.location.href="/entrar"}else{const r=await api.post<{codigos_rescate:string[]}>("/auth/2fa/confirmar",{codigo});setRescates(r.codigos_rescate);setSecreto("");setUri("");setCodigo("")}})}>{data.habilitada?"Desactivar y cerrar sesiones":"Activar y generar códigos de rescate"}</Boton>
        </>}
      </>}
      <p className="text-xs text-muted">Activar o desactivar esta protección cierra todas tus sesiones. Los códigos de rescate son privados.</p>
    </>}
    {error&&<Mensaje tono="error">{error}</Mensaje>}
  </section>;
}
