# Evidências — 013 Observação por horário

## Protótipo aprovado (2026-12-10)

- `.docs/prototipos/rotina-compacta/index.html`, capturas 05 a 09 em `prints/`: quadro com "Editar", editor, "Observação deste horário · substitui", "Adicionar observação para este horário" e o cuidador só lendo.
- O usuário aprovou ("maravilha aprovado") e decidiu:
  - substitui a observação da associação só naquele horário;
  - só antes de concluir;
  - só hoje e ontem;
  - também na atividade pontual.

## Contratos

- 5 casos pytest travados em 2026-12-10, vermelhos pelo motivo esperado (campos e rota inexistentes).
- **Emenda R-006 (aprovada):** o fake de Logs da 010 descartava eventos de cuidados com o filtro por residente. O fake da 013 passou a aplicá-lo, como o PostgreSQL. O teste não mudou; a trava foi regravada.
- Resultado: 5/5 verdes.

## Testes

- Servidor: `test_care_task_notes.py` 13/13 com PostgreSQL (conformidade nos dois stores, rotas, Logs com antes e depois). A suíte inteira rodou depois das Phases 2 e 3: 792 verdes.
- Tela: `care-routine.test.tsx` com 5 casos da 013 (quadro, Adicionar com foco, limpar e Esc, versão velha, frase de Logs). Vitest 582.
- E2E (`care-routine.spec.ts`, último teste, `at(390, 1440)`):
  - o gestor troca a observação de um horário pelo popup;
  - o editor funciona a 320 px com texto a 200% só por teclado (Enter abre, Esc fecha só o editor);
  - o cuidador lê sem "Editar";
  - os Logs mostram a frase e o "Depois".
- Capturas em `screenshots/e2e/`. Os popups são capturados só na área visível, porque o popup é fixo e a página inteira o corta.

## Achado durante o E2E (T024)

- A 320 px com texto a 200%, o campo de texto do editor empurrava a coluna do popup para além da tela, e o X ficava parcialmente fora.
- Correção:
  - `.rt-dbody` e o editor com `grid-template-columns: minmax(0, 1fr)`;
  - `:where(.rt-obs-edit) > .care-q` sem largura mínima.
- Conferido na captura `editor-320-texto-200-width-390.png`.

## Prévia

- 2026-12-10: `0006_care_task_notes` aplicada em `neonurhome_preview` com autorização do usuário (`infra/db.ps1 -Environment preview -Migrate`, conta do cliente).

## Pendente

- SC-001 (até 30 s) e celular real: recomendação, não gate.
