# Analyses des visites avec Kafka

Chaque navigation Angular en mode Kafka publie la rubrique consultée. Le producteur REST attend l’accusé de réception du broker. Un fournisseur Spring Cloud Stream produit aussi une visite de démonstration toutes les cinq secondes. Le consommateur `auditVisit` consigne les visites dans le journal du service. Kafka Streams lit le même topic indépendamment et conserve un compteur par rubrique et par source. Le tableau Angular relit ces compteurs toutes les deux secondes.

## Principes de l’architecture événementielle

Un événement décrit un fait passé. Ici, `web:PRODUCTS` signifie que le catalogue a été consulté. Angular transmet le nom de la rubrique à une API. Une fois le message accepté par Kafka, la requête peut se terminer avant la mise à jour du tableau. L’audit et le calcul des compteurs progressent chacun à leur rythme.

```mermaid
flowchart LR
    UI[Angular] -->|POST| REST[Contrôleur REST]
    REST -->|StreamBridge| T[(facture.page-views)]
    S[Supplier sampleVisit] -->|demo| T
    T --> C[Consumer auditVisit]
    C --> L[Journal]
    T --> K[Kafka Streams]
    K -->|groupBy et count| M[Compteurs par page et source]
    M -->|GET toutes les 2 s| UI
```

Le broker conserve les événements dans un **topic** découpé en partitions. L’ordre est garanti au sein de chaque partition. Chaque groupe de consommateurs suit sa position de lecture, appelée **offset**. Deux groupes distincts peuvent donc traiter le même message. Dans ce TP, un seul broker gère une partition et ZooKeeper coordonne le broker. Il n’y a pas de redondance en cas de perte du disque. Voir les [concepts d’Apache Kafka](https://kafka.apache.org/39/getting-started/introduction/).

La [topologie](../analytics-service/src/main/java/com/emsi/analytics/VisitStream.java) filtre les messages invalides, regroupe les visites par valeur et matérialise le résultat dans une `KTable`. Deux visites web et une visite de démonstration de Produits donnent `web = 2` et `demo = 1`. Les pourcentages reposent uniquement sur les visites web. Le mode `exactly_once_v2` concerne le traitement dans Kafka Streams. Deux requêtes HTTP distinctes produisent deux événements.

## Vérification automatique sous Windows

Depuis la racine du projet, avec Java 17 dans le PATH, télécharger et extraire la distribution si elle n’est pas encore disponible.

```powershell
New-Item -ItemType Directory -Path .runtime -Force | Out-Null
Invoke-WebRequest https://archive.apache.org/dist/kafka/3.9.2/kafka_2.13-3.9.2.tgz -OutFile .runtime/kafka.tgz
tar -xzf .runtime/kafka.tgz -C .runtime
.\scripts\Test-KafkaConsole.ps1 -KafkaHome .runtime/kafka_2.13-3.9.2
```

Le [test de console](../scripts/Test-KafkaConsole.ps1) lance temporairement ZooKeeper et Kafka sur les ports 12181 et 19092. Il crée un topic isolé, publie `web:FACTURES`, vérifie la valeur reçue puis arrête ses deux processus. Les journaux du test natif restent dans `.runtime`.

Pour refaire le test dans les conteneurs, exécuter les commandes suivantes.

```powershell
docker compose up -d --wait zookeeper kafka-broker
.\scripts\Test-KafkaConsole.ps1
```

Les deux exécutions locales ont reçu `web:FACTURES`. Dans le navigateur, la visite du catalogue depuis un second onglet a fait passer le compteur Produits de 1 à 2. Une coupure simulée de la lecture des compteurs a laissé les dernières valeurs visibles, puis la lecture a repris automatiquement.

Les étapes suivantes décrivent les manipulations manuelles du TP. Pour associer les analyses à une session authentifiée, suivre le [guide Keycloak](keycloak.md).

## Démarrage avec Docker

Depuis la racine du projet, avec Docker Desktop actif, Java et Node.js disponibles dans le terminal PowerShell, exécuter ces commandes. Le [fichier Compose](../docker-compose.yml) utilise le mode ZooKeeper demandé pour ce TP. Le [guide Confluent](https://developer.confluent.io/quickstart/kafka-docker/) présente aussi les outils en ligne de commande.

```powershell
docker compose up -d --wait
.\scripts\Start-Billing.ps1 -Kafka
```

Ouvrir [Analyses en direct](http://localhost:4200/analyses) et garder l’onglet ouvert. Dans un second onglet, ouvrir [Produits](http://localhost:4200/products). Le compteur web de Produits augmente. La colonne Démonstration évolue même quand personne ne navigue. Les chemins de détail des factures comptent dans Factures. L’événement contient uniquement la source et le nom de la rubrique.

Pour observer le producteur et le consommateur en console, ouvrir deux terminaux à la racine du projet. Le premier affiche les messages du topic.

```powershell
docker compose exec kafka-broker kafka-console-consumer --bootstrap-server kafka-broker:29092 --topic facture.page-views --from-beginning
```

Dans le second, lancer le producteur, saisir `web:PRODUCTS` puis Entrée. Le message apparaît dans le premier terminal et le compteur augmente dans Angular. Quitter chaque console avec Ctrl+C.

```powershell
docker compose exec -it kafka-broker kafka-console-producer --bootstrap-server kafka-broker:29092 --topic facture.page-views
```

Pour arrêter les processus de l’application et les conteneurs, exécuter les commandes suivantes. Les volumes Docker conservent les topics et le journal de restauration des compteurs.

```powershell
.\scripts\Stop-Billing.ps1
docker compose down
```

## Démarrage natif avec ZooKeeper

Ce parcours utilise la distribution binaire Kafka 3.9.2 avec Java 17. Les commandes ci-dessous s’exécutent dans un shell Linux ou WSL. Choisir un seul mode de démarrage pour le broker sur le port 9092. [Guide Apache Kafka 3.9](https://kafka.apache.org/39/getting-started/quickstart/)

```bash
curl -fLO https://archive.apache.org/dist/kafka/3.9.2/kafka_2.13-3.9.2.tgz
tar -xzf kafka_2.13-3.9.2.tgz
cd kafka_2.13-3.9.2
bin/zookeeper-server-start.sh config/zookeeper.properties
```

Ouvrir un autre terminal dans le répertoire extrait et démarrer le broker. Les options de réplication permettent les transactions Kafka Streams sur ce broker unique.

```bash
bin/kafka-server-start.sh config/server.properties \
  --override listeners=PLAINTEXT://127.0.0.1:9092 \
  --override advertised.listeners=PLAINTEXT://127.0.0.1:9092 \
  --override transaction.state.log.replication.factor=1 \
  --override transaction.state.log.min.isr=1
```

Dans un troisième terminal ouvert dans le même répertoire, créer le topic et démarrer le consommateur.

```bash
bin/kafka-topics.sh --bootstrap-server localhost:9092 --create --if-not-exists --topic facture.page-views --partitions 1 --replication-factor 1
bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic facture.page-views --from-beginning
```

Dans un quatrième terminal, envoyer une visite. Vérifier que le consommateur affiche `web:FACTURES`.

```bash
printf '%s\n' 'web:FACTURES' | bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic facture.page-views
```

Lancer ensuite `.\scripts\Start-Billing.ps1 -Kafka` depuis PowerShell à la racine du projet. Pour terminer, arrêter l’application avec `.\scripts\Stop-Billing.ps1`, puis arrêter le broker et ZooKeeper avec Ctrl+C dans cet ordre.

Sous Windows, on peut aussi lancer les outils directement avec Java 17 depuis le répertoire Kafka extrait. Dans des terminaux PowerShell distincts, exécuter ces commandes dans l’ordre. Le consommateur affiche la valeur envoyée par la dernière commande.

```powershell
java -cp 'libs/*' org.apache.zookeeper.server.quorum.QuorumPeerMain config/zookeeper.properties
java -cp 'libs/*' kafka.Kafka config/server.properties --override listeners=PLAINTEXT://127.0.0.1:9092 --override advertised.listeners=PLAINTEXT://127.0.0.1:9092 --override transaction.state.log.replication.factor=1 --override transaction.state.log.min.isr=1
java -cp 'libs/*' org.apache.kafka.tools.TopicCommand --bootstrap-server localhost:9092 --create --if-not-exists --topic facture.page-views --partitions 1 --replication-factor 1
java -cp 'libs/*' org.apache.kafka.tools.consumer.ConsoleConsumer --bootstrap-server localhost:9092 --topic facture.page-views --from-beginning
'web:FACTURES' | java -cp 'libs/*' kafka.tools.ConsoleProducer --bootstrap-server localhost:9092 --topic facture.page-views
```

## Contrat et vérification

| Interface | Comportement |
| --- | --- |
| `POST /api/analytics/visits/{page}` | Publie une visite web. Répond 202 après l’envoi et 400 pour une rubrique inconnue. |
| `GET /api/analytics/counts` | Renvoie une ligne par rubrique avec les compteurs cumulés `web` et `demo`. Répond 503 pendant la restauration du flux. |
| Topic `facture.page-views` | Valeur texte `web:PAGE` ou `demo:PAGE`. Les rubriques acceptées sont `HOME`, `PRODUCTS`, `FACTURES`, `CLIENTS`, `DASHBOARD` et `ANALYSES`. |

Pour tester le chemin REST → Kafka → Streams derrière la passerelle en mode Kafka seul, envoyer une requête puis consulter les compteurs. Le consommateur journalise également `web:PRODUCTS` dans `.runtime/analytics-service.out.log`. Avec `-Keycloak`, les mêmes requêtes exigent un jeton d’accès valide.

```powershell
Invoke-WebRequest -Method Post http://localhost:8080/api/analytics/visits/PRODUCTS
Invoke-RestMethod http://localhost:8080/api/analytics/counts | Format-Table
```

Le module regroupe les quatre rôles dans un processus pour la démonstration locale à une instance. Le groupe d’audit `facture-visit-audit` et l’application Streams `facture-page-counts-v1` disposent chacun de leurs propres offsets. Les compteurs sont restaurés depuis Kafka au redémarrage. Si le service est indisponible, la navigation continue et les visites de cette période peuvent être perdues.

`KAFKA_BROKERS` configure l’adresse du broker (par défaut `127.0.0.1:9092`), `KAFKA_SAMPLE_INTERVAL_MS` la cadence des visites de démonstration et `ANALYTICS_PORT` le port HTTP (8086). Pour lancer le client Angular séparément en mode Kafka, utiliser `npm start -- --configuration kafka` dans `frontend`. Le test de topologie s’exécute sans broker avec `.\mvnw.cmd -pl analytics-service -am test`.
