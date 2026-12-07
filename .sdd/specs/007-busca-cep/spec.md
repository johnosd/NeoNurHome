# Feature Specification: Busca de endereço pelo CEP no cadastro do residente e dos responsáveis

**Feature Branch:** `007-busca-cep`  
**Created:** 2026-12-07  
**Status:** Especificada

## Context

No cadastro de residentes (feature 006), o endereço do residente e o de cada responsável são digitados campo a campo. O pedido do usuário: "como usuário quero que, ao digitar o CEP no cadastro, os campos sejam preenchidos, facilitando a velocidade do cadastro". A 006 deixou a consulta de CEP fora do escopo de propósito, e a tela diz hoje, como no wireframe, "Preenchimento manual; não depende de consulta de CEP". Esta feature revê essa decisão.

## Scope

### Included

- Preencher logradouro, bairro, cidade, estado/UF (e país, se vazio) a partir do CEP digitado.
- Os dois lugares com endereço no cadastro: o do residente e o de cada responsável.
- Cadastro novo e edição de cadastro existente.
- Avisos de busca em andamento, CEP não encontrado e serviço indisponível, com o preenchimento manual sempre possível.
- Consulta a um serviço gratuito e sem cadastro, deixando preparado o uso de um serviço pago como reserva ou substituto.

### Out of Scope

- Contratar, configurar ou ligar um serviço pago de CEP (só deixar preparado).
- Buscar o CEP a partir do endereço (busca inversa) e sugerir logradouros enquanto se digita.
- Mapa, geolocalização, distância ou conferência de que o número existe.
- Corrigir em lote endereços já cadastrados.
- Bloquear o salvamento quando o CEP não for encontrado.
- Preencher endereço em outras áreas (site público, gestão da equipe).

## Clarifications

### Sessão 2026-12-07

- Q: Quando buscar o endereço? → A: Assim que o CEP completar 8 dígitos, sem clicar em nada.
- Q: E se logradouro, bairro, cidade ou UF já estiverem preenchidos? → A: Substituir pelo endereço do novo CEP; limpar número e complemento só se o CEP mudou.
- Q: Qual serviço externo é aceito (recebe apenas o CEP)? → A: Gratuito e sem cadastro, "deixar preparado para fallback para serviço pago".
- Q: O que colocar no lugar do texto "Preenchimento manual; não depende de consulta de CEP"? → A: Remover o texto (muda o wireframe; autorizado).
- Q: CEP único de cidade (sem rua nem bairro): o que fazer com a rua e o bairro da tela? → A: Manter o que estiver; preencher cidade e UF.
- Q: O cursor vai sozinho para "Número" depois de preencher? → A: Sim.
- Q: Preencher "País" com "Brasil"? → A: Sim, se estiver vazio.
- (Após o teste local) Pedido: "devemos bloquear os campos preenchidos a fim de evitar erros nos endereços".
- Q: Se o serviço trouxer algo errado, como corrigir? → A: Botão "Corrigir endereço" que libera aquele endereço.
- Q: Cadastro já salvo abre liberado ou bloqueado? → A: Bloqueado se tiver CEP.

## Divergências do wireframe (exigem permissão do usuário)

| ID | No wireframe | Proposta desta spec | Situação |
| --- | --- | --- | --- |
| D1 | Texto "Preenchimento manual; não depende de consulta de CEP" no endereço do residente | Remover o texto | **Autorizada** em 2026-12-07 |
| D2 | Endereço sem consulta de CEP: nenhum aviso junto do campo, cursor parado | Preenchimento automático, cursor levado ao próximo campo a completar | **Pedida pelo usuário** em 2026-12-07 |
| D3 | Não existem os avisos de busca, CEP não encontrado e serviço indisponível | Linha de aviso curta junto do campo CEP | Comportamento pedido; **desenho a aprovar** (protótipo ou capturas) antes de implementar |
| D4 | Campos de endereço sempre editáveis | Campos preenchidos pelo CEP ficam bloqueados, com "Corrigir endereço" abaixo do CEP | Comportamento **pedido** em 2026-12-07; desenho a aprovar |

## User Scenarios & Testing

### User Story 1 - Preencher o endereço do residente pelo CEP (Priority: P1)

Gestor ou enfermeiro digita o CEP no cadastro do residente e o endereço aparece preenchido, restando informar o número (e o complemento, se houver).

**Independent Test:** em um cadastro novo, digitar um CEP conhecido e conferir logradouro, bairro, cidade, UF e país preenchidos e o cursor em "Número", sem nenhum clique além da digitação; salvar e conferir o endereço no perfil.

**Acceptance Scenarios:**

1. **Given** o endereço vazio, **When** o usuário digita os 8 dígitos de um CEP existente, **Then** logradouro, bairro, cidade e UF são preenchidos, país recebe "Brasil" e o cursor vai para "Número".
2. **Given** a busca em andamento, **When** o usuário olha o campo, **Then** vê que o endereço está sendo buscado e pode continuar usando o formulário.
3. **Given** um endereço preenchido de um CEP anterior, **When** o usuário troca o CEP por outro existente, **Then** logradouro, bairro, cidade e UF passam a ser os do novo CEP, e número e complemento são limpos.
4. **Given** campos preenchidos pela busca (bloqueados), **When** o usuário toca em "Corrigir endereço" e corrige qualquer um deles, **Then** a correção é mantida e salva.
5. **Given** um CEP que não existe, **When** digitado, **Then** aparece um aviso claro, nenhum campo é alterado e é possível preencher à mão e salvar.
6. **Given** o serviço de CEP fora do ar ou demorando demais, **When** o usuário digita o CEP, **Then** aparece um aviso de que não foi possível buscar agora, nenhum campo é alterado e o cadastro segue normalmente.

### User Story 2 - Preencher o endereço dos responsáveis pelo CEP (Priority: P2)

O mesmo preenchimento no endereço de cada responsável, sem interferir no endereço do residente nem no de outro responsável.

**Independent Test:** com dois responsáveis, digitar um CEP diferente em cada um e conferir que cada bloco recebe o seu endereço.

**Acceptance Scenarios:**

1. **Given** o endereço de um responsável, **When** o CEP é completado, **Then** só aquele bloco é preenchido, com as mesmas regras da história 1.
2. **Given** o botão "Copiar endereço do residente", **When** usado, **Then** o endereço é copiado como está, sem nova busca.
3. **Given** um responsável removido enquanto a busca do endereço dele está em andamento, **When** a resposta chega, **Then** nada muda nos demais.

### User Story 3 - Poder acrescentar um serviço pago sem mudar as telas (Priority: P3)

O responsável pelo sistema pode, mais tarde, usar um serviço pago como reserva quando o gratuito falhar, ou no lugar dele, sem mudança no cadastro.

**Independent Test:** com um serviço de teste no papel de reserva, derrubar o principal e conferir que o endereço continua sendo preenchido, sem diferença na tela.

**Acceptance Scenarios:**

1. **Given** um serviço de reserva configurado, **When** o principal está indisponível ou não responde a tempo, **Then** a reserva é consultada e o endereço é preenchido.
2. **Given** o principal respondendo que o CEP não existe, **Then** a reserva não é consultada.
3. **Given** nenhuma reserva configurada (situação desta entrega), **When** o principal falha, **Then** vale o aviso da história 1, cenário 6.

### Edge Cases

- **CEP incompleto:** nada é buscado; a conferência de 8 dígitos ao sair do campo continua como hoje.
- **CEP colado com ou sem traço:** vale como digitado.
- **CEP alterado antes da resposta:** só a resposta do CEP que está no campo é aplicada.
- **Campo editado durante a busca:** o que o usuário digitou depois de iniciar a busca não é sobrescrito.
- **Cursor já em outro campo quando a resposta chega:** o cursor não é movido.
- **CEP único de cidade:** preenche cidade e UF; mantém logradouro, bairro, número e complemento; o cursor vai para o logradouro, se vazio, ou para o número.
- **Abrir um cadastro existente:** não dispara busca; o endereço salvo só muda se o usuário alterar o CEP.
- **Digitar de novo o mesmo CEP:** não apaga número nem complemento.
- **Primeiro CEP em endereço sem CEP:** número e complemento já digitados são mantidos.
- **Endereço oculto para o perfil:** o campo continua bloqueado (`***********`) e nenhuma busca acontece.
- **Cuidador (somente leitura):** não há busca.
- **Resultado com informação faltando** (por exemplo, sem bairro): preenche o que veio e mantém o restante.
- **Preenchimento automático é alteração:** conta como alteração não salva, com o mesmo aviso ao sair.

## Requirements

### Functional Requirements

- **FR-001**: Ao completar 8 dígitos em um campo de CEP do cadastro (residente ou responsável), o sistema DEVE buscar o endereço correspondente sem exigir outra ação.
- **FR-002**: Com o endereço encontrado, o sistema DEVE preencher logradouro, bairro, cidade e estado/UF com os dados do CEP, substituindo o que houver nesses campos, e preencher o país com "Brasil" apenas se estiver vazio.
- **FR-003**: Informação que o CEP não traz NÃO DEVE apagar o que está no campo.
- **FR-004**: Número e complemento DEVEM ser limpos somente quando o endereço já tinha um CEP completo diferente e o novo CEP trouxe logradouro; nos demais casos são mantidos.
- **FR-005**: Depois de preencher, se o cursor ainda estiver no campo CEP, o sistema DEVE levá-lo ao logradouro, quando vazio, ou ao número.
- **FR-006**: Os campos preenchidos DEVEM seguir as validações existentes do cadastro e poder ser corrigidos por quem edita (ver FR-019).
- **FR-007**: Durante a busca, o sistema DEVE indicar que está buscando, sem bloquear o formulário nem o botão "Salvar cadastro".
- **FR-008**: CEP não encontrado e serviço indisponível DEVEM ter avisos distintos, anunciados para leitores de tela, sem alterar campos e sem impedir o salvamento.
- **FR-009**: A espera pela resposta DEVE ter limite; passado o limite, vale o aviso de indisponibilidade.
- **FR-010**: Uma resposta atrasada ou de um CEP que já não está no campo NÃO DEVE alterar nada, e um campo editado pelo usuário depois do início da busca NÃO DEVE ser sobrescrito.
- **FR-011**: A busca de um endereço DEVE afetar somente o bloco de onde partiu.
- **FR-012**: Apenas usuários autenticados que podem editar o endereço (gestor e enfermeiro, com o campo visível para o perfil) DEVEM conseguir acionar a busca; a regra vale no servidor.
- **FR-013**: Somente o CEP DEVE ser enviado ao serviço externo: nenhum nome, identificador de residente, de usuário ou outro dado do cadastro.
- **FR-014**: O sistema DEVE permitir acrescentar um serviço pago como reserva, ou trocar o serviço, sem mudança nas telas; a reserva só é consultada quando o principal falha ou não responde, nunca quando ele informa que o CEP não existe. Nesta entrega só o serviço gratuito é usado.
- **FR-015**: A falha ou a ausência do serviço de CEP NÃO DEVE impedir o uso de nenhuma outra parte do sistema, inclusive o cadastro manual do endereço.
- **FR-016**: O texto "Preenchimento manual; não depende de consulta de CEP" DEVE ser removido (D1).
- **FR-017**: Os avisos junto do campo CEP DEVEM ter o desenho aprovado pelo usuário antes da implementação (D3) e funcionar em 390, 768 e 1440 px, com teclado e texto a 200%.
- **FR-018**: A feature segue a condição de disponibilidade dos residentes: onde o módulo está desligado (produção), a busca também não existe.
- **FR-019**: Logradouro, bairro, cidade, estado/UF e país preenchidos a partir do CEP DEVEM ficar bloqueados para edição; número e complemento ficam sempre livres, e o campo que o CEP não trouxe continua livre. Um comando "Corrigir endereço" DEVE liberar os campos daquele endereço. Ao abrir um cadastro salvo com CEP completo, os campos preenchidos entre esses cinco abrem bloqueados. Enquanto o CEP do campo for diferente daquele que preencheu o endereço, nada fica bloqueado. Vale para o residente e para cada responsável.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Para um CEP existente, o usuário informa o endereço completo digitando só o CEP e o número (mais o complemento, se houver), contra seis campos hoje (CEP, logradouro, número, bairro, cidade e UF).
- **SC-002**: Com o serviço respondendo normalmente, o endereço aparece em até 3 segundos depois do último dígito, conferido na prévia.
- **SC-003**: Em 100% dos testes de falha (CEP inexistente, serviço fora do ar, demora, resposta atrasada), nenhum dado digitado é perdido e o cadastro pode ser salvo.
- **SC-004**: Em 100% dos testes, a consulta externa contém apenas o CEP.
- **SC-005**: Um serviço de reserva de teste assume quando o principal falha, sem nenhuma alteração nas telas.
- **SC-006**: Contratos travados das features anteriores íntegros e suítes de frontend e backend verdes.

## Assumptions

- A busca cobre apenas CEPs brasileiros; endereço de outro país continua manual.
- O serviço gratuito não tem garantia de disponibilidade nem contrato; o preenchimento manual é o caminho de reserva do usuário.
- A escolha do serviço gratuito e de como o sistema se conecta a ele é decisão do planejamento, observando a privacidade (FR-013) e o teto de custo do projeto.
- Os testes automatizados usam um serviço simulado e não dependem do serviço real.
- O endereço continua guardado como hoje; não há campo novo nem registro de que veio de busca, e o histórico de alterações do cadastro já cobre as mudanças.
- Gestor e enfermeiro continuam como em 006: quem tem o endereço oculto não vê nem preenche.

## Dependencies

- **Feature 006 (residentes):** formulário de cadastro, campos de endereço, visibilidade por perfil, validações e máscaras (D13) e aviso de alterações não salvas.
- **Feature 004 (acesso):** sessão e perfis.
- **Serviço externo de CEP:** novo ponto de integração (Constitution II: fronteira com fornecedor).
- **Regra "mostrar estrutura antes":** os avisos junto do CEP são mostrados em protótipo ou capturas antes de implementar.

## References

- [Spec da 006](../006-residentes-cadastro-qr/spec.md) (FR-003, "Fora de Escopo", D13)
- [Contrato da API de residentes](../006-residentes-cadastro-qr/contracts/residents-api.md)
- `.planning/backlog.md`, ideia "Busca do endereço pelo CEP" (origem: teste local da 006, 2026-12-07)
- [Wireframes V6](../../../.docs/design-system/wireframes/wireframes-casa-belotti.html), rota `#resident-new`
