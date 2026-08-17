# Cadastros em sub-abas (Solicitações / Cadastros) com edição

**Data:** 2026-08-17
**Status:** Aprovado, aguardando plano de implementação

## Contexto

Hoje a aba "Cadastros" do admin (`ApprovalsPanel.tsx`) mostra todo mundo — pendente, aprovado, rejeitado — numa lista só, com badge de status e botões Aprovar/Rejeitar. Não dá pra editar os dados de uma empresa depois que ela é aprovada, e não existe separação entre "quem está pedindo pra entrar" e "quem já é cliente ativo". Isso dificulta o dia a dia do admin: a lista de solicitações pendentes fica misturada com o cadastro de clientes já ativos.

## Objetivo

1. Dividir a aba Cadastros em duas sub-abas: **Solicitações** (pendente + rejeitado) e **Cadastros** (só aprovado, renomeado como "Ativo" na tela).
2. Permitir editar os dados de um cadastro ativo (nome, empresa, documento, telefone, endereço — não o e-mail) via modal.
3. Manter a capacidade de desativar (rejeitar) um cadastro já ativo, agora na sub-aba Cadastros.

## 1. Sub-abas dentro de "Cadastros"

`ApprovalsPanel.tsx` ganha um estado local `subTab: "solicitacoes" | "cadastros"` (default `"solicitacoes"`) e uma barra de pills no mesmo estilo dos filtros de status já usados em `AdminOrdersPanel` (`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-brand-dark/10`, ativo com `bg-brand-primary text-white`).

- **Solicitações**: filtra `users` para `approvalStatus !== "approved"` (ou seja, `pending` e `rejected`). Cards continuam com Aprovar (se não aprovado) e Rejeitar (se não rejeitado), exatamente como hoje.
- **Cadastros**: filtra `users` para `approvalStatus === "approved"`. Badge muda de "Aprovado" para **"Ativo"** (mesma cor `bg-emerald-100 text-emerald-700`). Cada card ganha um botão **"Editar"** (abre o modal do item 2) e mantém o botão **"Desativar"** (mesmo `onReject`, só o rótulo muda de "Rejeitar" para "Desativar" nessa sub-aba — semanticamente é a mesma ação, revogar acesso de quem já foi aprovado).

Sem mudança na busca de dados: continua um único `GET /api/admin/users` carregando tudo, e o filtro é só client-side por `subTab`.

## 2. Edição de cadastro ativo

Novo componente `AdminEditUserForm.tsx` (mesmo padrão visual dos outros modais do admin — `AdminNewOrderForm`, `AdminProductionReport`): overlay com formulário pré-preenchido a partir do `AdminUser` clicado.

Campos editáveis, replicando exatamente os labels/validação do cadastro (`AuthScreen.tsx`):
- Nome (pessoa de contato)
- Nome da empresa
- Tipo de documento (toggle CNPJ/CPF) + número (validação: 11 dígitos CPF / 14 CNPJ, mesma lógica de `AuthScreen.tsx`)
- Telefone
- Endereço completo: CEP, rua, número, bairro, cidade, UF

**Não editável:** e-mail (é a credencial de login do better-auth; qualquer troca de e-mail fica fora de escopo).

Salvar chama `PATCH /api/admin/users/[id]` com o payload; sucesso fecha o modal e atualiza o card na lista local (sem re-fetch completo, só substitui o usuário editado no array em memória).

## 3. API: `PATCH /api/admin/users/[id]`

Novo arquivo `src/app/api/admin/users/[id]/route.ts` (route level acima de `[id]/approve` e `[id]/reject`, que continuam existindo sem mudança). Admin-only via `requireAdmin`.

Body: `{ name, companyName, documentType, documentNumber, phone, zipCode, street, number, neighborhood, city, state }` — todos os campos são obrigatórios (mesma regra de "nenhum campo vazio" do cadastro original), `documentNumber` validado por tamanho conforme `documentType` (11 dígitos CPF, 14 CNPJ) antes de gravar.

```sql
update "user" set
  name = $2, "companyName" = $3, "documentType" = $4, "documentNumber" = $5,
  phone = $6, "zipCode" = $7, street = $8, number = $9, neighborhood = $10,
  city = $11, state = $12
where id = $1 and role = 'customer'
returning id, name, email, "companyName", "documentType", "documentNumber", phone,
          "zipCode", street, number, neighborhood, city, state, "approvalStatus"
```

- `where role = 'customer'` impede editar uma conta admin por engano via essa rota.
- Sem linha afetada (`id` não existe ou não é customer) → 404.
- `documentNumber` inválido (tamanho errado pro tipo) → 400.
- Qualquer campo obrigatório vazio → 400.

## Tratamento de erros

- `PATCH /api/admin/users/[id]` sem sessão admin → 403 (via `requireAdmin`, já testado em toda rota admin existente).
- `PATCH` com `id` de uma conta `role = 'admin'` → 404 (a query não encontra linha, já que o `where` exige `role = 'customer'`).
- `PATCH` com CPF/CNPJ de tamanho errado → 400, mesma mensagem de validação usada no cadastro (`"CPF deve ter 11 dígitos."` / `"CNPJ deve ter 14 dígitos."`).
- Falha ao salvar (erro de rede) → mensagem inline no modal, mesmo padrão dos outros formulários do admin.

## Testando

Sem suite automatizada (padrão do projeto). Validação manual:

1. Aba Cadastros → Solicitações mostra só pendentes/rejeitados; Cadastros mostra só ativos com badge "Ativo".
2. Editar um cadastro ativo: troca telefone e um campo de endereço, salva → card reflete os novos dados sem reload, e `GET /api/admin/users` (curl) confirma persistência.
3. Tentar salvar com CPF de 5 dígitos → 400, mensagem de validação aparece no modal.
4. Clicar "Desativar" num cadastro ativo → usuário some da sub-aba Cadastros e aparece em Solicitações com badge "Rejeitado"; login desse cliente em `/` passa a mostrar a tela de cadastro não aprovado.
5. `curl -X PATCH .../api/admin/users/<id-de-um-admin>` → 404 (rota não deixa editar admin).

## Fora de escopo

- Edição de e-mail (credencial de login).
- Reenvio de e-mail de notificação quando o cadastro é editado/desativado.
- Histórico/auditoria de quem editou o quê.
- Paginação da lista de cadastros (mesma decisão já tomada na spec anterior do admin).
