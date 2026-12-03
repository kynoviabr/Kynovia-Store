import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// Erros por linha de uma planilha. Mostra até 100; o resto vai no CSV de erros.
export function TabelaErros({ erros }: { erros: { linha: number; mensagem: string }[] }) {
  const visiveis = erros.slice(0, 100);
  return (
    <div className="space-y-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">Linha</TableHead>
            <TableHead>Motivo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiveis.map((e) => (
            <TableRow key={e.linha}>
              <TableCell className="font-mono">{e.linha}</TableCell>
              <TableCell>{e.mensagem}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {erros.length > visiveis.length && (
        <p className="text-xs text-muted-foreground">Mostrando 100 de {erros.length}. Baixe a planilha para ver todas.</p>
      )}
    </div>
  );
}
