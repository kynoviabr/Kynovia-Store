-- M1: logo da loja (etapa 2).
-- Caminho: logos/<tenant_id>/loja/<arquivo>. Leitura pública (o logo aparece em
-- recibos e e-mails); envio, troca e remoção só pelo dono do tenant.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "logos: dono envia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) = 'dono'
  );

-- Upsert precisa de select e update além do insert.
create policy "logos: dono lê" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
  );

create policy "logos: dono troca" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) = 'dono'
  )
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) = 'dono'
  );

create policy "logos: dono remove" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) = 'dono'
  );
