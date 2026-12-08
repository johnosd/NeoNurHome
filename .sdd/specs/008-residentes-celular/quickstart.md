# Quickstart: verificação da 008 (residentes no celular)

## 1. Pré-requisitos

- PostgreSQL local (`docker compose -f docker-compose.dev.yml up -d db`), migrações aplicadas, gestor fictício (CLAUDE.md, feature 004).
- `npm.cmd --prefix frontend run build` e o servidor local com `FILES_STORAGE=local`, `CEP_BASE_URL` do CEP falso (`python scripts/dev/fake-cep.py`) ou ViaCEP.
- Só dados fictícios.

## 2. Checagens automáticas

```powershell
npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_008_residentes_celular.py --basetemp=.test-tmp/<novo>
node scripts/check-contract-tests.cjs --slug 008-residentes-celular
npm.cmd --prefix frontend test; npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint
cd frontend; npm.cmd run test:e2e:access
```

## 3. Ponta a ponta (navegador em 390 px ou celular real)

1. Entrar como gestor; em Residentes, conferir busca numa linha, abas com contagem, alternar lista/cards, recarregar (modo mantido), ＋ no canto.
2. Tocar ＋: responder o nome → "✓ Salvo"; pular a foto; responder nascimento, sexo (avança sozinho), CPF, CEP (endereço preenchido, número), acomodação, entrada, grau, alergias, responsável, vínculo e telefone; conferir a tela final com o percentual e o que falta.
3. Começar outro cadastro, responder só o nome e a data e tocar "Sair": na lista, "Cadastro incompleto · n%".
4. Desligar a rede (DevTools) num passo e tocar "Continuar": aviso, resposta mantida; religar e repetir: avança sem duplicar.
5. No perfil: cartão com foto, nome e QR sem rolar; menu ⋯ com histórico e arquivar (com confirmação); "Editar" de Saúde abre a sanfona só com Saúde aberta; contagem muda ao preencher; "Salvar".
6. Entrar como enfermeiro (CPF oculto): o mesmo percentual; "o que falta" sem "CPF" e com "e mais 1 item que seu perfil não vê" quando faltar o CPF.
7. Em 1440 px: lista e cadastro como antes (só a etiqueta nova); perfil novo; "Editar" de seção abre a aba certa.

## 4. Só no celular real

- Com o teclado aberto, o botão principal do passo a passo continua visível e o campo não fica escondido.
- SC-001: cadastrar os 14 itens em até 4 minutos (cronometrar e registrar em `evidence.md`).
- Câmera no passo da foto.

## 5. Antes de publicar

- Commit e envio à prévia só com pedido do usuário; sem migração nova; produção continua sem residentes.
- Travas 001–008 íntegras no CI.
