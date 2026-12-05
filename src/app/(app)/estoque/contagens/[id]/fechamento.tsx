"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { MensagemFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarMoeda } from "@/lib/formatos";
import { cancelarContagem, fecharContagem, type ResultadoFechamento } from "../../actions";

export function FechamentoContagem({ contagem, inicial }: { contagem: string; inicial: boolean }) {
  const [previa, setPrevia] = useState<ResultadoFechamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, iniciar] = useTransition();

  const verPrevia = () =>
    iniciar(async () => {
      const r = await fecharContagem(contagem, false);
      setErro(r.erro ?? null);
      setPrevia(r.resultado ?? null);
    });
  const confirmar = () =>
    iniciar(async () => {
      const r = await fecharContagem(contagem, true);
      setErro(r.erro ?? null);
      if (r.resultado) setPrevia(null);
    });
  const cancelar = () =>
    iniciar(async () => {
      const r = await cancelarContagem(contagem);
      if (r?.erro) setErro(r.erro);
    });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-heading text-base">Fechar contagem</CardTitle>
        <CardDescription>
          {inicial
            ? "Os produtos bipados ficam com o saldo contado. Os outros não mudam."
            : "Produto do filtro que não foi bipado conta como zero. Cada diferença vira um ajuste, com valor no DRE."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!previa ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={verPrevia} disabled={carregando}>
              {carregando && <Loader2 className="animate-spin" aria-hidden />}
              Ver diferenças
            </Button>
            <Button variant="ghost" onClick={cancelar} disabled={carregando}>
              Cancelar contagem
            </Button>
          </div>
        ) : (
          <>
            {previa.nao_lidos > 0 && !inicial && (
              <p className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                {previa.nao_lidos} {previa.nao_lidos === 1 ? "produto não foi bipado e vai" : "produtos não foram bipados e vão"} ficar com zero.
              </p>
            )}
            <dl className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Produtos bipados</dt>
                <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{previa.lidos}</dd>
              </div>
              <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">{inicial ? "Produtos a gravar" : "Com diferença"}</dt>
                <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{previa.itens.length}</dd>
              </div>
              {!inicial && (
                <>
                  <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                    <dt className="text-xs font-medium text-muted-foreground">Faltas ao custo</dt>
                    <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{formatarMoeda(previa.valor_falta)}</dd>
                  </div>
                  <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                    <dt className="text-xs font-medium text-muted-foreground">Sobras ao custo</dt>
                    <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{formatarMoeda(previa.valor_sobra)}</dd>
                  </div>
                </>
              )}
            </dl>
            {previa.sem_custo > 0 && (
              <p className="text-sm text-muted-foreground">
                {previa.sem_custo} {previa.sem_custo === 1 ? "diferença está" : "diferenças estão"} sem custo e fora do valor.
              </p>
            )}
            {previa.itens.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Sistema</TableHead>
                    <TableHead className="text-right">Contado</TableHead>
                    <TableHead className="text-right">Diferença</TableHead>
                    {!inicial && <TableHead className="text-right">Valor</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previa.itens.slice(0, 300).map((i) => (
                    <TableRow key={i.variacao_id}>
                      <TableCell>
                        {i.produto} · {i.variacao}
                        {!i.lido && <p className="text-xs text-muted-foreground">Não bipado</p>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{i.sistema}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.contado}</TableCell>
                      <TableCell className={i.diferenca < 0 ? "text-right text-destructive tabular-nums" : "text-right tabular-nums"}>
                        {i.diferenca > 0 ? `+${i.diferenca}` : i.diferenca}
                      </TableCell>
                      {!inicial && <TableCell className="text-right tabular-nums">{i.valor === null ? "sem custo" : formatarMoeda(i.valor)}</TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={confirmar} disabled={carregando}>
                {carregando && <Loader2 className="animate-spin" aria-hidden />}
                Confirmar e fechar
              </Button>
              <Button variant="outline" onClick={() => setPrevia(null)} disabled={carregando}>
                Voltar a bipar
              </Button>
            </div>
          </>
        )}
        <MensagemFormulario estado={erro ? { erro } : undefined} />
      </CardContent>
    </Card>
  );
}
