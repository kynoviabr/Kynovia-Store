"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Loader2, RotateCcw, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NOME_APP_GESTOR } from "@/lib/gestor";
import { contraste, estiloMarca, montarMarca } from "@/lib/marca";
import { salvarCoresLoja } from "./actions";

const HEX = /^#[0-9a-f]{6}$/i;

// Cores do app do gestor, com a prévia da barra do app. O logo vem dos dados da loja.
export function CoresApp({ nome, logoPath, cor, destaque }: { nome: string; logoPath: string | null; cor: string | null; destaque: string | null }) {
  const padrao = montarMarca(null);
  const [valores, setValores] = useState({ cor: cor ?? padrao.cor, destaque: destaque ?? padrao.destaque });
  const [erros, setErros] = useState<{ cor?: string; destaque?: string }>({});
  const [salvando, iniciar] = useTransition();
  const marca = montarMarca({
    nome,
    logo_path: logoPath,
    cor_marca: HEX.test(valores.cor) ? valores.cor.toLowerCase() : null,
    cor_destaque: HEX.test(valores.destaque) ? valores.destaque.toLowerCase() : null,
  });
  const leitura = HEX.test(valores.cor) && HEX.test(valores.destaque) ? contraste(valores.cor, valores.destaque) : 21;

  function salvar(cor: string, destaque: string) {
    const e = {
      cor: cor && !HEX.test(cor) ? "Use o formato #RRGGBB, por exemplo #0b3d24." : undefined,
      destaque: destaque && !HEX.test(destaque) ? "Use o formato #RRGGBB, por exemplo #d4af37." : undefined,
    };
    setErros(e);
    if (e.cor || e.destaque) return;
    iniciar(async () => {
      const r = await salvarCoresLoja(cor, destaque).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) toast.error(r.erro);
      else toast.success(cor ? "Cores salvas. O sistema e o app do gestor já usam as novas cores." : "A loja voltou às cores da Kynovia.");
    });
  }

  const campo = (chave: "cor" | "destaque", rotulo: string, ajuda: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`cor-${chave}`}>{rotulo}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${rotulo}: escolher na paleta`}
          value={HEX.test(valores[chave]) ? valores[chave] : "#000000"}
          onChange={(e) => setValores({ ...valores, [chave]: e.target.value })}
          className="h-9 w-12 cursor-pointer rounded-md border bg-card p-1"
        />
        <Input
          id={`cor-${chave}`}
          value={valores[chave]}
          onChange={(e) => setValores({ ...valores, [chave]: e.target.value.trim() })}
          maxLength={7}
          className="w-32 font-mono"
          aria-invalid={Boolean(erros[chave])}
          aria-describedby={`cor-${chave}-ajuda`}
        />
      </div>
      <p id={`cor-${chave}-ajuda`} className={`text-xs ${erros[chave] ? "text-destructive" : "text-muted-foreground"}`}>
        {erros[chave] ?? ajuda}
      </p>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {campo("cor", "Cor principal", "Botões, links e a barra lateral.")}
        {campo("destaque", "Cor de destaque", "Item ativo do menu e detalhes.")}
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium">Prévia da barra do app</p>
        <div style={estiloMarca(marca)} className="overflow-hidden rounded-xl border">
          <div className="flex items-center gap-3 border-b-2 border-marca-destaque bg-primary px-4 py-3 text-primary-foreground">
            {marca.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={marca.logoUrl} alt="" className="size-10 rounded-full object-cover ring-2 ring-marca-destaque" />
            ) : (
              <span className="flex size-10 items-center justify-center rounded-full ring-2 ring-marca-destaque">
                <Store className="size-5" aria-hidden />
              </span>
            )}
            <div className="leading-tight">
              <p className="text-xs text-marca-destaque">{NOME_APP_GESTOR}</p>
              <p className="font-medium">{nome}</p>
            </div>
          </div>
          <div className="flex gap-2 bg-background p-3">
            <span className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Botão</span>
            <span className="rounded-md px-3 py-1.5 text-sm font-medium text-primary">Link</span>
          </div>
        </div>
        {!marca.logoUrl && <p className="text-xs text-muted-foreground">Envie o logo nos dados da loja, acima, para ele aparecer no app.</p>}
        {leitura < 3 && (
          <p role="status" className="flex items-center gap-1.5 text-xs text-warning">
            <AlertTriangle className="size-3.5" aria-hidden />
            As duas cores são parecidas: o destaque fica difícil de ver sobre a cor principal.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => salvar(valores.cor.toLowerCase(), valores.destaque.toLowerCase())} disabled={salvando}>
          {salvando && <Loader2 className="animate-spin" aria-hidden />}
          Salvar cores
        </Button>
        {cor && (
          <Button
            variant="ghost"
            disabled={salvando}
            onClick={() => {
              setValores({ cor: padrao.cor, destaque: padrao.destaque });
              salvar("", "");
            }}
          >
            <RotateCcw aria-hidden />
            Voltar às cores da Kynovia
          </Button>
        )}
      </div>
    </div>
  );
}
