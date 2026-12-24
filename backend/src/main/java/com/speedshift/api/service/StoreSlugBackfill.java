package com.speedshift.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Au démarrage, donne un lien propre (/boutique/nom-de-la-boutique) aux boutiques qui n'en ont pas. */
@Component
public class StoreSlugBackfill implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(StoreSlugBackfill.class);

    private final DealerStoreService stores;

    public StoreSlugBackfill(DealerStoreService stores) {
        this.stores = stores;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            int filled = stores.backfillSlugs();
            if (filled > 0) log.info("Liens de boutique créés : {}", filled);
        } catch (RuntimeException exception) {
            log.error("Création des liens de boutique impossible", exception);
        }
    }
}
