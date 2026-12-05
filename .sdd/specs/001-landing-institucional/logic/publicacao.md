# Lógica de liberação de conteúdo

Este arquivo fixa o limite entre prévia técnica e publicação oficial, não um sistema de assinatura ou autorização clínica.

## Contratos existentes

`getPublicationIssues(candidate: PublicationCandidate): string[]`, em `frontend/src/features/landing/publication.ts`, é função pura e ainda retorna stub. Implementar sem DOM, rede, filesystem ou SDK. Resultado vazio indica que as condições verificáveis da configuração foram atendidas; não comprova aprovação humana.

Motivos estáveis mínimos: `content-not-approved`, `missing-institution-content`, `invalid-contact`, `missing-branding`, `missing-public-media`, `unsafe-media-path`. Retornar motivos sem dados sensíveis. O contrato C03 exige `content-not-approved` quando não há confirmação/referência; os demais motivos terão testes complementares.

```text
issues = []
se approval.confirmed não for true ou reference estiver vazia:
    adicionar content-not-approved
validar campos institucionais, contato, logos e mídia obrigatórios
validar caminhos públicos e impedir destinos arbitrários
retornar motivos distintos
```

## Autoridades e ordem

1. O CLI `frontend/scripts/check-publication.mjs` lê o candidato, aplica a função pura e confere existência/localização dos assets e da referência de aprovação. Saída 1 em recusa; não registrar o JSON completo.
2. O backend faz validação equivalente e independente no startup de produção. O frontend e o CLI NÃO são fronteira suficiente de autorização para servir um perfil inválido.
3. `APP_STAGE` determina o modo; nunca liberar produção porque o navegador ou o arquivo declarou `preview=false`.
4. A resposta pública contém somente a projeção `site`, com `preview` calculado. Não expor aprovação ou configurações técnicas internas.
5. A conferência humana valida que os materiais reais correspondem ao registro. Não fabricar aprovação para satisfazer o CLI.

Implementar testes complementares sobre os mesmos cenários de configuração nos dois lados; divergência de regra bloqueia produção. Não criar banco, fila, assinatura eletrônica, painel de aprovação ou processo externo só para esse controle.

## Prévia e mídia

Na prévia, contato null não produz link ativo e a página informa “Contato em preparação”. O aviso global é “Prévia de validação”. Vídeo não impede navegação: capa permanece como alternativa em bloqueio, falha ou movimento reduzido. Não substituir mídia pendente por imagem de outra instituição ou dados de residentes.
