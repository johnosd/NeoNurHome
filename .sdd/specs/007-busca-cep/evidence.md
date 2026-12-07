# Evidências — 007-busca-cep

## Phase 0 — desenho dos avisos (D3, T001)

**Situação:** aprovado pelo usuário em 2026-12-07.

Capturas da tela real do cadastro novo, com o aviso injetado só no navegador (nenhum arquivo do produto foi alterado), conta e dados fictícios, banco descartável local:

| Arquivo | Conteúdo |
| --- | --- |
| `prototipo/avisos-390.html` e `prototipo/prints/avisos-390.png` | Quatro estados em 390 px |
| `prototipo/avisos-1440.html` e `prototipo/prints/avisos-1440.png` | Quatro estados em 1440 px |
| `prototipo/prints/tela-inteira-nao-encontrado-{390,1440}.png` | Contexto na tela inteira |

Proposta:

- Linha logo abaixo do campo CEP; o texto "Preenchimento manual; não depende de consulta de CEP" sai (D1).
- "Buscando o endereço…": texto secundário com ícone de traço girando (parado com "reduzir movimento").
- "CEP não encontrado. Preencha o endereço à mão." e "Não foi possível buscar o CEP agora. Preencha o endereço à mão.": caixa discreta no tom de fundo suave, ícone de traço, **sem vermelho**, porque não impedem salvar.
- Endereço preenchido: nenhum aviso; o cursor vai para "Número".

Não conferido no protótipo: 768 px, texto a 200% e leitor de tela (ficam para o E2E, T016).

**Resposta do usuário (2026-12-07):** "aprovado".

## Phase 1 — endereço do residente (US1)

**Serviço simulado:** testes automatizados e a conferência no app real (390, 768, 1440; `screenshots/app/`) usaram um ViaCEP falso local. Nela: preenchimento, cursor no número, os três avisos, falha sem alterar campos, endereço salvo conferido pela API, sem rolagem horizontal e nenhum CEP no log do servidor.

**Serviço real (conferência manual única, 2026-12-07, a partir desta máquina):** o adaptador respondeu ao CEP público de exemplo `01001000` com logradouro, bairro, cidade e UF em 0,46 s e ao `99999999` como inexistente em 0,43 s. Isso não mede o SC-002 (tela completa, na prévia).
