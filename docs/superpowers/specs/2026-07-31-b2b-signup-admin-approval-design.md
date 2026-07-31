# Cadastro B2B com aprovação manual de clientes

**Data:** 2026-07-31
**Status:** Aprovado, aguardando plano de implementação

## Contexto

O login com better-auth (email/senha, gate client-side) já está implementado — ver `docs/superpowers/specs/2026-07-31-login-better-auth-design.md`. Ao testar, ficou claro que o modelo de negócio real é diferente do que a spec original assumiu: a Popy vende no atacado só para empresas/comércios, não para consumidores finais avulsos. Isso muda o cadastro (precisa capturar dados de empresa) e exige que o dono aprove manualmente cada novo cliente antes dele conseguir fazer pedidos.

## Objetivo

1. Expandir o cadastro para capturar os dados de uma empresa cliente (CPF/CNPJ, nome da empresa, telefone, endereço) e exigir confirmação de senha.
2. Todo cadastro novo nasce com status `pending` — o cliente consegue logar, mas vê uma tela de "aguardando aprovação" em vez do painel, até ser aprovado.
3. Uma rota `/admin`, com login próprio, onde o dono aprova ou rejeita cadastros pendentes.

## 1. Modelo de dados

Nenhuma tabela nova — os campos abaixo são adicionados à tabela `user` do better-auth via `additionalFields` (mesma tabela gerenciada pela CLI `@better-auth/cli generate`/`migrate` já usada na spec de login).

| Campo | Tipo | Default | Observação |
|---|---|---|---|
| `role` | `"customer" \| "admin"` | `"customer"` | Só o script de bootstrap cria contas com `"admin"`. |
| `approvalStatus` | `"pending" \| "approved" \| "rejected"` | `"pending"` | Controla o gate em `page.tsx`. |
| `companyName` | string | — | Nome da empresa. |
| `documentType` | `"cpf" \| "cnpj"` | — | Cliente escolhe no cadastro. |
| `documentNumber` | string | — | Só dígitos, validação de tamanho (11 para CPF, 14 para CNPJ) — sem cálculo de dígito verificador. |
| `phone` | string | — | Telefone/WhatsApp de contato, obrigatório. |
| `zipCode`, `street`, `number`, `neighborhood`, `city`, `state` | string | — | Endereço estruturado, sem busca automática por CEP. |

## 2. Formulário de cadastro (`AuthScreen`)

Continua uma tela única rolável (sem wizard multi-etapa), no modo "Criar conta":

- Nome (pessoa de contato) — já existia.
- Email — já existia.
- Senha — já existia.
- **Confirmar senha** (novo) — validado só no client: se `senha !== confirmarSenha`, mostra erro inline e não chama a API.
- **Nome da empresa** (novo, obrigatório).
- **Tipo de documento** (novo): toggle/radio CPF ou CNPJ.
- **Número do documento** (novo, obrigatório): validação de tamanho conforme o tipo escolhido (11 dígitos para CPF, 14 para CNPJ), só números.
- **Telefone** (novo, obrigatório).
- Bloco de endereço (novo, todos obrigatórios): CEP, Rua, Número, Bairro, Cidade, Estado.

Todos os campos novos são passados para `authClient.signUp.email(...)` como propriedades adicionais (better-auth aceita `additionalFields` diretamente na chamada de signup, junto com `email`/`password`/`name`).

O modo "Entrar" (login) não muda — continua só email/senha.

## 3. Gate de aprovação (`src/app/page.tsx`)

Depois do gate de sessão que já existe (`isPending` → loading; `!session` → `AuthScreen`), duas checagens novas, nesta ordem:

```
if (session.user.role !== "admin") {
  if (session.user.approvalStatus === "pending") → tela "Seu cadastro está em análise"
  if (session.user.approvalStatus === "rejected") → tela "Cadastro não aprovado"
}
→ (approved, ou role === "admin") → painel de pedidos normal
```

As duas telas de status (pendente/rejeitado) são simples: título + mensagem + botão de logout (reaproveitando o mesmo `authClient.signOut()` já usado no header do painel), sem nenhuma ação adicional.

## 4. Rota `/admin`

Nova página client-side em `src/app/admin/page.tsx`, independente da lógica de `/`:

- Sem sessão → formulário de login (só email/senha — **sem** toggle de cadastro, sem os campos de empresa).
- Com sessão mas `session.user.role !== "admin"` → mensagem "Acesso negado" + botão de logout.
- Com sessão e `role === "admin"` → lista de cadastros com `approvalStatus === "pending"`, cada um mostrando nome, email, empresa, tipo+número de documento, telefone e endereço, com dois botões: **Aprovar** e **Rejeitar**.

Ao aprovar/rejeitar, o item é removido da lista local imediatamente (sem re-fetch da lista inteira).

### Endpoints novos (Route Handlers, protegidos por sessão)

- `GET /api/admin/pending-users`: retorna os usuários com `approvalStatus = "pending"`. Verifica `auth.api.getSession` no servidor; se `session.user.role !== "admin"`, responde 403.
- `POST /api/admin/users/[id]/approve`: seta `approvalStatus = "approved"` para o usuário `id`. Mesma checagem de role.
- `POST /api/admin/users/[id]/reject`: seta `approvalStatus = "rejected"`. Mesma checagem de role.

Essas rotas usam uma instância compartilhada de `pg.Pool` (extraída para `src/lib/db.ts`, reaproveitada também por `src/lib/auth.ts`) para rodar `UPDATE`/`SELECT` direto na tabela `user` — sem ORM novo, consistente com a decisão já tomada na spec de login.

## 5. Bootstrap da primeira conta admin

Script `scripts/create-admin.ts`, rodado manualmente uma vez (`npx tsx scripts/create-admin.ts <email> <senha> <nome>`):

1. Chama `auth.api.signUpEmail` (server-side) para criar a conta com os campos mínimos (o resto dos `additionalFields` fica vazio/default).
2. Roda um `UPDATE "user" SET role = 'admin', "approvalStatus" = 'approved' WHERE email = $1` usando o mesmo `pg.Pool` de `src/lib/db.ts`.

Depois disso, essa conta consegue logar em `/admin`.

## Tratamento de erros

- Confirmar senha divergente → erro inline no client, sem chamada de rede.
- CPF/CNPJ com tamanho errado para o tipo escolhido → erro inline no client, sem chamada de rede.
- Demais erros de `signUp.email` (email duplicado, etc.) → mesmo tratamento inline já existente.
- Rotas `/api/admin/*` sem sessão ou com `role !== "admin"` → 403 com corpo JSON `{ message: "..." }`; o dashboard admin trata isso como "acesso negado" (mesmo texto usado quando a checagem client-side já barra o acesso).

## Testando

Sem suite automatizada (mantendo o padrão do projeto). Validação manual:

1. Cadastro novo com todos os campos preenchidos → sessão criada, mas tela "em análise" aparece (não o painel).
2. Cadastro com senha e confirmação diferentes → erro inline, nenhuma conta criada.
3. Cadastro com CPF de 5 dígitos → erro inline, nenhuma conta criada.
4. Rodar `scripts/create-admin.ts`, logar em `/admin` com essa conta → vê a lista de pendentes.
5. Aprovar um cadastro pendente → esse cliente, ao logar em `/`, vê o painel normal.
6. Rejeitar outro cadastro pendente → esse cliente, ao logar em `/`, vê a tela "não aprovado".
7. Logar em `/admin` com uma conta `customer` comum → "Acesso negado".
8. Acessar `/api/admin/pending-users` sem sessão (ex: via curl) → 403.

## Fora de escopo

- Validação completa de CPF/CNPJ (dígito verificador) — só validação de tamanho.
- Busca automática de endereço por CEP (ex: integração com ViaCEP).
- Notificação por email ao aprovar/rejeitar um cadastro (segue sem provedor de email, conforme spec de login).
- Listagem de clientes já aprovados/rejeitados no painel admin — só pendentes aparecem.
- Revogar aprovação de um cliente já aprovado, ou reverter uma rejeição.
- Múltiplas contas admin geridas por UI — novas contas admin exigem rodar o script novamente (ou um `UPDATE` manual).
