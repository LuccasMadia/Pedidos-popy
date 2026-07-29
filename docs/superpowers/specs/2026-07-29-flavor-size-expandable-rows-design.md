# Abas de sabor expansíveis com tamanhos

**Data:** 2026-07-29
**Status:** Aprovado, aguardando plano de implementação

## Contexto

Hoje `NewOrderView` renderiza os sabores em um grid de 2 colunas (`FlavorCard`), cada card com ícone grande no topo, nome, descrição, preço único e um stepper de quantidade. Não existe conceito de tamanho/volume — cada sabor tem um único `price`.

## Objetivo

Substituir o grid de cards por uma lista vertical de linhas full-width, expansíveis. Fechada, a linha mostra só o ícone do sabor (esquerda) e uma seta (direita) para expandir. Expandida, mostra o nome do sabor, descrição e a lista de tamanhos disponíveis (300ml / 500ml / 1L), cada um com preço e stepper de quantidade próprio.

## 1. Modelo de dados (`src/lib/data.ts`)

```ts
export type SizeId = "300" | "500" | "1000";

export interface FlavorSize {
  id: SizeId;
  label: string;   // "300ml" | "500ml" | "1L"
  price: number;
}

export interface Flavor {
  id: FlavorId;
  name: string;
  description: string;
  color: string;
  sizes: FlavorSize[];   // substitui o `price` único atual
}
```

Tamanhos e preços (valores iniciais, ajustáveis depois):

| Sabor | 300ml | 500ml | 1L |
|---|---|---|---|
| Laranja | 9,90 | 13,90 | 19,90 |
| Acerola | 9,90 | 13,90 | 19,90 |
| Laranja com Acerola | 10,90 | 14,90 | 20,90 |
| Abacaxi com Hortelã | 11,90 | 15,90 | 22,90 |

`OrderItem` passa de `{ flavorId, qty }` para `{ flavorId, sizeId, qty }`.

`orderTotal(items)` passa a resolver o preço via `flavorById[item.flavorId].sizes.find(s => s.id === item.sizeId)!.price` em vez de `flavor.price`.

`initialOrders` (dados mock) precisa ser atualizado para incluir `sizeId` em cada item.

## 2. Componente de linha de sabor (substitui `FlavorCard`)

`NewOrderView` troca o container de `grid grid-cols-2 gap-3` para `flex flex-col gap-3` — uma linha por sabor, full width.

Cada linha tem estado de expansão **local** (`useState` dentro do próprio componente) — múltiplas linhas podem estar abertas ao mesmo tempo, não é acordeão.

### Estado fechado (~64px de altura)

- Círculo colorido com o ícone do sabor à esquerda (mesmo estilo de hoje: `h-10 w-10` ou similar, cor de fundo = `flavor.color`).
- Seta (chevron) à direita, que gira 180° ao expandir.
- Se a soma de quantidades de todos os tamanhos desse sabor no carrinho for > 0, mostra um badge numérico pequeno ao lado da seta (ex.: círculo com "2") — é o único indicador de que o sabor já tem itens selecionados, já que o nome fica oculto quando fechado.
- Toda a linha é clicável (botão) para alternar expandido/fechado.

### Estado expandido

- Nome do sabor (`font-display`) e descrição, no topo, junto ao ícone.
- Uma linha por tamanho disponível: label do tamanho (`300ml`/`500ml`/`1L`), preço formatado (`R$ X,XX`) e o stepper de quantidade que já existe hoje em `FlavorCard` (botão "+" quando `qty === 0`; vira `[- qty +]` quando `qty > 0`).

### Novo componente de ícones

Nenhuma mudança necessária em `icons.tsx` — `flavorIcons` continua mapeado por `FlavorId`.

## 3. Carrinho, sacola e pedidos

- **Chave do carrinho**: `Partial<Record<FlavorId, number>>` vira `Partial<Record<\`${FlavorId}__${SizeId}\`, number>>`. Precisa de um par de helpers `cartKey(flavorId, sizeId)` / `parseCartKey(key)` para compor/decompor a chave (usados em `page.tsx`, `NewOrderView`/linha de sabor, `CartSheet`).
- **`increment`/`decrement`** (em `page.tsx`) passam a receber `(flavorId: FlavorId, sizeId: SizeId)` em vez de só `flavorId`.
- **`CartBar`**: sem mudanças — só consome `count`/`total`, que continuam sendo números agregados.
- **`CartSheet`**: cada linha da sacola mostra `"{nome do sabor} · {label do tamanho}"` (ex.: "Laranja · 500ml"), preço do tamanho específico, e o mesmo stepper +/-/lixeira de hoje. A `key` de cada `<li>` passa a ser a cart key completa (`flavorId__sizeId`) em vez de só `flavorId`.
- **`OrderItem`**: `{ flavorId, sizeId, qty }`.
- **`OrderCard`**: cada item do pedido mostra `"{nome} · {label do tamanho}"` (ex.: "Laranja · 500ml — x2"). A `key` da lista de itens passa a ser `${flavorId}-${sizeId}` (antes era só `flavorId`, que deixaria de ser único quando o mesmo sabor aparece em dois tamanhos no mesmo pedido).
- **Total do pedido**: sem mudança de lógica — `orderTotal` já resolve pelo preço do tamanho (seção 1).

## Fora de escopo

- Fotos reais dos sabores (mantém os ícones SVG existentes).
- Acordeão / fechar outras linhas ao abrir uma.
- Alterar volumes/preços além dos valores propostos acima (ajustável depois, mas não faz parte desta implementação).
