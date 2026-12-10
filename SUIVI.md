# Spark v3 · suivi investisseurs

Le site (landing + app d'investissement) et l'outil de suivi tournent dans un seul Worker Cloudflare (`sparkv3`, compte Omega) avec une base D1 (`sparkv3-db`).

- Site : https://app.justspark.fun (secours : https://sparkv3.omega-b7d.workers.dev)
- Outil de suivi : `/app` (Ma semaine, Projets, page projet en 3 niveaux, Rapport hebdo, Alertes, Réglages)
- Pilotage : `/app/admin` (jeton `ADMIN_TOKEN`, dans `.dev.vars`)

## Comment ça tourne

Un cron toutes les 10 minutes lance `worker/scheduler.ts`. Chaque passage a un budget de 45 appels externes et reprend là où le précédent s'est arrêté.

| Rythme | Ce qui est fait |
|---|---|
| 10 min | tri du bruit, thèmes, score, alertes, envoi des alertes |
| 1 h | chiffres 01Resolved des projets suivis, propositions, tous les nouveaux tweets des comptes projet et équipe (on remonte page par page jusqu'au dernier tweet déjà enregistré), canal Telegram public |
| 3 h | recherche X : ce que les autres comptes disent du projet, depuis le dernier post enregistré, puis tri du bruit par nos propres règles ; chiffres des autres projets du catalogue ; prix journaliers CoinGecko des coins du catalogue, chaque coin toutes les 6 h (si `COINGECKO_API_KEY` est là) |
| jour | catalogue (5 h UTC), snapshot holders + données 01Resolved (6 h), conviction, Helius (7 h) |
| semaine | résumés IA par projet et brouillon du rapport (lundi 7 h UTC) |

Le rapport reste en **brouillon** tant que personne ne l'a validé sur `/app/report` (connecté avec le jeton admin). Après validation, le bouton « Envoyer aux abonnés » l'envoie sur Telegram et par e-mail.

## Clés

Toutes les clés sont des secrets du Worker (`wrangler secret put NOM`) et, en local, dans `.dev.vars`, qui n'est jamais commité.

| Secret | Rôle | État |
|---|---|---|
| `RESOLVED_API_KEY` | 01Resolved (300 requêtes/min, expire le 31/12/2026) | en place |
| `TWITTERAPI_KEY` | TwitterAPI.io : comptes projet et équipe, recherche X (0,15 $ pour 1 000 tweets, 0,00015 $ minimum par appel) | en place |
| `HELIUS_API_KEY` | Helius | en place |
| `COINGECKO_API_KEY` | CoinGecko : historique journalier des prix du graphique prix / NAV (clé démo gratuite : 30 appels/min, 10 000/mois, 1 an d'historique, ~6 mois de bougies par pool). Avec une clé payante, ajouter `COINGECKO_PRO=1` | **à ajouter** |
| `ADMIN_TOKEN`, `INGEST_TOKEN` | admin du site, envoi des messages Telegram par le collecteur | générés, en place |
| `ANTHROPIC_API_KEY` | résumés IA (Claude). Sans elle, résumé sans IA bien plus pauvre | en place |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | bot de notifications | **à ajouter** |
| `RESEND_API_KEY`, `EMAIL_FROM` | e-mails | **à ajouter** |

Les clés 01Resolved, TwitterAPI et Helius sont passées par une conversation : **elles sont à régénérer**, puis à remettre avec `wrangler secret put`.

### Brancher le bot Telegram

1. Créer le bot avec @BotFather, puis lancer `wrangler secret put TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (sans @) et `TELEGRAM_WEBHOOK_SECRET` (une chaîne aléatoire).
2. Déclarer le webhook :
   `curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://app.justspark.fun/api/telegram/webhook&secret_token=<SECRET>"`

### Groupes Telegram privés

Voir `collector-telegram/README.md`. Le collecteur tourne sur une machine à part (l'ordinateur de Mathis pour le PoC). La session Telegram reste sur cette machine : jamais dans la base, jamais sur GitHub.

## Graphique prix / NAV (CoinGecko + 01Resolved)

La page projet affiche le prix CoinGecko avec la NAV par token de 01Resolved par-dessus (ligne verte en pointillés) : l'écart entre les deux est la prime. L'utilisateur choisit bougies ou ligne, jour / semaine / mois, 3 mois ou tout.

- Collecte : tâche `prices` (`worker/sources/coingecko.ts`), lancée toutes les 3 h, chaque coin mis à jour toutes les 6 h, table `price_daily` (migration 0007). La première fois pour un coin, elle remonte l'historique : 1 an de clôtures journalières tous marchés (`src = 'agg'`, sans mèches), puis les bougies complètes du pool principal du coin (`src = 'pool'`, ~6 mois en clé démo) qui remplacent les clôtures. Ensuite, seuls les derniers jours sont mis à jour. Un coin sans pool garde sa clôture journalière à jour.
- Pool principal : le plus profond sur Solana, revérifié chaque semaine (cache `cgpool:<slug>`).
- Limite : 25 appels/min par instance pour rester sous les 30/min de la clé démo ; au-delà, la tâche reprend au passage suivant. Coût : ~1 appel par coin toutes les 6 h, soit ~5 300 appels/mois pour 42 coins, la moitié de la limite mensuelle de la clé démo (10 000). Au-delà de ~80 coins, passer à une clé payante (`COINGECKO_PRO=1`) ou espacer.
- NAV : historique `chartAll` de 01Resolved (depuis l'ICO), une valeur par jour.
- Tant que la table est vide (clé absente, migration pas appliquée), la page garde l'ancien graphique 01Resolved sur 3 mois.

## Application installable (PWA)

- `public/manifest.webmanifest` + icônes dans `public/icons/` (générées depuis le logo) : « Ajouter à l'écran d'accueil » sur iPhone et Android, ouverture en plein écran sur `/app`.
- `public/sw.js`, enregistré en production seulement (`src/main.tsx`) : les pages et les fichiers de l'app sont gardés en cache, et les données publiques (`GET /api/*`, jamais l'admin ni une requête avec jeton) passent par le réseau d'abord, avec la dernière réponse en secours. Sans réseau, l'app s'ouvre avec les dernières données vues.
- Mise à jour : une nouvelle version du site est prise au chargement suivant. Pour vider tous les caches des utilisateurs, changer `VERSION` dans `public/sw.js`.
- Pas encore de notifications push web (il faudrait des clés VAPID et l'envoi côté Worker) : les alertes passent par Telegram et l'e-mail.

## Développement

```
npm install
npx wrangler d1 migrations apply sparkv3-db --local
npx wrangler dev --port 8787 --test-scheduled   # API + cron (curl localhost:8787/__scheduled)
npm run dev                                      # front sur Vite, /api relayé vers 8787
```

Déployer : `npx wrangler d1 migrations apply sparkv3-db --remote` si une migration a été ajoutée, puis `npm run deploy`.

Pour le graphique prix / NAV, une seule fois : `npx wrangler secret put COINGECKO_API_KEY` (clé démo gratuite sur coingecko.com/en/api), puis `npx wrangler d1 migrations apply sparkv3-db --remote` (migration 0007) avant `npm run deploy`. L'historique se remplit seul en ~2 h (25 appels/min).

## À valider avec Mathis

- Les seuils d'alerte et la définition d'un holder long terme : modifiables dans `/app/admin`, section Seuils.
- Les règles de bruit (`worker/process/clean.ts`). Ce qui est écarté reste visible dans Sources avec la case « Voir le bruit écarté ».
- Les comptes X de l'équipe de chaque projet : à saisir dans `/app/admin`, section Projets.
- Les mints des tokens surveillés (CARDS, HYPE…), marqués « à confirmer ».
