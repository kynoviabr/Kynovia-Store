"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { CheckCircle2, CircleDashed, ClipboardList, FileSpreadsheet, ImageUp, Info, Loader2, PackagePlus, Plus, ReceiptText, UserCircle2 } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UFS } from "@/lib/documentos";
import type { Tables } from "@/lib/supabase/database.types";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { FormConvidar, TabelaConvites, type ConviteLinha } from "@/app/(app)/equipe/componentes";
import { adicionarCategoria, ativarLoja, avancar, salvarCategorias, salvarDadosLoja, salvarEmail } from "./actions";
import type { Checklist } from "./page";

const inicial: EstadoFormulario = {};

// Rodapé com Voltar e Continuar. Voltar só navega: nada é apagado.
function Rodape({ etapa, children }: { etapa: number; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t pt-4">
      {etapa > 1 ? (
        <Button asChild variant="ghost">
          <Link href={`/onboarding?etapa=${etapa - 1}`}>Voltar</Link>
        </Button>
      ) : (
        <span />
      )}
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

function Avancar({ etapa, rotulo = "Continuar", pular }: { etapa: number; rotulo?: string; pular?: boolean }) {
  const [estado, acao] = useActionState(avancar, inicial);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="etapa" value={etapa} />
      <MensagemFormulario estado={estado} />
      <Rodape etapa={etapa}>
        <BotaoEnviar variant={pular ? "outline" : "default"}>{rotulo}</BotaoEnviar>
      </Rodape>
    </form>
  );
}

function Aviso({ children, icone = <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> }: { children: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm text-foreground">
      {icone}
      <div>{children}</div>
    </div>
  );
}

// 1. Conta do dono
export function EtapaConta({ email }: { email: string }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-lg border p-4">
        <UserCircle2 className="size-8 text-texto-suave" aria-hidden />
        <div>
          <p className="font-medium">{email}</p>
          <p className="flex items-center gap-1 text-sm text-success">
            <CheckCircle2 className="size-3.5" aria-hidden />
            Conta conectada. Você é o dono desta loja.
          </p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Nas próximas etapas você cadastra os dados da loja, convida a equipe e deixa tudo pronto para vender.
        Cada etapa fica salva quando você avança.
      </p>
      <Avancar etapa={1} />
    </div>
  );
}

// 2. Dados da loja
function EnvioLogo({ tenantId, atual }: { tenantId: string; atual: string | null }) {
  const [caminho, setCaminho] = useState(atual ?? "");
  const [versao, setVersao] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const supabase = criarClienteNavegador();
  const previa = caminho ? supabase.storage.from("logos").getPublicUrl(caminho).data.publicUrl : null;

  async function enviar(arquivo: File) {
    setErro(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(arquivo.type)) return setErro("Use PNG, JPG ou WEBP.");
    if (arquivo.size > 2 * 1024 * 1024) return setErro("O arquivo precisa ter até 2 MB.");
    setEnviando(true);
    const extensao = arquivo.type.split("/")[1];
    const destino = `${tenantId}/loja/logo.${extensao}`;
    const { error } = await supabase.storage.from("logos").upload(destino, arquivo, { upsert: true, cacheControl: "60" });
    setEnviando(false);
    if (error) return setErro("Não foi possível enviar o logo. Tente de novo.");
    setCaminho(destino);
    setVersao((n) => n + 1);
  }

  return (
    <Campo id="logo" rotulo="Logo" erro={erro ?? undefined} ajuda="PNG, JPG ou WEBP, até 2 MB. Opcional.">
      <input type="hidden" name="logo_path" value={caminho} />
      <div className="flex items-center gap-3">
        <div className="flex size-16 items-center justify-center overflow-hidden rounded-md border bg-subtle">
          {previa ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${previa}?v=${versao}`} alt="Logo da loja" className="size-full object-contain" />
          ) : (
            <ImageUp className="size-5 text-texto-suave" aria-hidden />
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
          {enviando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
          {caminho ? "Trocar logo" : "Enviar logo"}
          <input
            id="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={enviando}
            onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])}
          />
        </label>
      </div>
    </Campo>
  );
}

export function EtapaDados({ loja }: { loja: Tables<"lojas"> }) {
  const [estado, acao] = useActionState(salvarDadosLoja, inicial);
  return (
    <FormularioDadosLoja loja={loja} estado={estado} acao={acao}>
      <Rodape etapa={2}>
        <BotaoEnviar>Salvar e continuar</BotaoEnviar>
      </Rodape>
    </FormularioDadosLoja>
  );
}

// Formulário dos dados da loja: no assistente inicial e em Configurações › Dados da loja.
export function FormularioDadosLoja({
  loja,
  estado,
  acao,
  children,
}: {
  loja: Tables<"lojas">;
  estado: EstadoFormulario;
  acao: (dados: FormData) => void;
  children: ReactNode;
}) {
  const v = (campo: keyof Tables<"lojas">) => estado.valores?.[campo] ?? (loja[campo] as string | null) ?? "";
  const [tipo, setTipo] = useState(v("tipo_documento") || "cpf");
  // Controlado: o reset do formulário pelo React 19 não apaga a escolha.
  const [uf, setUf] = useState(v("uf"));
  const e = estado.campos ?? {};

  return (
    <form action={acao} className="space-y-5" noValidate>
      <MensagemFormulario estado={estado.erro || estado.sucesso ? estado : undefined} />
      <CampoTexto id="nome" rotulo="Nome da loja" obrigatorio defaultValue={v("nome")} erro={e.nome} />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          Documento <span className="text-destructive" aria-hidden>*</span>
        </legend>
        <RadioGroup name="tipo_documento" value={tipo} onValueChange={setTipo} className="flex gap-6">
          <label className="flex items-center gap-2 text-sm">
            <RadioGroupItem value="cpf" /> CPF
          </label>
          <label className="flex items-center gap-2 text-sm">
            <RadioGroupItem value="cnpj" /> CNPJ
          </label>
        </RadioGroup>
        <CampoTexto
          id="documento"
          rotulo={tipo === "cpf" ? "CPF" : "CNPJ"}
          obrigatorio
          inputMode="numeric"
          defaultValue={v("documento")}
          erro={e.documento}
          ajuda={tipo === "cpf" ? "Só números. Sem CNPJ, a emissão fiscal fica desligada." : "Só números."}
        />
      </fieldset>

      <CampoTexto id="telefone" rotulo="Telefone" obrigatorio inputMode="tel" defaultValue={v("telefone")} erro={e.telefone} ajuda="Com DDD." />

      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <CampoTexto id="cep" rotulo="CEP" obrigatorio inputMode="numeric" defaultValue={v("cep")} erro={e.cep} />
        <CampoTexto id="logradouro" rotulo="Rua" obrigatorio defaultValue={v("logradouro")} erro={e.logradouro} />
      </div>
      <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
        <CampoTexto id="numero" rotulo="Número" obrigatorio defaultValue={v("numero")} erro={e.numero} />
        <CampoTexto id="complemento" rotulo="Complemento" defaultValue={v("complemento")} erro={e.complemento} />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_110px]">
        <CampoTexto id="bairro" rotulo="Bairro" obrigatorio defaultValue={v("bairro")} erro={e.bairro} />
        <CampoTexto id="cidade" rotulo="Cidade" obrigatorio defaultValue={v("cidade")} erro={e.cidade} />
        <Campo id="uf" rotulo="Estado" obrigatorio erro={e.uf}>
          <Select name="uf" value={uf} onValueChange={setUf}>
            <SelectTrigger id="uf" className="h-9 w-full" aria-invalid={Boolean(e.uf) || undefined}>
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              {UFS.map((uf) => (
                <SelectItem key={uf} value={uf}>
                  {uf}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
      </div>

      <EnvioLogo tenantId={loja.tenant_id} atual={loja.logo_path} />

      {children}
    </form>
  );
}

// 3. Fiscal
export function EtapaFiscal({ tipoDocumento }: { tipoDocumento: string | null }) {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-lg border p-4">
        <ReceiptText className="mt-0.5 size-5 text-texto-suave" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium">Emissão fiscal desligada</p>
          <p className="text-muted-foreground">
            {tipoDocumento === "cnpj"
              ? "A emissão de NFC-e chega em janeiro. Quando estiver pronta, você liga aqui com o certificado da loja."
              : "No lançamento a loja opera com CPF. A emissão de NFC-e fica desligada até haver CNPJ."}
          </p>
        </div>
      </div>
      <p className="flex items-center gap-1 text-sm text-muted-foreground">
        <CircleDashed className="size-3.5" aria-hidden />
        As vendas continuam com recibo, sem nota fiscal.
      </p>
      <Avancar etapa={3} />
    </div>
  );
}

// 4. Equipe
export function EtapaEquipe({ convites }: { convites: ConviteLinha[] }) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Convide o gerente e os caixas. Para ativar a loja, é preciso ter pelo menos um caixa que já aceitou o convite.
      </p>
      <FormConvidar papeis={["caixa", "gerente"]} />
      <TabelaConvites convites={convites} />
      <Avancar etapa={4} rotulo={convites.length ? "Continuar" : "Pular por agora"} pular={!convites.length} />
    </div>
  );
}

// 5. E-mail de envio
export function EtapaEmail({ remetente, resposta }: { remetente: string; resposta: string }) {
  const [estado, acao] = useActionState(salvarEmail, inicial);
  return (
    <FormularioEmailLoja remetente={remetente} resposta={resposta} estado={estado} acao={acao}>
      <Rodape etapa={5}>
        <BotaoEnviar>Salvar e continuar</BotaoEnviar>
      </Rodape>
    </FormularioEmailLoja>
  );
}

// Formulário do e-mail da loja: no assistente inicial e em Configurações › E-mail.
export function FormularioEmailLoja({
  remetente,
  resposta,
  estado,
  acao,
  children,
}: {
  remetente: string;
  resposta: string;
  estado: EstadoFormulario;
  acao: (dados: FormData) => void;
  children: ReactNode;
}) {
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="space-y-5" noValidate>
      <Aviso>
        Os e-mails de recibo e convite saem pelo domínio da Kynovia, com o nome da sua loja como remetente. As
        respostas dos clientes vão para o e-mail de resposta.
      </Aviso>
      <MensagemFormulario estado={estado.erro || estado.sucesso ? estado : undefined} />
      <CampoTexto
        id="remetente_nome"
        rotulo="Nome do remetente"
        obrigatorio
        defaultValue={estado.valores?.remetente_nome ?? remetente}
        erro={e.remetente_nome}
        ajuda="Como a loja aparece na caixa de entrada."
      />
      <CampoTexto
        id="email_resposta"
        rotulo="E-mail de resposta"
        type="email"
        obrigatorio
        defaultValue={estado.valores?.email_resposta ?? resposta}
        erro={e.email_resposta}
      />
      {children}
    </form>
  );
}

// 6. Catálogo
export function EtapaCatalogo({ produtos, estoqueContado }: { produtos: number; estoqueContado: boolean }) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Cadastre os produtos um por um ou importe uma planilha. Para ativar a loja é preciso ter pelo menos um produto
        com preço.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/produtos/importar" className="flex items-start gap-3 rounded-lg border p-4 hover:bg-muted">
          <FileSpreadsheet className="mt-0.5 size-5 text-texto-suave" aria-hidden />
          <span className="space-y-1 text-sm">
            <span className="block font-medium">Importar planilha</span>
            <span className="block text-muted-foreground">Baixe o modelo, preencha e envie.</span>
          </span>
        </Link>
        <Link href="/produtos/novo" className="flex items-start gap-3 rounded-lg border p-4 hover:bg-muted">
          <PackagePlus className="mt-0.5 size-5 text-texto-suave" aria-hidden />
          <span className="space-y-1 text-sm">
            <span className="block font-medium">Cadastrar produto</span>
            <span className="block text-muted-foreground">Um produto com seus volumes e preços.</span>
          </span>
        </Link>
      </div>
      <p className="flex items-center gap-2 text-sm">
        {produtos > 0 ? (
          <CheckCircle2 className="size-4 text-success" aria-hidden />
        ) : (
          <CircleDashed className="size-4 text-warning" aria-hidden />
        )}
        {produtos === 0
          ? "Nenhum produto cadastrado ainda."
          : `${produtos} ${produtos === 1 ? "produto ativo cadastrado" : "produtos ativos cadastrados"}.`}
      </p>
      {produtos > 0 && (
        <Link href="/estoque/contagens" className="flex items-start gap-3 rounded-lg border p-4 hover:bg-muted">
          <ClipboardList className="mt-0.5 size-5 text-texto-suave" aria-hidden />
          <span className="space-y-1 text-sm">
            <span className="block font-medium">Contar o estoque inicial</span>
            <span className="block text-muted-foreground">
              {estoqueContado
                ? "Estoque já contado. Você pode continuar contando depois."
                : "Pela planilha ou bipando os produtos. Pode pular e fazer depois."}
            </span>
          </span>
        </Link>
      )}
      <Avancar etapa={6} rotulo={produtos > 0 ? "Continuar" : "Pular por agora"} pular={produtos === 0} />
    </div>
  );
}

// 7. Despesas
function NovaCategoria() {
  const [estado, acao] = useActionState(adicionarCategoria, inicial);
  return (
    <form action={acao} className="space-y-2" noValidate>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <CampoTexto
            id="nome"
            rotulo="Nova categoria"
            key={estado.sucesso ?? "nova"}
            defaultValue={estado.sucesso ? "" : estado.valores?.nome}
            erro={estado.campos?.nome}
          />
        </div>
        <div className="pt-[22px]">
          <BotaoEnviar variant="outline">
            <Plus aria-hidden />
            Adicionar
          </BotaoEnviar>
        </div>
      </div>
      <MensagemFormulario estado={estado.campos ? undefined : estado} />
    </form>
  );
}

export function EtapaDespesas({ categorias }: { categorias: { id: string; nome: string; ativa: boolean }[] }) {
  const [estado, acao] = useActionState(salvarCategorias, inicial);
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Esta é a lista padrão de categorias de despesa. Desmarque o que não usa e adicione o que faltar.
      </p>
      <NovaCategoria />
      <form action={acao} className="space-y-4">
        <MensagemFormulario estado={estado} />
        <fieldset>
          <legend className="sr-only">Categorias ativas</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {categorias.map((c) => (
              <li key={c.id}>
                <input type="hidden" name="categoria" value={c.id} />
                <label className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                  <Checkbox name="ativa" value={c.id} defaultChecked={c.ativa} />
                  {c.nome}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Rodape etapa={7}>
          <BotaoEnviar>Salvar e continuar</BotaoEnviar>
        </Rodape>
      </form>
    </div>
  );
}

// 8. Ativação
function ItemChecklist({ ok, texto, acao }: { ok: boolean; texto: string; acao?: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
      <span className="flex items-center gap-2">
        {ok ? (
          <CheckCircle2 className="size-4 text-success" aria-hidden />
        ) : (
          <CircleDashed className="size-4 text-warning" aria-hidden />
        )}
        {texto}
        <span className="sr-only">{ok ? "(feito)" : "(pendente)"}</span>
      </span>
      {!ok && acao}
    </li>
  );
}

export function EtapaAtivacao({ checklist }: { checklist: Checklist }) {
  const [estado, acao] = useActionState(ativarLoja, inicial);
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">Com tudo marcado, a loja fica ativa e pronta para vender.</p>
      <ul className="space-y-2">
        <ItemChecklist
          ok={checklist.caixa}
          texto="Pelo menos um caixa na equipe"
          acao={
            <Button asChild size="sm" variant="outline">
              <Link href="/onboarding?etapa=4">Convidar caixa</Link>
            </Button>
          }
        />
        <ItemChecklist
          ok={checklist.produto}
          texto="Pelo menos um produto ativo com preço"
          acao={
            <Button asChild size="sm" variant="outline">
              <Link href="/onboarding?etapa=6">Cadastrar produto</Link>
            </Button>
          }
        />
        <ItemChecklist ok={checklist.forma_pagamento} texto="Pelo menos uma forma de pagamento ativa" />
      </ul>
      {!checklist.estoque_contado && (
        <p className="flex items-start gap-2 rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Estoque ainda não contado. Não impede a ativação, mas sem a contagem o saldo começa em zero.{" "}
            <Link href="/estoque/contagens" className="font-medium underline">
              Contar agora
            </Link>
          </span>
        </p>
      )}
      <form action={acao} className="space-y-3">
        <MensagemFormulario estado={estado} />
        <Rodape etapa={8}>
          <BotaoEnviar disabled={!checklist.completo}>Ativar loja</BotaoEnviar>
        </Rodape>
      </form>
    </div>
  );
}
