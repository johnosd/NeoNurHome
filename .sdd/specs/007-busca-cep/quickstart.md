# Quickstart — 007-busca-cep

## 1. Pré-requisitos

Os da 006: Docker aberto, `.venv` pronto, `frontend/node_modules`. Rede com acesso a `viacep.com.br` para o cenário manual.

## 2. Verificações automáticas

```powershell
node scripts/check-contract-tests.cjs --slug 007-busca-cep
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<nome-novo>
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
.\.venv\Scripts\python.exe -m ruff check backend scripts/dev
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access   # usa o CEP falso; E2E_ACCESS_PORT se a 8767 estiver ocupada
```

## 3. Cenário manual (com o serviço real; só dados fictícios)

`.tools/start.sh --build`, entrar como gestor, "Cadastrar residente".

1. Digitar um CEP público conhecido (ex.: `01001-000`): endereço preenchido e cursor em "Número" em até 3 s (SC-002). Anotar o tempo.
2. Trocar por outro CEP: endereço trocado, número e complemento limpos.
3. Digitar um CEP inexistente (ex.: `99999-999`): aviso, nada muda, salvar funciona.
4. Desligar a rede e digitar um CEP: aviso de indisponibilidade; preencher à mão e conferir que nada se perde.
5. Responsável: o mesmo, e "Copiar endereço do residente" sem nova busca.
6. Cuidador e enfermeiro com o endereço oculto: sem campo, sem busca.
7. Celular (390 px), teclado e texto a 200%: avisos legíveis, sem rolagem horizontal.

## 4. Itens antes de publicar (só com autorização)

- Nenhuma migração e nenhum recurso de nuvem novo. O Cloud Run precisa conseguir sair para a internet (padrão do serviço).
- O push para `main` leva junto os commits locais ainda não enviados da 006 (convergência).
- Antes de dados reais: registrar no aviso de privacidade que o CEP é consultado em serviço de terceiro (gate FR-041 da 006).
- Produção continua desligada sem `RESIDENTS_ENABLED`; a `0002` da 006 segue pendente lá.
