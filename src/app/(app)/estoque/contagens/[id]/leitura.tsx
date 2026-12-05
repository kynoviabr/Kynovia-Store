"use client";

import { useState } from "react";
import { CheckCircle2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { descreverVariacao } from "@/lib/estoque";
import { registrarLeitura, type Leitura } from "../../actions";
import { SeletorVariacao } from "../../componentes";

type Contado = { variacao_id: string; descricao: string; contado: number };

// Tela de leitura: o campo fica sempre pronto para o próximo código.
export function LeituraContagem({ contagem, iniciais }: { contagem: string; iniciais: Contado[] }) {
  const [contados, setContados] = useState<Contado[]>(iniciais);
  const [porLeitura, setPorLeitura] = useState("1");
  const [ultima, setUltima] = useState<{ leitura: Leitura; quantidade: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [desfazendo, setDesfazendo] = useState(false);

  function aplicar(leitura: Leitura) {
    setContados((lista) => {
      const item = { variacao_id: leitura.variacao_id, descricao: descreverVariacao(leitura), contado: leitura.contado };
      const outros = lista.filter((c) => c.variacao_id !== leitura.variacao_id);
      return leitura.contado > 0 ? [item, ...outros] : outros;
    });
  }

  async function ler(codigo: string | null, variacao: string | null) {
    const quantidade = Math.max(1, Number(porLeitura) || 1);
    const r = await registrarLeitura(contagem, codigo, variacao, quantidade);
    if (r.erro || !r.leitura) {
      setErro(r.erro ?? "Não foi possível registrar.");
      // Aviso sonoro curto para quem está bipando sem olhar a tela.
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        osc.frequency.value = 220;
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      } catch {}
      // Só cai na busca por nome quando o código não existe. Outros erros já dizem o motivo.
      return !r.naoEncontrado;
    }
    setErro(null);
    setUltima({ leitura: r.leitura, quantidade });
    aplicar(r.leitura);
    return true;
  }

  async function desfazer() {
    if (!ultima) return;
    setDesfazendo(true);
    const r = await registrarLeitura(contagem, null, ultima.leitura.variacao_id, -ultima.quantidade);
    setDesfazendo(false);
    if (r.leitura) {
      aplicar(r.leitura);
      setUltima(null);
    } else setErro(r.erro ?? "Não foi possível desfazer.");
  }

  const unidades = contados.reduce((s, c) => s + c.contado, 0);

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-heading text-base">Bipar produtos</CardTitle>
        <CardDescription>Cada leitura soma no produto. Se o código não for achado, busque pelo nome.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <SeletorVariacao
            id="leitura"
            rotulo="Código ou nome"
            autoFocus
            mostrarSaldo={false}
            aoEnter={(termo) => ler(termo, null)}
            aoEscolher={(v) => void ler(null, v.id)}
            erro={erro ?? undefined}
          />
          <div className="space-y-1.5">
            <Label htmlFor="por-leitura">Unidades por leitura</Label>
            <Input
              id="por-leitura"
              inputMode="numeric"
              className="h-9"
              value={porLeitura}
              onChange={(e) => setPorLeitura(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </div>
        </div>
        {ultima && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-success" aria-hidden />
              {descreverVariacao(ultima.leitura)}: {ultima.leitura.contado} {ultima.leitura.contado === 1 ? "contada" : "contadas"}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={desfazer} disabled={desfazendo}>
              <Undo2 aria-hidden />
              Desfazer
            </Button>
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          {contados.length} {contados.length === 1 ? "produto lido" : "produtos lidos"} · {unidades} {unidades === 1 ? "unidade" : "unidades"}
        </p>
        {contados.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="w-28 text-right">Contado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contados.map((c) => (
                <TableRow key={c.variacao_id}>
                  <TableCell>{c.descricao}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.contado}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
