# Proposta visual — 006-residentes-cadastro-qr (gate T001)

A proposta é o **protótipo HTML** `prototipo/index.html` (abrir no navegador; seletores "Tela" e "Ver como" para cada perfil; contorno laranja = o que muda em relação ao wireframe V6) e os **prints** em `prototipo/prints/` (390 e 1440 px). O usuário não usa maquetes em texto (pedido de 2026-12-07).

- Gerar de novo: `.venv/Scripts/python.exe .sdd/specs/006-residentes-cadastro-qr/prototipo/build.py` (usa `template.html`, o catálogo real e um QR real com dados fictícios).
- Capturas do wireframe original: `screenshots/wireframe-*-{390,1440}.png`.

Divergências mostradas: D1 (só o QR no acesso rápido), D2 (imprimir/baixar QR e etiqueta), D3 (sem textos de demonstração), D4 (cuidador sem editar), D5 (campo oculto `***********` e tela "Visibilidade dos campos"), D6 (filtro e arquivar/reativar), D7 (histórico de alterações), D8 (avisos de CPF repetido e edição simultânea, alerta de remoção), D9 (moldura da 004 com "Residentes" no menu).

Aprovação: registrar em `evidence.md` (data, forma, escolhas).
