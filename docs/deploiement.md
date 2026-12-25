# Préparer le déploiement de PuceTrace

## Choix recommandé

Associer Vercel et Supabase lorsque le déploiement commencera.

- Vercel héberge l’interface web, la future page d’accueil et les pages de l’espace personnel.
- Supabase fournit PostgreSQL, les comptes par e-mail et, si nécessaire, le stockage de fichiers.
- Un service de compilation distinct exécute les outils AVR. Commencer avec un conteneur hébergé sur un service adapté, puis ajuster sa capacité selon les mesures.

Ces services ont des rôles complémentaires. Le simulateur JavaScript s’exécute dans le navigateur. Une étape de simulation ne nécessite donc pas une requête vers le serveur. La compilation C AVR demande encore le serveur Python et les outils avr-gcc et binutils. Le serveur local actuel n’est pas directement un déploiement Vercel. Une fonction Python Vercel existe, mais il faudrait vérifier le conditionnement des outils natifs et les limites de durée et de ressources. Le service séparé permet de gérer cette charge indépendamment de l’interface.

## Parcours envisagé

1. Une page d’accueil présente PuceTrace et propose de découvrir les leçons.
2. Un utilisateur peut créer un compte par e-mail et retrouver ses projets dans son espace.
3. Les simulations pédagogiques restent dans le navigateur. La compilation envoie le code au service dédié et renvoie le résultat à l’atelier.
4. L’utilisateur choisit de sauvegarder ses projets et ses préférences. Les données restent associées à son espace personnel.

## Données à prévoir

| Donnée | Contenu envisagé |
| --- | --- |
| Profil | Identifiant du compte, nom affiché, préférences |
| Projet | Propriétaire, titre, cible, code source, date de modification |
| Progression | Propriétaire, leçons terminées |
| Compilation | Projet, cible, résultat et date, uniquement si la conservation est utile |

Prévoir la séparation des données de chaque utilisateur, leur suppression et des sauvegardes avant l’ouverture au public. Éviter d’enregistrer chaque image de la simulation en base.

## Capacité et coûts

Le nombre de comptes inscrits ne suffit pas à dimensionner le service. Suivre les utilisateurs actifs mensuels, les sessions simultanées, les compilations par seconde, leur durée CPU, le temps d’attente et le volume de données transférées.

À titre d’exemple, 2 000 utilisateurs quotidiens lançant chacun 10 compilations représentent 20 000 compilations par jour. À une seconde CPU par compilation, cela représente environ 5,6 heures CPU par jour, hors autres traitements. Les pics peuvent demander plusieurs cœurs simultanés. Mesurer avec des programmes représentatifs avant de choisir la taille du service.

Supabase annonce 50 000 utilisateurs actifs mensuels inclus en Free et 100 000 en Pro. Les quotas de base de données et de transfert restent distincts. Le tarif Pro de base affiché est de 25 USD par mois. Vercel affiche Pro à partir de 20 USD par mois, avec des frais variables selon l’usage. Vérifier les tarifs au moment du lancement. Le plan Hobby est réservé à un usage personnel non commercial. Le coût du service de compilation et de l’envoi d’e-mails s’ajoute au budget.

## Étapes

1. Stabiliser les simulations et les tests existants.
2. Séparer l’interface du point d’accès de compilation et mesurer le coût des compilations.
3. Ajouter la page d’accueil, les comptes et l’espace personnel dans un environnement de préproduction.
4. Ajouter la sauvegarde des projets et vérifier que chaque compte retrouve uniquement ses données.
5. Tester la charge, les sauvegardes, les parcours e-mail et les coûts avant l’ouverture publique.
6. Déployer progressivement, suivre les temps de réponse et ajuster les capacités.

La compilation STM32 et ESP32 reste à développer. Les modèles actuels sont pédagogiques et ne nécessitent pas ces chaînes de compilation.

## Sources

- [Vercel, limites des fonctions](https://vercel.com/docs/functions/limitations)
- [Vercel, exécution Python](https://vercel.com/docs/functions/runtimes/python)
- [Vercel, tarifs](https://vercel.com/pricing)
- [Vercel, conditions du plan Hobby](https://vercel.com/legal/terms)
- [Supabase, tarifs](https://supabase.com/pricing)
- [Supabase, capacité PostgreSQL](https://supabase.com/docs/guides/platform/compute-and-disk)
- [Supabase, comptes par e-mail](https://supabase.com/docs/guides/auth/passwords)
