# Newsletter

Un fichier `AAAA-MM-JJ.json` par numéro. Le nom du fichier est la date du numéro et son adresse : `/fr/newsletter/AAAA-MM-JJ`.

- `status: "draft"` : visible en local et sur les previews Vercel, jamais en production.
- `status: "published"` : visible en production après déploiement de `master`.

Format et règles : `lib/newsletter/issue.ts`. Un numéro invalide fait échouer le build.

```bash
npm run newsletter -- check                 # contrôle tous les numéros
npm run newsletter -- preview 2026-12-29    # affiche le fil X et le texte LinkedIn, n'envoie rien
```

## Publication

`.github/workflows/newsletter.yml` tourne quand un numéro arrive sur `master`. Il attend que la page soit en ligne, puis publie sur X.

- Secret `UPLOAD_POST_API_KEY` : envoi par Upload-Post, avec `social.x_court` (un ou deux posts sans lien ; l'offre gratuite limite X à 0,04 $ par jour et retire les liens).
- Sinon, secrets `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET` : envoi direct du fil `social.x`, avec liens.
- Aucun secret : essai à blanc.

LinkedIn n'est jamais envoyé tout seul : ses conditions d'API (§3.1) interdisent d'automatiser la publication, y compris par un service tiers. Julien donne son accord pour chaque numéro, puis on écrit la date de ce numéro dans `content/newsletter/linkedin-ok.txt` et on pousse sur `master`.

Chaque envoi pose d'abord le tag `newsletter-<réseau>-AAAA-MM-JJ`. S'il existe déjà, rien ne part : un numéro ne peut pas être publié deux fois. Si l'issue d'un envoi est incertaine, le tag reste et le job échoue : il faut vérifier sur le réseau avant de supprimer le tag.

## E-mail

`/api/newsletter/email` tourne toutes les 15 minutes par cron Vercel et envoie le numéro daté du jour à `NEWSLETTER_TO`, une seule fois, par Resend. Variables Vercel : `RESEND_API_KEY`, `NEWSLETTER_TO`, `CRON_SECRET`. L'adresse reste dans Vercel : ce dépôt est public.
