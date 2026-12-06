import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/AuthContext";
import {
  claveDeTareas,
  type Celda,
  type EnVivo,
  type Otro,
} from "./planDelDia";

export type { EnVivo } from "./planDelDia";

// EL PLAN DEL DÍA EN VIVO (Felipe, 06-12-2026, doc 10 §23; migración 236)
//
// «Lo que vaya escribiendo Camila lo puedo ir viendo yo en tiempo real y
// lo que vaya escribiendo yo lo puede ver ella para que no nos pisemos.
// Algo así como funciona el Google Sheet.» Eligió «al instante».
//
// Un canal PRIVADO de Supabase Realtime por empresa y día
// («plan-del-dia:<empresa>:<día>»; la 236 deja entrar solo a la misma
// empresa). Por él viajan solo avisos pasajeros:
//   · presence: quién mira el día y en qué casilla está escribiendo;
//   · «tecleo»: lo que va escribiendo, letra por letra;
//   · «guardado»: ya se guardó en el motor → los demás releen lo guardado.
// NADA se guarda por el canal: guardar sigue yendo al motor con su permiso.
// Una casilla donde otro está escribiendo se ve con su nombre y no se
// puede tocar hasta que salga: así no se pisan.

interface Presencia {
  nombre: string;
  foco: Celda | null;
}

/** El primer nombre: «Camila» y no «Camila Andrea Pérez». */
const primerNombre = (n: string | null | undefined) =>
  (n ?? "").trim().split(/\s+/)[0] || "Alguien";

/** Cada pestaña es alguien distinto (la misma persona en dos pestañas
 *  también se ve, como en una planilla). */
const PESTANA = Math.random().toString(36).slice(2, 10);

const ESPERA_TECLEO_MS = 120;
const SOLTAR_MS = 4000;

export function usePlanEnVivo(dia: string): EnVivo | undefined {
  const { user, userName, company } = useAuth();
  const qc = useQueryClient();
  const canal = useRef<RealtimeChannel | null>(null);
  const yo = useRef<Presencia>({ nombre: primerNombre(userName), foco: null });
  const ocupadasAhora = useRef<Record<Celda, Otro>>({});
  const pendientes = useRef<Record<Celda, string>>({});
  const reloj = useRef<number>();
  const [ocupadas, setOcupadas] = useState<Record<Celda, Otro>>({});
  const [textos, setTextos] = useState<Record<Celda, string>>({});
  const [presentes, setPresentes] = useState<string[]>([]);
  const empresa = company?.id;
  const sesion = user?.id;

  useEffect(() => {
    yo.current = { ...yo.current, nombre: primerNombre(userName) };
  }, [userName]);

  useEffect(() => {
    if (!empresa || !sesion || !dia) return;
    const miClave = `${sesion}:${PESTANA}`;
    let vivo = true;
    const soltar = (cual: (k: Celda) => boolean) =>
      setTextos((t) =>
        Object.fromEntries(Object.entries(t).filter(([k]) => !cual(k))),
      );
    const c = supabase.channel(`plan-del-dia:${String(empresa)}:${dia}`, {
      config: {
        private: true,
        presence: { key: miClave },
        broadcast: { self: false },
      },
    });

    c.on("presence", { event: "sync" }, () => {
      const estado = c.presenceState<Presencia>();
      const nuevas: Record<Celda, Otro> = {};
      const nombres: string[] = [];
      for (const [clave, metas] of Object.entries(estado)) {
        if (clave === miClave) continue;
        const m = metas[metas.length - 1];
        if (!m) continue;
        nombres.push(m.nombre);
        if (m.foco) nuevas[m.foco] = { nombre: m.nombre };
      }
      setOcupadas(nuevas);
      setPresentes(nombres);
      // Quien se fue sin guardar (cerró la pestaña a medio escribir): a
      // los pocos segundos se suelta lo suyo y vuelve lo guardado.
      window.setTimeout(() => {
        if (!vivo) return;
        void qc
          .invalidateQueries({ queryKey: claveDeTareas(dia) })
          .then(() => soltar((k) => !ocupadasAhora.current[k]));
      }, SOLTAR_MS);
      ocupadasAhora.current = nuevas;
    });

    c.on("broadcast", { event: "tecleo" }, ({ payload }) => {
      const p = payload as { celda: Celda; texto: string };
      setTextos((t) => ({ ...t, [p.celda]: p.texto }));
    });

    // «Ya guardé»: se relee lo guardado y se suelta lo tecleado de esas
    // casillas («7» suelta «7:AM» y «7:PM»; «notas», las notas).
    c.on("broadcast", { event: "guardado" }, ({ payload }) => {
      const p = payload as { celda: Celda };
      void qc
        .invalidateQueries({ queryKey: claveDeTareas(dia) })
        .then(() =>
          soltar((k) => k === p.celda || k.startsWith(`${p.celda}:`)),
        );
    });

    void (async () => {
      // El canal privado necesita la sesión: se la pasamos antes de entrar.
      const { data } = await supabase.auth.getSession();
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (!vivo) return;
      c.subscribe((estado) => {
        if (estado === "SUBSCRIBED") void c.track(yo.current);
      });
      canal.current = c;
    })();

    return () => {
      vivo = false;
      window.clearTimeout(reloj.current);
      canal.current = null;
      setOcupadas({});
      setTextos({});
      setPresentes([]);
      void supabase.removeChannel(c);
    };
  }, [empresa, sesion, dia, qc]);

  return useMemo<EnVivo | undefined>(() => {
    if (!empresa || !sesion) return undefined;
    const enviarTecleos = () => {
      const c = canal.current;
      const lote = pendientes.current;
      pendientes.current = {};
      if (!c) return;
      for (const [celda, texto] of Object.entries(lote))
        void c.send({
          type: "broadcast",
          event: "tecleo",
          payload: { celda, texto },
        });
    };
    return {
      ocupadas,
      textos,
      presentes,
      enfocar: (celda) => {
        if (yo.current.foco === celda) return;
        yo.current = { ...yo.current, foco: celda };
        void canal.current?.track(yo.current);
      },
      teclear: (celda, texto) => {
        pendientes.current[celda] = texto;
        window.clearTimeout(reloj.current);
        reloj.current = window.setTimeout(enviarTecleos, ESPERA_TECLEO_MS);
      },
      guardado: (celda) => {
        window.clearTimeout(reloj.current);
        enviarTecleos();
        void canal.current?.send({
          type: "broadcast",
          event: "guardado",
          payload: { celda },
        });
      },
    };
  }, [empresa, sesion, ocupadas, textos, presentes]);
}
