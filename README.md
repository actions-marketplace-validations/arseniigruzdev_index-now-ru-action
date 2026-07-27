# GitHub Action Index‑Now.ru

Action отправляет URL после сборки или деплоя, ставит отслеживаемую Sitemap на проверку и по явному флагу запускает платный облачный краулинг‑аудит.

```yaml
name: Уведомить об изменениях

on:
  push:
    branches: [main]

jobs:
  index:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: arseniigruzdev/index-now-ru-action@v1
        with:
          api-token: ${{ secrets.INDEX_NOW_RU_API_TOKEN }}
          site-id: ${{ vars.INDEX_NOW_RU_SITE_ID }}
          url-file: changed-urls.txt
```

Платный краулинг включается отдельно:

```yaml
          start-crawl-audit: "true"
          crawl-max-depth: "20"
```

API‑ключ необходимо хранить в GitHub Actions Secret. Возможности и лимиты определяются облачным API, а успешная отправка не гарантирует включение страницы в поисковый индекс.

Документация: [интеграция GitHub Actions](https://index-now.ru/integrations/github-action?utm_source=github&utm_medium=referral&utm_campaign=integrations) ·
[REST API](https://index-now.ru/api-docs?utm_source=github&utm_medium=referral&utm_campaign=developers) ·
[тарифы](https://index-now.ru/pricing?utm_source=github&utm_medium=referral&utm_campaign=developers).
