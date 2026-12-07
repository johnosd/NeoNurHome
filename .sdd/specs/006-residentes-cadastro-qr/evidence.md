# Evidência — 006-residentes-cadastro-qr

## 1. Aprovação da proposta visual (T001)

- **2026-12-07:** o usuário aprovou o protótipo HTML `prototipo/index.html` (prints em `prototipo/prints/`) com as respostas "ótimo" e "siga". A primeira proposta em texto (maquete ASCII) foi recusada como formato ("não consigo visualizar"); a partir dela as propostas são HTML e prints.
- Decisões registradas: moldura da 004 com "Residentes" no menu (D9); campo oculto `***********` com "Oculto para o seu perfil" (D5); filtro Ativos/Arquivados e Arquivar/Reativar (D6); avisos de CPF repetido e de edição simultânea, alerta de remoção definitiva (D8); histórico recolhível (D7); documentos e contratos em cartões (D10, pedido do usuário); fotos da entrada em lista compacta com visualização ao tocar (D11, pedido do usuário); campos da ficha de admissão do cliente (D12, pedido do usuário); nome e foto sempre visíveis (D-001); módulo desligado em produção até o backup de arquivos.
- Ficha de admissão: o sistema substitui a ficha em papel; diagnóstico e antecedentes visíveis a todos os perfis.

## 2. QR do residente (Phase 2, US2)

- **2026-12-07, automatizado:** `backend/tests/test_residents_qr.py` decodifica o PNG baixado (só biblioteca padrão; o ambiente não tem leitor de QR) e compara módulo a módulo com a matriz do `segno` para `https://<primeira origem>/app/residentes/<id>`; confere que nome, CPF e filename não aparecem no arquivo nem nos cabeçalhos, que o QR não muda ao renomear, que todos os perfis baixam, que inexistente é 404 sem dados e que `/app/residentes/<id>` sem sessão vai para `/entrar?retorno=…` e o retorno é aceito (`returnpath.py` e `returnPath.ts`).
- **Leitura com celular real (quickstart §3.7): não executada.** Fica recomendada para a passada manual da Phase 5, com etiqueta impressa e celular sem sessão.
