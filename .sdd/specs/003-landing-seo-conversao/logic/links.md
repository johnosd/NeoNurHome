# Lógica — links de WhatsApp e telefone (`frontend/src/features/landing/links.ts`)

## `whatsappUrl(digits, message?)`

```ts
const base = `https://wa.me/${digits}`;            // digits já validado por isValidPhone
const text = message?.trim();
return text ? `${base}?text=${encodeURIComponent(text)}` : base;
```

- Use `encodeURIComponent`, não `URLSearchParams`: o `+` para espaço não é interpretado pelo `wa.me` em todos os clientes. O contrato C01 compara com `encodeURIComponent`.
- **Contato preservado (FR-004, contrato C01 da 001):** `ContactSection` continua com `https://wa.me/${digits}` **sem** mensagem e com o nome exato "Conversar pelo WhatsApp". Não passe a mensagem para ele.

## CTAs e nomes acessíveis (fixados pelos contratos)

| Local | Com número válido | Sem número válido |
| --- | --- | --- |
| Topo (`#inicio`) | link "Falar no WhatsApp" → `whatsappUrl(d, msg)`, `target=_blank rel="noopener noreferrer"` | link "Falar com a casa" → `#contato` (**sem** "WhatsApp" no nome; 001 C02) |
| Cabeçalho (`<header>` = `banner`) | link "WhatsApp" → `whatsappUrl(d, msg)` | nenhum CTA (o menu "Contato" já existe) |
| Flutuante | link com `aria-label="Abrir conversa no WhatsApp"` → `whatsappUrl(d, msg)` | não renderiza |
| Contato | "Conversar pelo WhatsApp" → `https://wa.me/${d}` (inalterado) | "Contato em preparação" (inalterado) |

- Nenhum outro link pode ter exatamente o nome "Conversar pelo WhatsApp": o `getByRole` do C01 da 001 exige um único.
- O flutuante fica fora de `<main>` e `<header>`, no fim do `body` do React. Usar `position: fixed`, canto inferior direito, alvo ≥ 44×44 px, `env(safe-area-inset-bottom)`. Acrescentar `padding-bottom` ao rodapé igual à altura do botão + margem, para que ele nunca cubra o último conteúdo (US1/AC3). Quando o aviso de cookies estiver aberto, o flutuante sobe acima dele (variável CSS `--consent-height`), sem sobrepor.

## `telHref(phoneLabel)`

```text
digits = phoneLabel sem não-dígitos
se digits.length ∈ {10, 11}                    → "tel:+55" + digits
se digits começa com "55" e length ∈ {12, 13} → "tel:+" + digits
senão                                          → null (exibe texto sem link)
```

- Exemplo travado: `"(11) 99999-9999 — dado sintético"` → `tel:+5511999999999`.
- O texto visível do link é o próprio `phoneLabel`. O JSON-LD usa o mesmo E.164 (`+55…`), sem o prefixo `tel:`.
