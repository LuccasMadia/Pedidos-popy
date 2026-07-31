# Sistema de login com better-auth

**Data:** 2026-07-31
**Status:** Aprovado, aguardando plano de implementação

## Contexto

Hoje o app não tem backend, banco de dados nem qualquer forma de autenticação — `page.tsx` é um Client Component único que guarda todo o estado (carrinho, pedidos) em memória com `useState`. Não existem rotas de API.

## Objetivo

Adicionar login/cadastro de clientes finais por email e senha, usando **better-auth**, com Postgres do Supabase como banco. O app inteiro fica protegido: sem sessão válida, o cliente só vê a tela de login/cadastro, nunca o painel de pedidos.

## 1. Banco de dados

- Nova dependência: `pg` (driver Postgres puro — sem ORM).
- Better-auth usa seu adapter nativo (Kysely) apontando para um `Pool` do `pg`, configurado com a `DATABASE_URL` do Supabase.
- `DATABASE_URL` vai em `.env.local` (não versionado); `.env.example` recebe um placeholder documentando a variável.
- Rodar `npx @better-auth/cli generate` para gerar o schema e `npx @better-auth/cli migrate` para criar as tabelas (`user`, `session`, `account`, `verification`) no Supabase. Não há conflito com nada existente, já que hoje não há nenhuma tabela no projeto.

## 2. Backend (server)

- `src/lib/auth.ts`: instância do better-auth via `betterAuth({...})`:
  - `database`: Kysely dialect sobre o `Pool` do Postgres.
  - `emailAndPassword: { enabled: true }` — único método de autenticação. Sem verificação de email, sem "esqueci minha senha" (fora de escopo, ver abaixo).
  - Sem providers sociais (Google etc.) — fora de escopo.
- `src/app/api/auth/[...all]/route.ts`: route handler padrão do better-auth (`toNextJsHandler(auth)`), expondo `GET`/`POST` em `/api/auth/*` (signup, signin, signout, get-session, etc.). Este é o único endpoint de API do projeto até então.

## 3. Frontend (client)

- `src/lib/auth-client.ts`: `createAuthClient` de `better-auth/react`, exportando um `authClient` único com `useSession`, `signIn.email`, `signUp.email`, `signOut`.
- Novo componente `src/components/AuthScreen.tsx`:
  - Tela cheia (mesmo container `mx-auto max-w-md` do resto do app), com toggle "Entrar" / "Criar conta".
  - Campos: nome (só no modo cadastro), email, senha.
  - Botão de submit no estilo já usado (`rounded-full bg-brand-primary`), estado de loading (desabilita botão + texto "Entrando..."/"Criando conta...") enquanto a chamada está em andamento.
  - Erro inline abaixo do formulário (texto vermelho simples, sem toast) com a mensagem retornada por `signIn.email`/`signUp.email` (ex.: "Email ou senha inválidos", "Este email já está em uso").
- `src/app/page.tsx`:
  - No topo do componente, chama `const { data: session, isPending } = authClient.useSession()`.
  - `isPending` → tela de loading simples (ex.: spinner centralizado ou apenas o header sem conteúdo).
  - Sem `session` → renderiza `<AuthScreen />` no lugar de todo o conteúdo atual (nada do painel é montado).
  - Com `session` → renderiza o painel atual (`NewOrderView`/`OrdersPanel`/`CartBar`/`CartSheet`/`TabBar`), sem nenhuma outra mudança de lógica.
- Header do painel (dentro do bloco que já mostra "Popy" / "Painel de Pedidos") ganha um botão de logout — ícone simples ao lado do título, chamando `authClient.signOut()`. Após o signOut, `useSession()` atualiza sozinho e a tela volta para `AuthScreen`.

## 4. Tratamento de erros

- Toda chamada a `signIn.email` / `signUp.email` retorna `{ data, error }` (padrão better-auth) — `AuthScreen` guarda `error?.message` em estado local e exibe embaixo do formulário. Nenhuma lib de toast/notificação é adicionada.
- Erros de rede/servidor (500, timeout) caem no mesmo texto de erro genérico — não há tratamento especial por tipo de falha.

## 5. Testando

- Não há suite de testes automatizados no projeto. Validação será manual, cobrindo:
  1. Criar conta nova (nome + email + senha) → cai direto no painel.
  2. Logout → volta para a tela de login.
  3. Login com as mesmas credenciais → volta ao painel.
  4. Tentar login com senha errada → mensagem de erro inline, sem navegar.
  5. Tentar criar conta com email já cadastrado → mensagem de erro inline.
  6. Recarregar a página estando logado → sessão persiste (não volta para tela de login).

## Fora de escopo

- Verificação de email e recuperação de senha ("esqui minha senha") — exigiriam integrar um provedor de envio de email (ex: Resend); pode entrar depois se necessário.
- Login social (Google ou outros OAuth providers).
- Middleware / Server Components / rotas `/login` dedicadas — o gate é 100% client-side (`useSession`), mantendo o app como SPA de rota única, como já é hoje.
- Vincular o nome do cliente logado ao campo "Nome do cliente" do `CartSheet` (hoje digitado manualmente a cada pedido) — nenhuma mudança nesse fluxo faz parte desta spec.
- Qualquer persistência de pedidos/sabores em banco — `orders`/`flavors` continuam em memória (`src/lib/data.ts`), só as tabelas de auth do better-auth vão para o Postgres.
