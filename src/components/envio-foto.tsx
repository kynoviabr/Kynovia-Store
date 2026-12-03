"use client";

import { useState } from "react";
import { ImageUp, Loader2 } from "lucide-react";
import { Campo } from "@/components/formulario";
import { criarClienteNavegador } from "@/lib/supabase/client";

// Envia a foto direto para o Storage (bucket privado) e devolve o caminho gravado.
// pasta: "<tenant_id>/produto/<id>" ou "<tenant_id>/perda/<id>", conferida de novo no servidor.
export function EnvioFoto({
  bucket,
  pasta,
  caminho,
  urlInicial,
  aoEnviar,
  rotulo = "Foto",
  descricao = "Foto",
}: {
  bucket: "produtos" | "perdas" | "despesas";
  pasta: string;
  caminho: string;
  urlInicial: string | null;
  aoEnviar: (caminho: string) => void;
  rotulo?: string;
  descricao?: string;
}) {
  const [previa, setPrevia] = useState<string | null>(urlInicial);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivo: File) {
    setErro(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(arquivo.type)) return setErro("Use PNG, JPG ou WEBP.");
    if (arquivo.size > 2 * 1024 * 1024) return setErro("A foto precisa ter até 2 MB.");
    setEnviando(true);
    const extensao = arquivo.type.split("/")[1];
    const destino = `${pasta}/foto-${Date.now()}.${extensao}`;
    const { error } = await criarClienteNavegador().storage.from(bucket).upload(destino, arquivo, { cacheControl: "3600" });
    setEnviando(false);
    if (error) return setErro("Não foi possível enviar a foto. Tente de novo.");
    setPrevia(URL.createObjectURL(arquivo));
    aoEnviar(destino);
  }

  return (
    <Campo id="foto" rotulo={rotulo} erro={erro ?? undefined} ajuda="PNG, JPG ou WEBP, até 2 MB. Opcional.">
      <div className="flex items-center gap-3">
        <div className="flex size-20 items-center justify-center overflow-hidden rounded-md border bg-subtle">
          {previa ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previa} alt={descricao} className="size-full object-cover" />
          ) : (
            <ImageUp className="size-5 text-texto-suave" aria-hidden />
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
          {enviando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
          {caminho ? "Trocar foto" : "Enviar foto"}
          <input
            id="foto"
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
