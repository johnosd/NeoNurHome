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
