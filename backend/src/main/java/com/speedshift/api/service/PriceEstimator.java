package com.speedshift.api.service;

import com.speedshift.api.repository.ListingRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;

/** Fourchette de prix indicative : d'après les annonces semblables du site, sinon d'après l'IA. */
@Component
public class PriceEstimator {

    /** En dessous, une seule annonce mal placée fausserait la fourchette. */
    private static final int MIN_COMPARABLES = 3;
    private static final int YEARS_AROUND = 2;

    /** {@code comparables} : nombre d'annonces utilisées, 0 si le prix vient de l'IA. */
    public record Estimate(long min, long max, int comparables) {}

    private final ListingRepository listings;

    public PriceEstimator(ListingRepository listings) {
        this.listings = listings;
    }

    /** Renvoie null quand rien de fiable ne peut être proposé. */
    public Estimate estimate(String category, String brand, String model, Integer year, Long sellerId, long aiMin, long aiMax) {
        // Une pièce porte la marque et le modèle du véhicule : son prix ne se compare pas ainsi.
        if (blank(category) || category.toLowerCase(Locale.ROOT).startsWith("pièces") || blank(brand) || blank(model) || year == null) return null;
        List<Long> prices = listings.findComparablePrices(category.trim(), brand.trim().toLowerCase(Locale.ROOT), model.trim().toLowerCase(Locale.ROOT),
            year - YEARS_AROUND, year + YEARS_AROUND, sellerId, PageRequest.of(0, 40)).stream().map(Number::longValue).sorted().toList();
        if (prices.size() >= MIN_COMPARABLES) {
            // Du premier au troisième quart : les prix fantaisistes sont écartés.
            int last = prices.size() - 1;
            return new Estimate(round(prices.get(Math.round(last * 0.25f))), round(prices.get(Math.round(last * 0.75f))), prices.size());
        }
        if (aiMin < 1000 || aiMax < aiMin || aiMax > 20_000_000 || aiMax > aiMin * 2) return null;
        return new Estimate(round(aiMin), round(aiMax), 0);
    }

    private static long round(long price) {
        long step = price < 20_000 ? 100 : price < 200_000 ? 500 : 1000;
        return Math.max(step, Math.round((double) price / step) * step);
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }
}
