import { formatarDataHora, formatarMoeda } from "@/lib/formatos";

// Recibo não fiscal para impressora térmica de 80 mm.
// Fica escondido na tela e só aparece na impressão (ver .recibo-impressao em globals.css).
// O recibo de troca sai sem valores, para presente.

export type DadosRecibo = {
  loja: { nome: string; documento?: string | null; telefone?: string | null; endereco?: string | null };
  numero: number;
  data: string;
  itens: { descricao: string; quantidade: number; preco_unitario: number; desconto: number; total: number; presente: boolean }[];
  subtotal: number;
  desconto: number;
  total: number;
  pagamentos: { nome: string; valor: number; parcelas: number }[];
  troco: number;
  cliente?: string | null;
  vendedor?: string | null;
  // QR Code (SVG gerado no servidor) com o link do recibo digital (M5).
  qr?: string | null;
};

// QR Code do recibo digital, no pé do recibo impresso.
function QrRecibo({ svg }: { svg?: string | null }) {
  if (!svg) return null;
  return (
    <div className="mt-2 text-center">
      {/* SVG gerado pelo servidor a partir do link do recibo; não vem de texto digitado. */}
      <div className="mx-auto w-[26mm] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="mt-1">Recibo digital: aponte a câmera</p>
    </div>
  );
}

export function Recibo({ dados, troca }: { dados: DadosRecibo; troca?: boolean }) {
  const itens = troca ? dados.itens.filter((i) => i.presente) : dados.itens;
  return (
    <div className="recibo-impressao font-mono text-[11px] leading-tight text-black">
      <p className="text-center text-[13px] font-bold">{dados.loja.nome}</p>
      {dados.loja.documento && <p className="text-center">{dados.loja.documento}</p>}
      {dados.loja.endereco && <p className="text-center">{dados.loja.endereco}</p>}
      {dados.loja.telefone && <p className="text-center">{dados.loja.telefone}</p>}
      <p className="mt-2 text-center font-bold">{troca ? "RECIBO DE TROCA" : "RECIBO DE VENDA"}</p>
      <p className="text-center">Não é documento fiscal</p>
      <p className="mt-1">
        Venda {String(dados.numero).padStart(6, "0")} · {formatarDataHora(dados.data)}
      </p>
      {dados.cliente && <p>Cliente: {dados.cliente}</p>}
      {dados.vendedor && <p>Vendedor: {dados.vendedor}</p>}
      <hr className="my-1 border-dashed border-black" />
      {itens.map((i, n) => (
        <div key={n} className="mb-1">
          <p>{i.descricao}</p>
          {troca ? (
            <p>Qtd. {i.quantidade}</p>
          ) : (
            <p className="flex justify-between">
              <span>
                {i.quantidade} × {formatarMoeda(i.preco_unitario)}
                {i.desconto > 0 && ` − ${formatarMoeda(i.desconto)}`}
              </span>
              <span>{formatarMoeda(i.total)}</span>
            </p>
          )}
        </div>
      ))}
      <hr className="my-1 border-dashed border-black" />
      {troca ? (
        <>
          <p className="mt-2 text-center">Apresente este recibo para trocar.</p>
          <QrRecibo svg={dados.qr} />
        </>
      ) : (
        <>
          <p className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatarMoeda(dados.subtotal)}</span>
          </p>
          {dados.desconto > 0 && (
            <p className="flex justify-between">
              <span>Desconto</span>
              <span>− {formatarMoeda(dados.desconto)}</span>
            </p>
          )}
          <p className="flex justify-between text-[13px] font-bold">
            <span>Total</span>
            <span>{formatarMoeda(dados.total)}</span>
          </p>
          {dados.pagamentos.map((p, n) => (
            <p key={n} className="flex justify-between">
              <span>
                {p.nome}
                {p.parcelas > 1 && ` em ${p.parcelas}x`}
              </span>
              <span>{formatarMoeda(p.valor)}</span>
            </p>
          ))}
          {dados.troco > 0 && (
            <p className="flex justify-between">
              <span>Troco</span>
              <span>{formatarMoeda(dados.troco)}</span>
            </p>
          )}
          <p className="mt-2 text-center">Obrigado pela preferência!</p>
          <QrRecibo svg={dados.qr} />
        </>
      )}
    </div>
  );
}

// Comprovante de devolução (M9), também para 80 mm.
export type DadosComprovante = {
  loja: DadosRecibo["loja"];
  venda: number;
  data: string;
  itens: { descricao: string; quantidade: number; estado: "lacrado" | "defeito"; valor: number }[];
  valor: number;
  fiado: number;
  credito: number;
  reembolso: number;
  formaReembolso?: string | null;
  saldoCredito?: number | null;
  cliente?: string | null;
  qr?: string | null;
};

export function ComprovanteDevolucao({ dados }: { dados: DadosComprovante }) {
  return (
    <div className="recibo-impressao font-mono text-[11px] leading-tight text-black">
      <p className="text-center text-[13px] font-bold">{dados.loja.nome}</p>
      {dados.loja.documento && <p className="text-center">{dados.loja.documento}</p>}
      <p className="mt-2 text-center font-bold">COMPROVANTE DE DEVOLUÇÃO</p>
      <p className="text-center">Não é documento fiscal</p>
      <p className="mt-1">
        Venda {String(dados.venda).padStart(6, "0")} · {formatarDataHora(dados.data)}
      </p>
      {dados.cliente && <p>Cliente: {dados.cliente}</p>}
      <hr className="my-1 border-dashed border-black" />
      {dados.itens.map((i, n) => (
        <div key={n} className="mb-1">
          <p>{i.descricao}</p>
          <p className="flex justify-between">
            <span>
              {i.quantidade} un · {i.estado === "lacrado" ? "lacrado" : "com defeito"}
            </span>
            <span>{formatarMoeda(i.valor)}</span>
          </p>
        </div>
      ))}
      <hr className="my-1 border-dashed border-black" />
      <p className="flex justify-between text-[13px] font-bold">
        <span>Total devolvido</span>
        <span>{formatarMoeda(dados.valor)}</span>
      </p>
      {dados.fiado > 0 && (
        <p className="flex justify-between">
          <span>Abatido do fiado</span>
          <span>{formatarMoeda(dados.fiado)}</span>
        </p>
      )}
      {dados.credito > 0 && (
        <p className="flex justify-between">
          <span>Crédito na loja</span>
          <span>{formatarMoeda(dados.credito)}</span>
        </p>
      )}
      {dados.reembolso > 0 && (
        <p className="flex justify-between">
          <span>Devolvido em {dados.formaReembolso ?? "dinheiro"}</span>
          <span>{formatarMoeda(dados.reembolso)}</span>
        </p>
      )}
      {dados.saldoCredito !== undefined && dados.saldoCredito !== null && dados.credito > 0 && (
        <p className="mt-1">Saldo de crédito: {formatarMoeda(dados.saldoCredito)}</p>
      )}
      <p className="mt-2 text-center">Guarde este comprovante.</p>
      <QrRecibo svg={dados.qr} />
    </div>
  );
}
