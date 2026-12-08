# Collecteur Telegram (MTProto, lecture seule)

Les groupes Telegram des projets ne sont pas lisibles sans compte. Ce script se connecte avec un compte Telegram, lit **uniquement** les groupes listés dans `whitelist.json` et envoie les messages à Spark (`/api/ingest/telegram`). Spark refait la même vérification de son côté : un message qui ne vient pas d'un groupe de projet connu est rejeté sans être stocké.

Garanties dans le code :

- **Liste blanche stricte** par identifiant de groupe. Les DM et les autres conversations sont ignorés, rien n'en est lu au-delà de l'événement ni stocké.
- **Lecture seule** : les fonctions d'envoi, de réaction, d'épinglage, d'adhésion et de sortie sont désactivées au démarrage (elles lèvent une erreur).
- **La session reste sur la machine** dans `session.txt` (droits 600). Elle donne un accès complet au compte : ne jamais la commiter, ne jamais l'envoyer dans Supabase, D1 ou ailleurs.

## Proof of concept : sur l'ordinateur de Mathis

1. Créer une application sur https://my.telegram.org (API development tools) pour obtenir `api_id` et `api_hash`.
2. Installer :
   ```bash
   cd collector-telegram && npm install
   ```
3. Lister les groupes et leurs identifiants (affichés localement, rien n'est envoyé) :
   ```bash
   TELEGRAM_API_ID=... TELEGRAM_API_HASH=... npm run list
   ```
4. Copier `whitelist.example.json` en `whitelist.json` et mettre les identifiants des groupes de projets :
   ```json
   { "-1001234567890": "credible", "-1009876543210": "metadao" }
   ```
5. Déclarer les mêmes identifiants côté Spark (page Admin, champ « Telegram chat id » de chaque projet). Sans ça, Spark rejette les messages.
6. Lancer :
   ```bash
   TELEGRAM_API_ID=... TELEGRAM_API_HASH=... \
   SPARK_INGEST_URL=https://sparkv3.omega-b7d.workers.dev/api/ingest/telegram \
   SPARK_INGEST_TOKEN=<INGEST_TOKEN> \
   npm start
   ```
   Au démarrage, le script récupère les 100 derniers messages de chaque groupe (`BACKFILL=100`), puis écoute en direct.

## Version serveur : compte dédié

- Numéro dédié, compte qui a un peu vécu (photo, nom normal).
- Rejoindre les groupes à la main, quelques-uns par jour. Le script ne rejoint rien lui-même.
- Faire tourner le script sur un petit VPS avec un gestionnaire de processus (`pm2 start index.mjs --name spark-telegram` ou un service systemd), avec les variables d'environnement ci-dessus.
- Chiffrer le disque du VPS ou au minimum garder `session.txt` en 600, hors de tout dépôt.

## Channels publics

Les channels publics (ex. Rip Cars) sont déjà lus sans compte par Spark via `t.me/s/<channel>`, toutes les heures. Ce script n'est utile que pour les groupes.
