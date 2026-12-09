# Catálogo de cuidados (010): armadilhas duráveis — 09/12/2026

- **Semente preguiçosa e E2E.** Os 10 modelos prontos entram uma vez por processo (`CareService._ready`) e uma vez por banco (marcador `care_catalog_seed`). Quem esvazia as tabelas de cuidados com o servidor em pé (o `scripts/dev/seed-access-e2e.py`) precisa semear de novo; o script faz isso com o mesmo código do servidor. Sem isso, todo teste depois do primeiro vê um catálogo vazio.
- **Chave de campo é ASCII.** `[A-Za-z][A-Za-z0-9_-]{0,47}`: dado de teste com acento na chave é recusado pela validação (`invalid-key`) antes de chegar ao servidor.
- **Barra de salvar fixa × foco.** O navegador só rola ao focar quando o controle sai da tela; um controle à vista, mas por baixo da barra fixa, fica coberto (`scroll-padding` não resolve). O editor rola sozinho no `focusin` quando a barra cobre o alvo. Vale para qualquer barra fixa nova.
- **Subir/Descer no celular.** O protótipo aprovado esconde esses botões; a FR-018 os exige por teclado e leitor de tela. Ficam fora da vista (clip, não `display:none`) e aparecem ao receber foco.
- **Efeito de montagem que fecha folha.** Um `useEffect([path])` que fecha uma folha também roda na montagem; sob carga o clique podia vir antes e o contrato 009 falhava de vez em quando. Feche só quando o caminho muda de fato.
- **Foco depois de erro assíncrono.** O alerta aparece antes do efeito de foco: em teste, afirme o foco com `waitFor`, nunca logo depois do `findBy`.
- **Menu ⋯ perto da barra inferior.** O popover da lista abre para cima quando não há espaço e fica acima da barra (z-index 25 > 20); senão o último cartão fica inacessível no celular.
- **Rolagem a 200%.** Abas e rodapés em linha estouram a largura do celular com `font-size: 200%`; use `flex-wrap` em vez de colunas fixas.
- O E2E de acesso regrava `.sdd/specs/004-acesso-equipe/e2e-results.json` e capturas de outras features: restaure com `git checkout` depois de rodar.
