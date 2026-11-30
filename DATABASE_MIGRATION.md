# Migration Base de Données - Table Notifications

## 📝 Script de Migration SQL

Exécutez ce script SQL sur votre base de données pour créer la table `notifications` :

```sql
-- Create notifications table
CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    related_listing_id BIGINT,
    related_user_id BIGINT,
    link VARCHAR(255),
    read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL,
    read_at TIMESTAMP,
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) 
        REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_notifications_listing FOREIGN KEY (related_listing_id) 
        REFERENCES listings(id) ON DELETE SET NULL,
    CONSTRAINT fk_notifications_related_user FOREIGN KEY (related_user_id) 
        REFERENCES users(id) ON DELETE SET NULL
);

-- Create indexes for better performance
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON notifications(type);

-- Create trigger to automatically set created_at
-- (If your DB doesn't use DEFAULT CURRENT_TIMESTAMP)
-- ALTER TABLE notifications 
-- ADD CONSTRAINT check_created_at 
-- CHECK (created_at IS NOT NULL);
```

---

## 🔄 Utilisation avec Spring Data JPA

Si vous utilisez **Flyway** ou **Liquibase** pour les migrations :

### **Avec Flyway:**

Créez un fichier `V3__create_notifications_table.sql` dans le dossier `src/main/resources/db/migration/` :

```
src/main/resources/
└── db/
    └── migration/
        ├── V1__init_schema.sql
        ├── V2__add_additional_tables.sql
        └── V3__create_notifications_table.sql  ← Créer ce fichier
```

**Contenu de V3__create_notifications_table.sql:**

```sql
CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    related_listing_id BIGINT,
    related_user_id BIGINT,
    link VARCHAR(255),
    read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL,
    read_at TIMESTAMP,
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) 
        REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_notifications_listing FOREIGN KEY (related_listing_id) 
        REFERENCES listings(id) ON DELETE SET NULL,
    CONSTRAINT fk_notifications_related_user FOREIGN KEY (related_user_id) 
        REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON notifications(type);
```

### **Avec Liquibase:**

Créez un fichier `db.changelog-3.xml` :

```xml
<?xml version="1.0" encoding="UTF-8"?>
<databaseChangeLog
    xmlns="http://www.liquibase.org/xml/ns/dbchangelog"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://www.liquibase.org/xml/ns/dbchangelog
        http://www.liquibase.org/xml/ns/dbchangelog/dbchangelog-4.1.xsd">

    <changeSet id="3" author="speedshift">
        <createTable tableName="notifications">
            <column name="id" type="BIGSERIAL">
                <constraints primaryKey="true"/>
            </column>
            <column name="user_id" type="BIGINT">
                <constraints nullable="false"/>
            </column>
            <column name="type" type="VARCHAR(50)">
                <constraints nullable="false"/>
            </column>
            <column name="title" type="VARCHAR(255)">
                <constraints nullable="false"/>
            </column>
            <column name="message" type="VARCHAR(2000)">
                <constraints nullable="false"/>
            </column>
            <column name="related_listing_id" type="BIGINT"/>
            <column name="related_user_id" type="BIGINT"/>
            <column name="link" type="VARCHAR(255)"/>
            <column name="read" type="BOOLEAN" defaultValue="false">
                <constraints nullable="false"/>
            </column>
            <column name="created_at" type="TIMESTAMP">
                <constraints nullable="false"/>
            </column>
            <column name="read_at" type="TIMESTAMP"/>
        </createTable>

        <addForeignKeyConstraint
            baseTableName="notifications"
            baseColumnNames="user_id"
            referencedTableName="users"
            referencedColumnNames="id"
            constraintName="fk_notifications_user"
            onDelete="CASCADE"/>

        <addForeignKeyConstraint
            baseTableName="notifications"
            baseColumnNames="related_listing_id"
            referencedTableName="listings"
            referencedColumnNames="id"
            constraintName="fk_notifications_listing"
            onDelete="SET NULL"/>

        <addForeignKeyConstraint
            baseTableName="notifications"
            baseColumnNames="related_user_id"
            referencedTableName="users"
            referencedColumnNames="id"
            constraintName="fk_notifications_related_user"
            onDelete="SET NULL"/>

        <createIndex tableName="notifications" indexName="idx_notifications_user_id">
            <column name="user_id"/>
        </createIndex>

        <createIndex tableName="notifications" indexName="idx_notifications_user_read">
            <column name="user_id"/>
            <column name="read"/>
        </createIndex>

        <createIndex tableName="notifications" indexName="idx_notifications_created_at">
            <column name="created_at" descending="true"/>
        </createIndex>

        <createIndex tableName="notifications" indexName="idx_notifications_type">
            <column name="type"/>
        </createIndex>
    </changeSet>
</databaseChangeLog>
```

---

## 🔧 Modifications de l'Entité Listing

Ajoutez le champ `renewalCount` à la table `listings` :

### **Script SQL:**

```sql
-- Add renewal count column to listings table
ALTER TABLE listings ADD COLUMN renewal_count INTEGER NOT NULL DEFAULT 0;
```

### **Avec Flyway:**

Ajoutez à V3__create_notifications_table.sql :

```sql
-- Add renewal_count to listings table
ALTER TABLE listings ADD COLUMN IF NOT EXISTS renewal_count INTEGER NOT NULL DEFAULT 0;
```

---

## ✅ Vérification de la Migration

Après avoir exécuté la migration, vérifiez que :

```sql
-- Vérifier que la table existe
SELECT * FROM information_schema.tables WHERE table_name = 'notifications';

-- Vérifier la structure
\d notifications;
-- ou
DESC notifications;

-- Vérifier les indexes
SELECT indexname FROM pg_indexes WHERE tablename = 'notifications';

-- Vérifier que renewal_count existe dans listings
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'listings' AND column_name = 'renewal_count';
```

---

## 📋 Résumé des Changements BDD

| Table | Colonne | Type | Changement |
|-------|---------|------|-----------|
| notifications | id | BIGSERIAL | ✨ NOUVELLE TABLE |
| notifications | user_id | BIGINT | ✨ NOUVELLE TABLE |
| notifications | type | VARCHAR(50) | ✨ NOUVELLE TABLE |
| notifications | title | VARCHAR(255) | ✨ NOUVELLE TABLE |
| notifications | message | VARCHAR(2000) | ✨ NOUVELLE TABLE |
| notifications | related_listing_id | BIGINT | ✨ NOUVELLE TABLE |
| notifications | related_user_id | BIGINT | ✨ NOUVELLE TABLE |
| notifications | link | VARCHAR(255) | ✨ NOUVELLE TABLE |
| notifications | read | BOOLEAN | ✨ NOUVELLE TABLE |
| notifications | created_at | TIMESTAMP | ✨ NOUVELLE TABLE |
| notifications | read_at | TIMESTAMP | ✨ NOUVELLE TABLE |
| listings | renewal_count | INTEGER | ✨ NOUVELLE COLONNE |

---

## 🚀 Exécution de la Migration

### **Avec Spring Boot et Flyway:**

1. Placez le fichier de migration dans `src/main/resources/db/migration/`
2. Lancez l'application avec `mvn spring-boot:run`
3. Flyway exécutera automatiquement la migration

### **Manuel avec psql (PostgreSQL):**

```bash
psql -U username -d database_name -f migration.sql
```

### **Via Spring Boot avec JPA:**

Les fichiers sont exécutés automatiquement au démarrage de l'application.

---

## 🔙 Rollback (Si nécessaire)

Si vous devez annuler la migration :

```sql
-- Avec Flyway, créez V4__rollback_notifications.sql
DROP INDEX IF EXISTS idx_notifications_type;
DROP INDEX IF EXISTS idx_notifications_created_at;
DROP INDEX IF EXISTS idx_notifications_user_read;
DROP INDEX IF EXISTS idx_notifications_user_id;
DROP TABLE IF EXISTS notifications;

-- Pour la colonne renewal_count
ALTER TABLE listings DROP COLUMN IF EXISTS renewal_count;
```

---

## 📝 Notes Importantes

- **Les foreign keys** assurent l'intégrité des données
- **Les indexes** améliorent les performances des requêtes
- **DEFAULT FALSE pour read** : Les notifications sont non-lues par défaut
- **created_at est NOT NULL** : Toute notification doit avoir une date de création
- **read_at peut être NULL** : Si la notification n'a pas été lue

---

## 🧪 Test de la Migration

Après la migration, testez :

```sql
-- Insérer une notification de test
INSERT INTO notifications (user_id, type, title, message, created_at)
VALUES (1, 'TEST', 'Test Notification', 'This is a test', NOW());

-- Vérifier que c'est bien inséré
SELECT * FROM notifications WHERE type = 'TEST';

-- Nettoyer (optionnel)
DELETE FROM notifications WHERE type = 'TEST';
```

---

