// Gráfico de barras horizontais dos relatórios (M8). Componente próprio, sem biblioteca:
// barras finas, ponta arredondada, rótulo de valor na ponta e detalhe no "title" (mouse ou toque longo).
// A série de comparação (período anterior) é uma barra neutra, mais fina, logo abaixo.
// Para leitor de tela, uma tabela equivalente fica escondida da vista.

export type BarraGrafico = {
  rotulo: string;
  detalhe?: string;
  valor: number;
  texto: string;
  comparacao?: number | null;
  textoComparacao?: string;
};

export function GraficoBarras({
  titulo,
  barras,
  legenda,
  vazio = "Nada para mostrar neste período.",
}: {
  titulo: string;
  barras: BarraGrafico[];
  legenda?: { principal: string; comparacao?: string };
  vazio?: string;
}) {
  const maximo = Math.max(...barras.map((b) => Math.max(b.valor, b.comparacao ?? 0)), 0);
  const largura = (v: number) => (maximo > 0 ? `${Math.max((Math.max(v, 0) / maximo) * 100, v > 0 ? 1 : 0)}%` : "0%");
  const comComparacao = barras.some((b) => b.comparacao !== undefined && b.comparacao !== null);

  return (
    <figure className="space-y-4 rounded-xl border bg-card px-5 py-4 shadow-card break-inside-avoid print:shadow-none">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-heading text-sm font-semibold tracking-tight">{titulo}</span>
        {legenda && comComparacao && (
          <span className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-primary" />
              {legenda.principal}
            </span>
            {legenda.comparacao && (
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-muted-foreground/35" />
                {legenda.comparacao}
              </span>
            )}
          </span>
        )}
      </figcaption>
      {!barras.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{vazio}</p>
      ) : (
        <ol className="-mx-2 space-y-0.5" aria-hidden>
          {barras.map((b, i) => (
            <li
              key={`${b.rotulo}-${i}`}
              className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-subtle sm:grid-cols-[minmax(0,16rem)_1fr]"
              title={[b.rotulo, b.detalhe, b.texto, b.textoComparacao].filter(Boolean).join(" · ")}
            >
              <span className="min-w-0 truncate text-[13px] text-foreground/85" title={b.rotulo}>
                {b.rotulo}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <span className="h-3 rounded-full bg-primary print:[print-color-adjust:exact]" style={{ width: largura(b.valor) }} />
                  <span className="shrink-0 text-xs font-medium tabular-nums">{b.texto}</span>
                </span>
                {comComparacao && (
                  <span className="flex items-center gap-2">
                    <span
                      className="h-1.5 rounded-full bg-muted-foreground/35 print:[print-color-adjust:exact]"
                      style={{ width: largura(b.comparacao ?? 0) }}
                    />
                    {b.textoComparacao && <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{b.textoComparacao}</span>}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      {barras.length > 0 && (
        <table className="sr-only">
          <caption>{titulo}</caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">{legenda?.principal ?? "Valor"}</th>
              {comComparacao && <th scope="col">{legenda?.comparacao ?? "Comparação"}</th>}
            </tr>
          </thead>
          <tbody>
            {barras.map((b, i) => (
              <tr key={i}>
                <th scope="row">{b.rotulo}</th>
                <td>{b.texto}</td>
                {comComparacao && <td>{b.textoComparacao ?? "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

export function Numeros({ itens }: { itens: { rotulo: string; valor: string; nota?: string; alerta?: boolean }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
      {itens.map((n) => (
        <div key={n.rotulo} className="cartao-elevavel flex flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 shadow-card break-inside-avoid print:shadow-none">
          <p className="text-xs font-medium text-muted-foreground">{n.rotulo}</p>
          <p
            className={`font-heading text-[22px] leading-tight font-medium tracking-tight tabular-nums sm:text-[24px] ${n.alerta ? "text-warning" : ""}`}
          >
            {n.valor}
          </p>
          {n.nota && <p className="-mt-0.5 text-xs text-muted-foreground tabular-nums">{n.nota}</p>}
        </div>
      ))}
    </div>
  );
}
