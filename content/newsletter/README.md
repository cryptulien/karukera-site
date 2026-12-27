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

`.github/workflows/newsletter.yml` tourne quand un numéro arrive sur `master`. Il attend que la page soit en ligne, puis publie le fil sur X.
Il n'envoie rien tant que la variable de dépôt `NEWSLETTER_PUBLISH` ne vaut pas `on`.

Chaque envoi pose d'abord le tag `newsletter-x-AAAA-MM-JJ`. S'il existe déjà, rien ne part : un numéro ne peut pas être publié deux fois. Si un fil s'interrompt après son premier post, le tag reste et le job échoue : il faut finir ou supprimer le fil à la main.

Secrets : `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET`.

LinkedIn n'est pas automatisé : ses conditions d'API (§3.1) interdisent d'automatiser la publication. Le job prépare le texte, Julien le publie.
