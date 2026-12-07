# Evidência — 006-residentes-cadastro-qr

## 1. Aprovação da proposta visual (T001)

- **2026-12-07:** o usuário aprovou o protótipo HTML `prototipo/index.html` (prints em `prototipo/prints/`) com as respostas "ótimo" e "siga". A primeira proposta em texto (maquete ASCII) foi recusada como formato ("não consigo visualizar"); a partir dela as propostas são HTML e prints.
- Decisões registradas: moldura da 004 com "Residentes" no menu (D9); campo oculto `***********` com "Oculto para o seu perfil" (D5); filtro Ativos/Arquivados e Arquivar/Reativar (D6); avisos de CPF repetido e de edição simultânea, alerta de remoção definitiva (D8); histórico recolhível (D7); documentos e contratos em cartões (D10, pedido do usuário); fotos da entrada em lista compacta com visualização ao tocar (D11, pedido do usuário); campos da ficha de admissão do cliente (D12, pedido do usuário); nome e foto sempre visíveis (D-001); módulo desligado em produção até o backup de arquivos.
- Ficha de admissão: o sistema substitui a ficha em papel; diagnóstico e antecedentes visíveis a todos os perfis.

## 2. QR do residente (Phase 2, US2)

- **2026-12-07, automatizado:** `backend/tests/test_residents_qr.py` decodifica o PNG baixado (só biblioteca padrão; o ambiente não tem leitor de QR) e compara módulo a módulo com a matriz do `segno` para `https://<primeira origem>/app/residentes/<id>`; confere que nome, CPF e filename não aparecem no arquivo nem nos cabeçalhos, que o QR não muda ao renomear, que todos os perfis baixam, que inexistente é 404 sem dados e que `/app/residentes/<id>` sem sessão vai para `/entrar?retorno=…` e o retorno é aceito (`returnpath.py` e `returnPath.ts`).
- **Leitura com celular real (quickstart §3.7): não executada.** Fica recomendada para a passada manual da Phase 5, com etiqueta impressa e celular sem sessão.

## 3. Fechamento local (Phase 5, 2026-12-07)

Classes de evidência, sem misturar:

- **Local (automatizado):** pytest com PostgreSQL de teste 361/361 (nada ignorado), contratos 006 5/5 e travas 001–004/006 íntegras, Vitest 165/165, typecheck, lint, Ruff e build limpos.
- **E2E (Chromium, PostgreSQL `neonur_e2e`, `FILES_STORAGE=local`, contas fictícias):** `residents.spec.ts` 12/12 em 390/768/1440 (cadastro com foto, CPF e anexo; CPF repetido; perfil; QR com download e etiqueta em mídia de impressão; QR sem sessão → login → mesmo residente; inexistente; visibilidade do gestor → cuidador com `***********` e sem ações; cuidador no endereço de edição volta ao perfil; remover anexo com alerta; arquivar, filtro de arquivados, reativar; histórico). Suíte de acesso completa 51/51 e landing 54/54. Capturas em `screenshots/e2e/`. Rodado com `E2E_ACCESS_PORT=8777` porque a 8767 estava ocupada por outro programa da máquina.
- **Imagem:** `docker build` (commit `626a1f8` + mudanças locais da Phase 5) → 285 MB (antes 248 MB; +37 MB do `google-cloud-storage`, R-008); `scripts/smoke-image.py` aprovado; `/healthz` em menos de 10 s; sem banco `/api/residents` responde 503; `segno` e `google.cloud.storage` importam no contêiner.
- **Segurança:** `/security-review` do branch sem achado com confiança ≥ 8. Ponto informativo (confiança 4, integridade, não vazamento): quem não vê dados de um responsável ainda pode remover o responsável inteiro (`visibility.merge_contacts`), comportamento documentado como intencional.
- **Prévia na nuvem:** **não publicada**. Migração `0002` não aplicada; `provision.ps1 -Step preview-files` só em dry-run (comando conferido).
- **Produção:** **desligada** (sem `RESIDENTS_ENABLED`). Gate de dados reais (FR-041): backup de arquivos (ADR-011), banco maior, custo medido, revisão da senha mínima de 6 e contas reais da equipe.
- **Manual não executado:** leitura do QR com celular real, impressão física da etiqueta, câmera real, cronometragem SC-001 com pessoa que não desenvolveu, teclado e texto a 200% (quickstart §3.2, §3.7, §3.10). Recomendados antes de usar com a equipe.

## 4. Publicação na prévia (2026-12-07, com autorização do usuário)

- `infra/db.ps1 -Environment preview -Migrate` (conta `casaderepousobelotti@gmail.com`) → "Migrações aplicadas: 0002_residents" em `neonurhome_preview`.
- `provision.ps1 -Step preview-files -Execute` → revisão `neonurhome-preview-00015-7lb` com `FILES_STORAGE=gcs` e `FILES_BUCKET=app-casa-repouso-arquivos-teste`.
- `git push origin HEAD:main` (`51fe00d..fb276dc`) → CI `47905944414` (checks e deploy-preview com sucesso) → revisão `neonurhome-preview-00016-v74`, que manteve as variáveis `FILES_*`.
- Conferência remota: `/api/public/version` da prévia = commit `fb276dc`; `/api/residents` sem sessão = 401 (módulo ligado e banco com o esquema novo); `/app/residentes` sem sessão = 302 para `/entrar?retorno=/app/residentes`. Produção intacta: commit `51fe00d`.
- Pendente: leitura do QR com celular real na prévia e validação do usuário; `0002` no banco de produção antes da próxima promoção.

## 5. Convergência (Phase 6, 2026-12-07)

### Aviso de alterações não salvas (T034)

- `leaveGuard.ts`: links internos, logo, "Sair", voltar do navegador e fechar/recarregar a aba perguntam "Há alterações não salvas. Sair mesmo assim?"; a navegação depois de salvar não pergunta. `residents-leave.test.tsx` 5/5 e cenário no navegador em 390/768/1440.
- Registro: o wireframe mantém um rascunho em memória ao sair do formulário; a spec (edge case) pede o aviso antes de descartar, e foi isso que se implementou.

### Texto a 200% e teclado (T035, FR-038, SC-007) — automatizado, Chromium, 390/768/1440

- Texto a 200% (fonte raiz, o mesmo método do E2E da 001): lista, as 5 seções do cadastro, perfil com todas as seções abertas, QR e etiqueta sem rolagem horizontal. Capturas `screenshots/e2e/zoom-*`.
- Só teclado: cadastrar (foto alcançável, abas por setas, salvar), abrir o QR e alcançar "Imprimir etiqueta"/"Baixar QR", abrir e fechar o alerta de remoção (o foco volta), arquivar e filtro de arquivados.
- **Defeitos encontrados e corrigidos:** (1) no celular, a 200%, a seção Responsáveis criava rolagem horizontal; (2) **em qualquer tamanho de texto**, campos focados pelo teclado ficavam atrás da barra fixa "Salvar cadastro" (corrigido com `scroll-padding`; sem a correção o teste falha nas três larguras); (3) cartões de documento espremidos a 200% (viram 1 coluna; no tamanho normal seguem 2, D10); (4) números dos passos do QR fora do círculo.
- Observações não corrigidas: a 200% em 390 px, nomes muito longos quebram no meio da palavra no cabeçalho do perfil, as iniciais passam do círculo e a barra fixa de salvar ocupa grande parte da altura. Nada fica inacessível.
- Não coberto: leitor de tela, zoom de página do navegador e celular físico.

### Teste do usuário e SC-001 (T037)

- Testes do usuário relatados na conversa: no ambiente local ("Testei, funcinou", e depois "agora sim" sobre as validações). Na prévia, um cadastro fictício completo foi feito por Playwright pelo assistente (entrada `gestor.teste`; validações, máscaras, foto e PDF no Cloud Storage, perfil, endereço do QR); em seguida o usuário respondeu "testado pode deixar".
- **Leitura do QR com a câmera de um celular real: não confirmada** (o usuário não informou). Impressão física da etiqueta e câmera para a foto: idem.
- **SC-001 (menos de 2 minutos, no celular, com quem não desenvolveu): não medido.** Fica como medição a fazer com alguém da casa antes do uso real.
- As correções desta Phase 6 **não estão na prévia** (não houve commit nem push).
