# Lógica — consentimento e medição

Arquivos: `frontend/src/features/consent/{consent.ts, measurement.ts, CookieConsent.tsx}` (stubs) e um hook `useMeasurement` no mesmo diretório. **Só `measurement.ts` conhece gtag e os IDs do Google** (Constitution II). Os componentes da landing não importam nada do Google; o `LandingPage` só usa o hook e o aviso.

## Ativação (FR-009)

```ts
const config = !site.preview && site.measurement ? site.measurement : null;
```

Com `config === null`: nenhum aviso, nenhum botão "Preferências de cookies", nenhuma leitura de escolha e nenhum listener. A escolha salva é **ignorada** (contrato C05: aceite salvo em produção não vaza para a prévia).

## Máquina de estados do hook `useMeasurement(config)`

```text
mount:
  choice = readConsent(localStorage ou null, new Date())
  bannerOpen = choice === null
  se choice === 'granted' → startMeasurement(config)
  instala listener de clique (sempre que config != null; ele mesmo checa o consentimento)
accept():  writeConsent('granted'); bannerOpen=false; startMeasurement(config)
reject():  writeConsent('denied');  bannerOpen=false; se estava granted → stopMeasurement(config)
reopen():  bannerOpen=true   (botão "Preferências de cookies" no rodapé, FR-013)
unmount:   remove o listener   ← obrigatório: o C04 remonta e conta exatamente 1 evento por clique
```

- O consentimento atual é lido de uma `ref` atualizada pelo hook, nunca de um valor capturado na criação do listener.
- O acesso a `localStorage` fica em `try/catch`. Sem armazenamento, o aviso reaparece em toda visita e nada é medido sem aceite (Edge Case).

## `readConsent` / `writeConsent` (R4)

- Chave `belotti-consent-v1`, valor `{"choice":"granted"|"denied","at":"<ISO>"}`.
- Ausente, JSON inválido, `choice` desconhecido, `at` inválido, `at` no futuro ou `now - at > 183 dias` → `null`.

## `startMeasurement(config)` — idempotente pelo DOM, sem estado de módulo

```ts
const w = window as any;
w.dataLayer = w.dataLayer || [];
w.gtag = w.gtag || function gtag() { w.dataLayer.push(arguments); }; // arguments, NÃO array (R6)
w[`ga-disable-${config.ga4Id}`] = false;
if (!document.querySelector('script[data-measurement="gtag"]')) {
  w.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'granted',
                                 ad_user_data: 'granted', ad_personalization: 'denied' });
  const s = document.createElement('script');
  s.async = true; s.dataset.measurement = 'gtag';
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.ga4Id)}`;
  document.head.appendChild(s);
  w.gtag('js', new Date());
  w.gtag('config', config.ga4Id);
  w.gtag('config', config.adsId);
} else {
  w.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted' });
}
```

- **Nunca guarde `dataLayer` nem "já carregado" em variável de módulo.** Os testes limpam `window.dataLayer` e os `<script>` entre casos, e o C04 exige exatamente um `<script>` após remontar.
- Não usar script inline (CSP `script-src` sem `'unsafe-inline'`).

## `stopMeasurement(config)` (revogação, FR-013)

1. `gtag('consent','update', {analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'})`, se `gtag` existir.
2. `window['ga-disable-<ga4Id>'] = true`.
3. Remover cookies `_ga`, `_ga_*`, `_gcl_au`, `_gcl_aw`, `_gcl_gb`: para cada nome, gravar com `Max-Age=0; path=/` sem domínio, com `domain=<hostname>` e com `domain=.<domínio registrável>` (o host sem o primeiro rótulo quando houver 3 ou mais rótulos; para `casaderepousobelotti.com.br`, usar o próprio host).
4. O listener deixa de enviar eventos porque o consentimento passa a ser `denied`. O `<script>` já carregado pode permanecer; com consentimento negado e `ga-disable` ativo ele não coleta. A partir da próxima visita ele não é carregado.

## Listener de clique (FR-014/FR-015)

- Um listener `click` em `document`, fase de captura, instalado pelo hook e removido no unmount.
- Alvo: `(event.target as Element).closest('a[href^="https://wa.me/"]')`. Cobre topo, cabeçalho, flutuante e contato, e cobre o Enter do teclado (o navegador dispara `click`).
- Só com consentimento `granted` e `gtag` definido:
  ```ts
  gtag('event', 'whatsapp_click', { link_location: <'header'|'hero'|'floating'|'contact'|'other'> });
  gtag('event', 'conversion', { send_to: `${adsId}/${adsConversionLabel}`, transport_type: 'beacon' });
  ```
  `link_location` vem de `data-cta` no link. Os CTAs novos recebem `data-cta`. O link de contato não tem esse atributo (é o componente da 001), então vale `'other'`, ou o executor acrescenta `data-cta="contact"` sem mudar `href` nem nome.
- **Nunca** chamar `preventDefault`, `stopPropagation`, `await` ou `window.open`: o contrato C04 exige que `fireEvent.click` retorne `true`. Envolver as chamadas em `try/catch`, porque falha de medição não pode ter efeito visível.

## `CookieConsent` (FR-010, SC-009)

- `<section role="region" aria-label="Aviso de cookies">`, fixo na base da viewport, **sem** `aria-modal`, sem prender o foco nem bloquear rolagem.
- Texto curto, link "Política de privacidade" → `/privacidade` (nome contém "privacidade"), botões "Recusar" e "Aceitar" com o mesmo estilo/tamanho (classes iguais), alvo ≥ 44 px.
- Ao abrir por "Preferências de cookies", mover o foco para o aviso. Ao fechar, devolver o foco ao botão que o abriu.
- Rodapé (`<footer>` = `contentinfo`): botão "Preferências de cookies" só com `config != null`. Link "Privacidade" → `/privacidade` sempre que `site.privacy` existir.
