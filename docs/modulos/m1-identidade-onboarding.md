# M1: Identidade e onboarding

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md`.

## Objetivo
Permitir que o dono crie a loja, convide a equipe e chegue ao estado ativo, com cada usuário vendo só o que o seu papel permite.

## Escopo do MVP
- Login por e-mail e senha e por Google, com recuperação de senha.
- Assistente de criação de loja em oito etapas.
- Convites de equipe por e-mail, com papel definido.
- Controle de papéis: dono, gerente e caixa. Papel de admin Kynovia fica na área da plataforma.
- Troca de papel e remoção de usuário, com efeito no próximo acesso.

Fora do MVP: self-service de onboarding (V1), cobrança e estado suspenso (V3), autenticação por Facebook.

## Regras de negócio
- Usuário novo sem convite não entra em loja. Se não há convite, o sistema mostra a tela de "aguardando convite".
- O primeiro login do dono cria a loja em estado **configurando**.
- A loja vira **ativa** quando tem pelo menos um usuário caixa, um produto e uma forma de pagamento.
- Convite vale 7 dias. Pode ser reenviado, e o convite anterior deixa de valer.
- Convite só é aceito com o mesmo e-mail convidado.
- Dono não pode remover a si mesmo, e a loja sempre tem pelo menos um dono.

## Etapas do assistente
1. **Conta do dono:** login Google ou e-mail e senha. Cria a loja em configurando.
2. **Dados da loja:** nome, CPF ou CNPJ, endereço, telefone e logo.
3. **Fiscal:** CPF no lançamento. A emissão fiscal fica desligada até haver CNPJ.
4. **Equipe:** convites de gerente e de caixas. Pode pular e fazer depois.
5. **E-mail de envio:** nome do remetente e e-mail de resposta. O domínio padrão é o da Kynovia.
6. **Catálogo:** importação por planilha ou cadastro manual. Pode pular e fazer depois.
7. **Despesas:** lista padrão de categorias, editável.
8. **Ativação:** checklist de pré-requisitos. Quando completo, a loja fica ativa.

Cada etapa salva ao avançar. Voltar nunca apaga dados já salvos.

## Dados
- `lojas`: id, nome, documento, tipo de documento, endereço, telefone, logo, estado, criada em.
- `usuarios_loja`: id, `tenant_id`, usuário, papel, estado, criado em.
- `convites`: id, `tenant_id`, e-mail, papel, token, expira em, aceito em, cancelado em.
- `auditoria`: id, quem, ação, alvo, motivo, criada em. Registra acesso de admin Kynovia a dados de tenant.

Toda tabela tem `tenant_id`, e as políticas de RLS consultam o tenant do token da sessão.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Editar dados da loja | Sim | Não | Não |
| Convidar e remover usuários | Sim | Não | Não |
| Trocar papel | Sim | Não | Não |
| Configurar e-mail | Sim | Não | Não |

## Estados de tela
- Carregamento: esqueleto no formulário da etapa.
- Erro de convite expirado: mensagem clara e botão de pedir novo convite.
- Sem permissão: mensagem e link para a área disponível.
- Sucesso: volta para a etapa seguinte, sem toast como única confirmação.

## Critérios de aceite
- [ ] Dono cria a loja pelo login e chega à ativação, com as oito etapas.
- [ ] Convite com e-mail diferente do login é recusado.
- [ ] Convite expirado não entra, e o reenvio invalida o anterior.
- [ ] Usuário de um tenant não lê dados de outro, testado no banco com RLS.
- [ ] Remoção de usuário impede o acesso no próximo login.
- [ ] A loja não fica sem dono.
