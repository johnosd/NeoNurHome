# Proposta — seção "Serviços" na landing

Data: 06/12/2026. Status: **aplicada com ajuste de layout**. O texto dos cards (seções 1 e 2) foi mantido; o layout das seções 3 e 4 (4 cards claros, antes de "Por dentro da casa") foi **substituído** a pedido do usuário por uma lista numerada que abre e fecha, em fundo escuro, com foto ao lado, na penúltima posição da página (entre "Cuidado que respeita cada pessoa" e "Encontre a casa."), seguindo o site de referência. O menu passou a ter "Entrar" como primeiro item e "Serviços" após "Cuidados".

## 1. De onde vem o conteúdo

Só texto da própria Belotti em [`sobre.md`](sobre.md): "Nossos Serviços" (hospedagens), o bloco "Day Use" e "Cuidados Personalizados". Cada frase dos cards abaixo é cópia ou resumo literal dessas fontes, sem alegação nova.

**Não usado de propósito**
- O bloco "Por que escolher a Vivarte Casa Repouso?" (outra instituição; o teste `content-media.spec.ts` exige que a página não cite "Vivarte"). A expressão "assistência 24 horas" só aparece nele, então ficou de fora.
- "Plano de cuidado individualizado": já está na seção "Cuidado que respeita cada pessoa" e não vira card, para não repetir.

## 2. Cards propostos (4, pequenos)

| # | Título | Frase curta | Itens (máx. 4, em lista) |
| --- | --- | --- | --- |
| 1 | Moradia permanente | Um lar com acompanhamento completo todos os dias. | Médico especialista, nutricionista, fisioterapeuta e terapeuta ocupacional · Enfermeiros e cuidadores · 6 refeições por dia · Lavanderia e limpeza |
| 2 | Hospedagem temporária | Para reabilitação de curto prazo, como após uma cirurgia, ou enquanto a família viaja. | Período combinado conforme a recuperação · Atividades incluídas · Profissionais capacitados · Refeições supervisionadas por nutricionista |
| 3 | Diária | Um dia a dia em ambiente acolhedor. | Alimentação balanceada · Atividades planejadas de bem-estar e convivência · Cuidado e atenção da equipe |
| 4 | Day Use | Um dia de atenção e atividades, enquanto a família trabalha ou resolve compromissos. | Fisioterapia em grupo · Terapia ocupacional · Musicoterapia · Alimentação completa e acompanhamento da enfermagem |

## 3. Maquete

Posição recomendada: logo depois de "Desde 2016, cuidado com carinho." e antes de "Por dentro da casa", porque a pergunta de quem chega ("vocês oferecem o quê?") vem antes de ver os ambientes.

### Desktop (1440px) — 4 colunas

```
 Desde 2016, cuidado com carinho.            (seção existente)
 ───────────────────────────────────────────────────────────────
 Como podemos cuidar.                        (novo h2)
 Escolha o formato que combina com a rotina da sua família.

 ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐
 │ Moradia    │ │ Hospedagem │ │ Diária     │ │ Day Use    │
 │ permanente │ │ temporária │ │            │ │            │
 │ frase curta│ │ frase curta│ │ frase curta│ │ frase curta│
 │ · item     │ │ · item     │ │ · item     │ │ · item     │
 │ · item     │ │ · item     │ │ · item     │ │ · item     │
 │ · item     │ │ · item     │ │ · item     │ │ · item     │
 └────────────┘ └────────────┘ └────────────┘ └────────────┘
 Tirar dúvidas sobre os serviços →           (link para #contato)
 ───────────────────────────────────────────────────────────────
 Por dentro da casa.                         (seção existente)
```

### Tablet (768px) — 2 × 2

```
 ┌──────────────┐ ┌──────────────┐
 │ Moradia ...  │ │ Hospedagem...│
 └──────────────┘ └──────────────┘
 ┌──────────────┐ ┌──────────────┐
 │ Diária ...   │ │ Day Use ...  │
 └──────────────┘ └──────────────┘
```

### Celular (390px) — 1 coluna empilhada

```
 Como podemos cuidar.
 ┌────────────────────────┐
 │ Moradia permanente     │
 │ frase curta            │
 │ · item · item · item   │
 └────────────────────────┘
 (… mesmos 4 cards, um abaixo do outro)
 Tirar dúvidas sobre os serviços →
```

Estilo: mesmo fundo claro e raio de borda dos cards de "Responsáveis"; título em Fraunces 1.25rem, frase em 0.875rem, itens em 0.8125rem. Sem fotos nem ícones (não há mídia aprovada para isso). Sem botão de WhatsApp nos cards.

## 4. Itens de navegação

- **Recomendado:** adicionar "Serviços" ao menu, logo após "A casa". O menu passa de 6 para 7 itens; com o logo maior, em 1000–1200px pode quebrar linha, e eu verifico antes de entregar.
- Alternativa: não alterar o menu; a seção fica acessível só por rolagem.

## 5. Restrições do projeto que a seção respeita

- Contrato 001: único link chamado exatamente "Conversar pelo WhatsApp" é o da seção de contato; por isso os cards não têm esse link, só um link interno para `#contato`.
- Texto sem JavaScript (003): o novo `h2` e os cards precisam entrar também no shell de `backend/app/seo.py` (o `test_seo.py` compara os literais com o React).
- Aprovação da casa: os textos dos cards (principalmente "médico especialista", "6 refeições por dia" e "refeições supervisionadas por nutricionista") seguem `publicationApproval: pendente`.

## 6. Decisões necessárias antes de implementar

1. **"Diária" e "Day Use" são o mesmo serviço?** No `sobre.md` aparecem separados: "Diária (dia a dia)" faz parte dos tipos de hospedagem; "Day Use" descreve o dia com terapias enquanto a família trabalha. Se forem o mesmo, a seção fica com 3 cards, com o texto do Day Use na "Diária".
2. **Posição:** antes de "Por dentro da casa" (recomendado) ou depois dela.
3. **Menu:** incluir "Serviços" (recomendado) ou não.
4. **Onde guardar o texto:** fixo no código, como já é "Responsáveis" (menor, segue o padrão atual; recomendado), ou como campo `services` em `content/belotti.preview.json` (entra no hash de aprovação, mas exige espelhar modelo Python, tipos TS e regra do gate, o que já pede `sdd-specify`).
