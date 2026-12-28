# Newsletter

Un fichier `AAAA-MM-JJ.json` par numéro. Le nom du fichier est la date du numéro et son adresse : `/fr/newsletter/AAAA-MM-JJ`.

- `status: "draft"` : visible en local et sur les previews Vercel, jamais en production.
- `status: "published"` : visible en production après déploiement de `master`.

Format et règles : `lib/newsletter/issue.ts`. Un numéro invalide fait échouer le build.

```bash
npm run newsletter    # contrôle tous les numéros
```

## E-mail

`/api/newsletter/email` tourne toutes les 15 minutes par cron Vercel et envoie le numéro daté du jour à `NEWSLETTER_TO`, une seule fois, par Resend. Variables Vercel : `RESEND_API_KEY`, `NEWSLETTER_TO`, `CRON_SECRET`. L'adresse reste dans Vercel : ce dépôt est public. Le numéro 0 est exclu : il est parti à la main la veille de sa mise en ligne.
