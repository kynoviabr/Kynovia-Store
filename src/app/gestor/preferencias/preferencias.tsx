"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { AVISOS_GESTOR, type PreferenciasGestor } from "@/lib/gestor";
import { salvarPreferencias } from "../actions";
import { Cartao, Secao } from "../componentes";

// Cada aviso liga e desliga na hora. Se o servidor recusar, volta ao que era.
export function FormPreferencias({ inicial }: { inicial: PreferenciasGestor }) {
  const [prefs, setPrefs] = useState(inicial);
  const [salvando, iniciar] = useTransition();

  function mudar(chave: keyof PreferenciasGestor, valor: boolean) {
    const antes = prefs;
    setPrefs({ ...prefs, [chave]: valor });
    iniciar(async () => {
      const r = await salvarPreferencias({ [chave]: valor }).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) {
        setPrefs(antes);
        toast.error(r.erro);
      }
    });
  }

  return (
    <>
      <Secao titulo="Quais avisos receber">
        <Cartao className="p-0">
          <ul className="divide-y" aria-busy={salvando}>
            {AVISOS_GESTOR.map((a) => (
              <li key={a.chave}>
                <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                  <Checkbox className="mt-0.5" checked={prefs[a.chave]} onCheckedChange={(v) => mudar(a.chave, v === true)} disabled={salvando} />
                  <span className="text-sm">
                    <span className="block font-medium">{a.nome}</span>
                    <span className="block text-xs text-muted-foreground">Ex.: {a.exemplo}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Cartao>
      </Secao>
      <Secao titulo="Privacidade">
        <Cartao className="p-0">
          <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
            <Checkbox className="mt-0.5" checked={prefs.esconder_valores} onCheckedChange={(v) => mudar("esconder_valores", v === true)} disabled={salvando} />
            <span className="text-sm">
              <span className="block font-medium">Esconder valores na tela bloqueada</span>
              <span className="block text-xs text-muted-foreground">O aviso diz só &quot;Nova venda nº 42&quot;. Os valores aparecem dentro do app.</span>
            </span>
          </label>
        </Cartao>
      </Secao>
      <p className="text-xs text-muted-foreground">Para silenciar à noite, use o modo silencioso do celular.</p>
    </>
  );
}
