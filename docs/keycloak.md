# Sécurisation de Facture avec Keycloak 19

Le TP porte sur le client Angular, la passerelle et les quatre API de facturation. Le profil `keycloak` est optionnel pour conserver les exercices précédents. Cette démonstration utilise HTTP sur la boucle locale et des données fictives. Ne pas l’exposer sur un réseau.

## Démarrer les deux TP ensemble

Depuis la racine du dépôt sous PowerShell, avec Docker Desktop, Java 17 ou supérieur et Node.js avec npm disponibles, exécuter les commandes suivantes.

```powershell
.\scripts\Initialize-Keycloak.ps1
docker compose --profile keycloak up -d --wait
.\scripts\Start-Billing.ps1 -Kafka -Keycloak
```

Le script d’initialisation génère quatre valeurs aléatoires dans `.env.keycloak` et prépare un environnement Postman dans `.runtime/`. Les deux fichiers contiennent les secrets en clair. Git les ignore. Conserver ces fichiers en local, sans les partager ni les joindre à un compte rendu. Aux lancements suivants, le script réutilise `.env.keycloak`.

Au premier démarrage, Docker télécharge [Keycloak 19.0.3](https://github.com/keycloak/keycloak/releases/tag/19.0.3). Keycloak crée le compte administrateur du realm `master` et remplace les variables du [realm facture](../keycloak/facture-realm.json) par les valeurs locales lors de l’import. Le dernier script vérifie les services et démarre Angular. Si les JAR et les dépendances Angular sont déjà à jour, ajouter `-SkipBuild`.

Pour le TP Keycloak seul, initialiser les secrets de la même façon puis exécuter `docker compose up -d --wait keycloak` et `.\scripts\Start-Billing.ps1 -Keycloak`. Le suivi des visites reste alors inactif.

| Accès | Identifiant | Clé du mot de passe dans `.env.keycloak` | Droits |
| --- | --- | --- | --- |
| [Application](http://localhost:4200/products) | `sara` | `FACTURE_SARA_PASSWORD` | `USER` consulte les clients, les produits, les factures et les analyses. La navigation publie les visites. |
| [Application](http://localhost:4200/factures/nouvelle) | `yassine` | `FACTURE_YASSINE_PASSWORD` | `USER`, `ADMIN` permettent aussi de modifier le catalogue et les clients, créer des factures et changer leur état. |
| [Console Keycloak](http://localhost:8180/admin/) | `admin` | `KEYCLOAK_ADMIN_PASSWORD` | Administration du serveur. |

Dans la console, sélectionner **facture**. Consulter **Clients** pour les deux applications, **Realm roles** pour les rôles et **Users → utilisateur → Role mapping** pour les affectations.

### Si le volume Keycloak existe déjà

Les données persistent dans le volume `keycloak-data`. [L’import au démarrage](https://www.keycloak.org/server/importExport) ignore un realm existant. Une modification du fichier local seule ne change donc aucun mot de passe actif.

Si le volume a été créé avec les anciens identifiants publiés, les remplacer dans la console locale avant de réutiliser la démonstration.

1. Lancer `.\scripts\Initialize-Keycloak.ps1`. Conserver le volume existant.
2. Dans **facture → Users → Credentials**, remplacer les mots de passe de `sara` et de `yassine` par les valeurs du fichier local, avec **Temporary** désactivé. Fermer leurs sessions.
3. Dans **facture → Clients → facture-postman → Credentials**, régénérer le secret et reporter la nouvelle valeur dans `FACTURE_CLIENT_SECRET` du fichier local.
4. Dans le realm **master**, modifier le mot de passe de `admin` de la même façon, puis fermer ses sessions.
5. Relancer le script d’initialisation pour actualiser l’environnement Postman, puis `docker compose up -d --wait keycloak`. Se reconnecter avec les nouveaux mots de passe.

## Partie 1 · Expériences Postman

Importer [la collection Keycloak](../postman/Keycloak.postman_collection.json) et le fichier privé `.runtime/Keycloak.local.postman_environment.json` dans un espace local de Postman Desktop sans synchronisation. Sélectionner **Facture - local** et lancer **Run collection** dans l’ordre A, B, C en une seule exécution. Les jetons sont des variables temporaires du Runner. Ne pas exporter les réponses ni partager l’environnement. Après une rotation, réimporter le fichier local actualisé.

- **A** utilise le client confidentiel `facture-postman` et la variable locale `client_secret` issue de `FACTURE_CLIENT_SECRET`. La première requête demande les deux jetons de Sara par mot de passe. Ouvrir la console Postman pour comparer les champs décodés. La deuxième requête renouvelle les jetons et remplace le précédent jeton de renouvellement. La troisième obtient un jeton pour le compte technique avec `client_credentials`. Ce compte a uniquement le rôle `USER`.
- **B** vérifie l’accès aux API. Une requête anonyme ou utilisant le jeton de renouvellement reçoit 401. Sara peut lire les produits, mais une écriture renvoie 403 par la passerelle et en accès direct. Avec le rôle `ADMIN`, le même corps vide atteint la validation du produit et reçoit 400. Cette expérience ne crée aucun produit.
- **C** utilise une session d’administration temporaire du realm `master`. Il mémorise les durées du realm `facture`, les passe à 120 et 900 secondes, demande de nouveaux JWT, puis rétablit et contrôle les valeurs initiales. Exécuter le dossier en entier. En cas d’interruption, restaurer **Access Token Lifespan** dans **Realm settings → Tokens** et **SSO Session Idle** dans **Realm settings → Sessions**.

La même collection s’exécute en ligne de commande avec Newman.

```powershell
npx --yes newman@6 run postman/Keycloak.postman_collection.json -e .runtime/Keycloak.local.postman_environment.json
```

### Lecture des JWT de Sara

| Champ | Access token | Refresh token |
| --- | --- | --- |
| `typ` dans la charge utile | `Bearer` | `Refresh` |
| `iss` | `http://localhost:8180/realms/facture` | Même émetteur |
| `aud` | `facture-api` | URL du realm |
| `sub`, `azp` | Identité de Sara et client `facture-postman` | Même utilisateur et même client |
| `realm_access.roles` | `USER` | Champ absent dans le jeton observé |
| `exp - iat` à la connexion | 300 s | 1 800 s |

Le décodage Base64URL permet de lire les champs. Les API vérifient la signature, l’émetteur, les dates et l’audience avec [Spring Security](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html). Le jeton de renouvellement est destiné au point d’accès `/realms/facture/protocol/openid-connect/token`. Sa durée dépend notamment du délai d’inactivité de la session et de sa durée maximale de 8 heures. La rotation est activée sans réutilisation.

Le flux par mot de passe est réservé à l’expérience locale demandée. [La recommandation OAuth 2.0, section 2.4](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.4), l’exclut des applications réelles.

## Partie 2 · Angular, Gateway et Spring

```mermaid
sequenceDiagram
    participant U as Angular
    participant K as Keycloak 19
    participant G as Gateway
    participant B as Facturation
    participant S as Clients et produits
    U->>K: Connexion OIDC avec PKCE S256
    K-->>U: Code à usage unique
    U->>K: Code et vérificateur PKCE
    K-->>U: Jetons conservés en mémoire
    U->>G: POST /api/bills avec Bearer
    G->>G: Vérifier JWT et rôle ADMIN
    G->>B: Transmettre la requête
    B->>B: Vérifier JWT et rôle ADMIN
    B->>S: Lire le client et les produits via Feign avec le JWT
    S-->>B: Données validées
    B-->>G: Facture créée
    G-->>U: HTTP 201
```

- Le client public `facture-angular` utilise [l’adaptateur JavaScript Keycloak](https://www.keycloak.org/securing-apps/javascript-adapter). Le [service de session](../frontend/src/app/session.service.ts) demande la connexion avant le démarrage, renouvelle le jeton à moins de 30 secondes de l’expiration et l’ajoute aux appels relatifs `/api/`. Le navigateur ne reçoit aucun secret de client.
- La [passerelle WebFlux](../gateway-service/src/main/java/com/emsi/gateway/GatewaySecurity.java) et les [services Spring MVC](../api-security/src/main/java/com/emsi/security/ApiSecurity.java) contrôlent les autorisations. Les ports directs 8081, 8084, 8085 et 8086 sont protégés, y compris l’alias `/products`. Le chemin de supervision `/actuator/health` reste public. La facturation [transmet le jeton](../billing-service/src/main/java/com/emsi/billing/TokenRelay.java) aux deux clients Feign.
- Eureka, Config Server et le broker Kafka restent des composants d’infrastructure locaux. Le serveur bancaire et le chatbot appartiennent aux exercices précédents et ne démarrent pas avec ce profil.

### Vérification dans le navigateur

1. Ouvrir [Produits](http://localhost:4200/products) avec Sara. Les boutons de modification sont absents. Le lien direct vers [Nouvelle facture](http://localhost:4200/factures/nouvelle) redirige vers la liste.
2. Cliquer sur **Déconnexion**, se connecter avec Yassine, puis ouvrir **Factures → Nouvelle facture**. Choisir Hassan et un Hub USB-C à 490 MAD. Créer la facture et vérifier le total. Cette opération exerce les appels interservices.
3. En mode Kafka, ouvrir [Analyses en direct](http://localhost:4200/analyses) puis visiter le catalogue dans un autre onglet. Suivre la ligne Produits dans le premier onglet.

Lors de la vérification locale, les 17 requêtes de la collection ont validé 25 assertions. Les deux profils utilisateurs ont été testés dans Chrome et la facture de 490 MAD a été créée dans H2 en mémoire.

### Arrêt

```powershell
.\scripts\Stop-Billing.ps1
docker compose --profile keycloak down
```

La base H2 de démonstration est réinitialisée au prochain démarrage. Les volumes de Kafka et de Keycloak restent disponibles.
