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

## Fases 2 a 4 — responsáveis, reserva, navegador e segurança

| Verificação (2026-12-07) | Resultado |
| --- | --- |
| Reserva (US3) | Comprovada só com provedores falsos (contrato `us3`); nenhum serviço pago existe |
| E2E de acesso (`test:e2e:access`, porta 8777) | 69/69 em 390/768/1440, dos quais 9 da 007 (`cep.spec.ts`), com o CEP falso |
| Teclado e texto a 200% | Sem rolagem horizontal; o campo que recebe o foco não fica sob a barra de salvar |
| E2E da landing (`test:e2e`) | 54/54 |
| Revisão de segurança (`/security-review`, por leitura, sem subagentes) | Nenhum achado alto ou médio |

Capturas em `screenshots/e2e/`. As sobreposições nas capturas de página inteira vêm do cabeçalho e da barra fixos.

**Não executado:** o cenário manual do quickstart §3 com o serviço real pela tela, o tempo do SC-002 na prévia, leitor de tela real e celular físico. Nada foi publicado.

**Achado fora do escopo (anterior à 007):** o bloco "Endereço do responsável" fecha sozinho quando o único campo preenchido é apagado (`open={hasData(...)}` em `ResidentFormPage.tsx`). Confirmado em teste temporário; não corrigido, aguardando decisão do usuário.

## Correção após o teste do usuário (2026-12-07)

Relato: "o CEP está ruim no PC, quando dou Tab após escrever ele não preenche os campos". Reprodução em Chromium com o ViaCEP real e o CEP público de exemplo: digitar e dar Tab preenchia; **colar com ponto ou espaço** e **redigitar o mesmo CEP com o endereço vazio** não preenchiam, sem aviso. Não está confirmado qual dos casos o usuário encontrou.

Depois da correção (R-010): os seis casos reproduzidos preenchem; Vitest 210/210 (3 testes vistos falhar antes); `cep.spec.ts` 9/9; typecheck, lint e build limpos; trava íntegra. Confirmada pelo usuário em 2026-12-07: "testei preencheu".

## Phase 5 — bloqueio dos campos preenchidos (T020)

**Situação:** desenho aprovado pelo usuário em 2026-12-07 ("Aprovado, pode aplicar") e implementado. Capturas da tela real com o bloqueio injetado só no navegador, com CEP falso e dados fictícios: `prototipo/bloqueio-{390,1440}.html` e `prototipo/prints/bloqueio-{390,1440}.png`.

**Resultado:** Vitest 217/217, pytest 414 (nenhum ignorado), `test:e2e:access` 69/69; captura real em `screenshots/e2e/bloqueado-*.png`.

**Defeito da 006 encontrado pelo E2E:** editar um residente sem responsáveis, ou remover o último, respondia erro interno (500). Reproduzido em teste de servidor e corrigido (R-012). A prévia publicada ainda tem o defeito até a próxima publicação.

## Convergência (2026-12-07)

**CRITICAL encontrado e corrigido (R-013):** com nome e telefone ocultos para o enfermeiro, salvar outra alteração apagava o responsável. Reproduzido por teste, corrigido no servidor e coberto por regressão.

Gates sobre o estado final: pytest 415 (nenhum ignorado), Vitest 217/217, `test:e2e:access` 69/69, `test:e2e` 54/54, typecheck, lint, Ruff, build e travas 001–004, 006 e 007.

**Teste do usuário (local, 2026-12-07):** preenchimento e bloqueio conferidos ("testei preecheu", "conferido").

## Publicação na prévia (2026-12-07, autorizada: "Corrigir e já publicar")

Push `fb276dc..7aa7fc1` para `main`; CI [47949591365](https://github.com/johnosd/NeoNurHome/actions/runs/47949591365): `checks` e `deploy-preview` com sucesso. Conferido de fora: `/api/public/version` = `7aa7fc1a5b11…`, imagem `sha256:9cf45346…`; script servido contém "Corrigir endereço"; `POST /api/residents/cep-lookup` sem sessão = 401; `noindex`. Produção inalterada (`51fe00d`).

**Não conferido:** a consulta ao ViaCEP a partir da nuvem (exige login) e o tempo do SC-002 (T027).

**Teste do usuário na prévia (2026-12-07):** "Funcionou" (a nuvem alcança o serviço de CEP). Tempo não cronometrado.
