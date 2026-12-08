# Lógica: cadastro passo a passo no celular (008, US1)

Fonte: spec US1, FR-006 a FR-014, FR-018, FR-031; protótipo aprovado `.docs/prototipos/residentes-celular/2-cadastro-novo.html` (proposta A). Código: `frontend/src/features/residents/ResidentWizardPage.tsx` (+ `wizard.ts` com as regras puras). Contrato: `frontend/tests/contracts/008-residentes-celular.test.tsx` (2 casos do passo a passo).

## Passos (ordem fixa)

| # | Chave | Item de visibilidade | Pergunta (rótulo do campo) | Tipo | Avança |
| --- | --- | --- | --- | --- | --- |
| 1 | `name` | — | "Qual é o nome completo do residente?" | texto, obrigatório | Continuar |
| 2 | `photo` | — | "Quer adicionar uma foto de {nome}?" | arquivo (câmera/galeria) | ao terminar o envio |
| 3 | `preferredName` | `preferredName` | "Como {nome} prefere ser chamado(a)?" | texto | Continuar |
| 4 | `birthDate` | `birthDate` | "Qual é a data de nascimento?" | `type="date"` (ISO) | Continuar |
| 5 | `sex` | `sex` | "Qual é o sexo?" | rádio (opções do catálogo) | sozinho |
| 6 | `cpf` | `cpf` | "Qual é o CPF?" | texto numérico, máscara | Continuar |
| 7 | `address` | `address` | "Qual é o CEP do endereço de {nome}?" | CEP + número + complemento (007) | Continuar |
| 8 | `room` | `room` | "Em qual acomodação {nome} vai ficar?" | texto | Continuar |
| 9 | `admissionDate` | `admissionDate` | "Qual é a data de entrada?" | `type="date"` | Continuar |
| 10 | `dependency` | `dependency` | "Qual é o grau de dependência?" | rádio | sozinho |
| 11 | `allergyStatus` | `allergies` | "{nome} tem alguma alergia?" | rádio; "Alergias informadas" abre "Quais?" | sozinho, exceto "Alergias informadas" |
| 12 | `contacts.name` | `contactName` | "Quem é o responsável por {nome}?" | texto | Continuar |
| 13 | `contacts.relationship` | `contactRelationship` | "Qual é o vínculo de {responsável} com {nome}?" | rádio: Filho(a), Cônjuge, Neto(a), Sobrinho(a), Outro (protótipo); "Outro" abre "Qual?" e grava o texto digitado | sozinho, exceto "Outro" |
| 14 | `contacts.phone` | `contactPhone` | "Qual é o telefone de {responsável}?" | `inputmode="tel"`, máscara | Concluir |

`{nome}` = o `preferredName` inteiro ou, sem ele, o primeiro nome de `name` (como no protótipo aprovado: "Cadastro de Dona Cida salvo"). Sem o nome do responsável salvo, as perguntas 13 e 14 são puladas (não há responsável sem nome). O rótulo acessível do campo é a própria pergunta (o contrato acha o nome por `getByLabelText('Qual é o nome completo do residente?')`, a data por `/data de nascimento/i`, o CPF por `/CPF/`, o nome de preferência por `/prefere ser chamad/i`, e o sexo pelo rádio `Feminino`).

**Passos ocultos (FR-013):** passo cujo item está em `list.hidden` (de `GET /api/residents`) não aparece e não conta em "n de N". Se `contactName` estiver oculto, os passos 12–14 somem juntos (sem nome não se cria responsável).

## Gravação (FR-008, Constitution V)

- Estado: `resident: ResidentView | null`, `index`, `value` (resposta na tela), `requestId` da ação em curso.
- **Passo 1:** `POST /api/residents {requestId, data: {name}}` — só o nome. Sucesso: guarda `resident`, novo `requestId`, avança.
- **Demais passos:** se `value` == valor salvo (`resident.data[...]`), avança **sem** gravar. Senão `PATCH /api/residents/{id} {requestId, version: resident.version, data: {<chave>: value}}` — **só aquela chave**. Sucesso: `resident = resposta`, novo `requestId`, avança.
- Responsável (12–14): `data: {contacts: [contato]}` com o contato visível inteiro (`{id?, name, relationship?, phone?}`), `id` do `resident.data.contacts[0]` quando já existe. Telefone vai só com dígitos.
- Endereço (7): `data: {address: cleanAddress(...)}` (mesma função do formulário). Busca e bloqueio do CEP pelo `useCepLookup` (chave `'resident'`); após preencher, mostra o resumo (rua, bairro, cidade/UF), "Corrigir endereço", "Número" e "Complemento". CEP não encontrado ou serviço fora: mostra os campos de endereço para preencher à mão.
- Foto (2): `shrinkPhoto` + `residentsApi.upload(id, 'photo', ...)`; durante o envio mostra andamento; falha mostra alerta e permite tentar de novo ou pular.
- **Pular:** com `value` vazio **e** nada salvo, o botão diz "Pular esta pergunta" e não grava nada. Se havia valor salvo e a pessoa apagou, o botão diz "Continuar" e grava a remoção (`{<chave>: ''}`).
- **Falha de rede** (`NetworkError`): não avança, mantém `value`, mostra `role="alert"`; o **mesmo** `requestId` é reenviado na nova tentativa da mesma resposta (o servidor não duplica). Se a pessoa mudar a resposta antes de tentar de novo, o PATCH leva um id novo; o POST do nome mantém o id e corrige o nome em seguida, se preciso (plan R-009).
- `invalid-field` / validação local (CPF, datas, telefone, nome com `format.ts`): mensagem na pergunta, não avança.
- `cpf-taken`: mensagem com o nome do residente existente e link para ele (como no formulário).
- `resident-changed`: recarrega o residente (`GET`), atualiza `version`, mantém `value` na tela e avisa para tentar de novo.

## Tela de cada passo (FR-009)

- Topo: "‹" (volta um passo; no passo 1 não aparece), título "Novo residente", "✓ Salvo" depois do passo 1, e "Cancelar" (antes de existir residente) ou "Sair" (depois); os dois voltam à lista.
- "Pergunta n de N" + barra de progresso.
- Rodapé fixo com o botão principal largo (`Continuar` / `Pular esta pergunta` / `Concluir`), visível com o teclado aberto (o rodapé fica no fluxo do viewport visual; conferir no celular real).
- Enter no campo = botão principal (um `<form>` por passo). Ao trocar de passo, o foco vai para o campo (ou para o grupo de rádios).
- Aviso de alterações não salvas (`useUnsavedChanges`) ligado quando `value` difere do salvo.

## Fim (FR-014)

Tela "Cadastro de {nome} salvo": percentual e "o que falta" (`resident.completion`, desenho D5), lista das seções com `filled de total` (Pertences e anexos mostra o que tem), "Abrir perfil de {nome}" (`/app/residentes/{id}`), "Cadastrar outro residente" (recomeça), e cada seção leva a `/app/residentes/{id}/editar?secao=<chave>`.

## Onde aparece

`AccessApp`: `/app/residentes/novo` renderiza `ResidentWizardPage` quando `useMediaQuery(MOBILE_QUERY)` é verdadeiro e `ResidentFormPage` caso contrário. `MOBILE_QUERY = '(max-width: 767.98px)'` (precisa conter `max-width`: o contrato simula o celular assim). Girar o aparelho ou alargar a janela no meio do passo a passo **não** troca para o formulário: a escolha é feita ao abrir a rota, e nada se perde (R-006). Lista, perfil e edição acompanham a largura ao vivo.
