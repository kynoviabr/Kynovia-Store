"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { X } from "lucide-react";
import { EnvioFoto } from "@/components/envio-foto";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { descreverVariacao, MOTIVOS_PERDA, type Local, type VariacaoEncontrada } from "@/lib/estoque";
import { registrarPerda } from "../../actions";
import { SeletorVariacao } from "../../componentes";

export function FormularioPerda({ id, tenantId, locais, podeEscolherLocal }: { id: string; tenantId: string; locais: Local[]; podeEscolherLocal: boolean }) {
  const [estado, acao] = useActionState(registrarPerda, {} as EstadoFormulario);
  const [variacao, setVariacao] = useState<VariacaoEncontrada | null>(null);
  const [perda, setPerda] = useState({
    local_id: (podeEscolherLocal ? locais.find((l) => l.padrao) : locais.find((l) => l.vende))?.id ?? locais[0]?.id ?? "",
    quantidade: "1",
    motivo: "",
    observacao: "",
    foto_path: "",
  });
  const erros = estado.campos ?? {};
  const dados = JSON.stringify({ id, variacao_id: variacao?.id ?? "", ...perda });

  return (
    <form action={acao} className="space-y-6" noValidate>
      <input type="hidden" name="dados" value={dados} />
      <Card className="shadow-card">
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            {variacao ? (
              <Campo id="produto" rotulo="Produto" obrigatorio>
                <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                  <span>
                    <span className="block font-medium">{descreverVariacao(variacao)}</span>
                    <span className="block text-xs text-muted-foreground">{variacao.ean ?? variacao.codigo}</span>
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setVariacao(null)}>
                    <X aria-hidden />
                    Trocar
                  </Button>
                </div>
              </Campo>
            ) : (
              <SeletorVariacao rotulo="Produto *" aoEscolher={setVariacao} autoFocus erro={erros.variacao} />
            )}
          </div>
          {podeEscolherLocal && locais.length > 1 && (
            <Campo id="local" rotulo="Local" obrigatorio>
              <Select value={perda.local_id} onValueChange={(v) => setPerda((p) => ({ ...p, local_id: v }))}>
                <SelectTrigger id="local" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {locais.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
          )}
          <CampoTexto
            id="quantidade"
            rotulo="Quantidade"
            obrigatorio
            inputMode="numeric"
            value={perda.quantidade}
            onChange={(e) => setPerda((p) => ({ ...p, quantidade: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
            erro={erros.quantidade}
          />
          <Campo id="motivo" rotulo="Motivo" obrigatorio erro={erros.motivo}>
            <Select value={perda.motivo} onValueChange={(v) => setPerda((p) => ({ ...p, motivo: v }))}>
              <SelectTrigger id="motivo" className="h-9 w-full" aria-invalid={Boolean(erros.motivo) || undefined}>
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MOTIVOS_PERDA).map(([c, n]) => (
                  <SelectItem key={c} value={c}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <div className="sm:col-span-2">
            <Campo
              id="observacao"
              rotulo="O que aconteceu"
              obrigatorio={perda.motivo === "outro"}
              erro={erros.observacao}
              ajuda={perda.motivo === "outro" ? undefined : "Opcional. Até 300 caracteres."}
            >
              <Textarea
                id="observacao"
                maxLength={300}
                rows={3}
                value={perda.observacao}
                onChange={(e) => setPerda((p) => ({ ...p, observacao: e.target.value }))}
                aria-invalid={Boolean(erros.observacao) || undefined}
              />
            </Campo>
          </div>
          <div className="sm:col-span-2">
            <EnvioFoto
              bucket="perdas"
              pasta={`${tenantId}/perda/${id}`}
              descricao="Foto da perda"
              caminho={perda.foto_path}
              urlInicial={null}
              aoEnviar={(caminho) => setPerda((p) => ({ ...p, foto_path: caminho }))}
            />
          </div>
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">A perda fica pendente. O estoque só baixa quando o dono ou o gerente aprovar.</p>
      <MensagemFormulario estado={estado} />
      <div className="flex justify-end gap-2">
        <Button asChild variant="ghost">
          <Link href="/estoque/perdas">Cancelar</Link>
        </Button>
        <BotaoEnviar>Registrar perda</BotaoEnviar>
      </div>
    </form>
  );
}
