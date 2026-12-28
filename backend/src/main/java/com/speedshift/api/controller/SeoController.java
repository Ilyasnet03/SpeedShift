package com.speedshift.api.controller;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.repository.ListingRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/public")
public class SeoController {

    private static final Pattern FIRST_URL = Pattern.compile("\"(https?://[^\"]+)\"");

    private final ListingRepository listingRepository;
    private final com.speedshift.api.service.DealerStoreService stores;
    private final com.speedshift.api.repository.DealerStoreRepository storeRepository;
    private final String siteUrl;

    public SeoController(ListingRepository listingRepository, com.speedshift.api.service.DealerStoreService stores,
                         com.speedshift.api.repository.DealerStoreRepository storeRepository, @Value("${app.site-url}") String siteUrl) {
        this.listingRepository = listingRepository;
        this.stores = stores;
        this.storeRepository = storeRepository;
        this.siteUrl = siteUrl.replaceAll("/+$", "");
    }

    /** Aperçu WhatsApp / Instagram / Facebook d'une boutique Pro : logo, nom, ville et bio. */
    @GetMapping(value = "/share/store/{key}", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> shareStore(@PathVariable String key) {
        com.speedshift.api.entity.DealerStore store = stores.find(key).orElse(null);
        if (store == null) {
            return ResponseEntity.ok(page("SpeedShift", "Marketplace de véhicules au Maroc", null, siteUrl + "/catalog"));
        }
        String target = siteUrl + "/boutique/" + (store.getSlug() != null ? store.getSlug() : store.getId());
        String bio = store.getDescription() == null ? "" : store.getDescription().replaceAll("\\s+", " ").trim();
        if (bio.length() > 160) bio = bio.substring(0, 157).trim() + "…";
        String description = store.getCity() + (bio.isEmpty() ? " · Boutique sur SpeedShift" : " · " + bio);
        // Sans logo hébergé (Cloudinary), l'aperçu garde une image : l'icône SpeedShift.
        String logo = store.getLogo() != null && store.getLogo().startsWith("http") ? store.getLogo() : siteUrl + "/icons/icon-512.png";
        return ResponseEntity.ok()
            .cacheControl(CacheControl.maxAge(5, TimeUnit.MINUTES).cachePublic())
            .body(page(store.getName() + " | SpeedShift", description, logo, target));
    }

    // Les robots de partage (WhatsApp, Facebook) n'exécutent pas le JavaScript : cette page fournit les balises Open Graph puis redirige les visiteurs vers l'application.
    @GetMapping(value = "/share/listing/{id}", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> shareListing(@PathVariable Long id) {
        String target = siteUrl + "/listing/" + id;
        Listing listing = listingRepository.findById(id).filter(l -> isPublic(l.getStatus())).orElse(null);
        if (listing == null) {
            return ResponseEntity.ok(page("SpeedShift", "Marketplace de véhicules au Maroc", null, target));
        }
        String price = money(listing.getPrice());
        java.math.BigDecimal previous = com.speedshift.api.service.AlertService.visiblePreviousPrice(listing);
        String title = price.isEmpty() ? listing.getTitle() : listing.getTitle() + " – " + price;
        List<String> facts = new java.util.ArrayList<>();
        if (previous != null) facts.add("Prix en baisse : " + money(previous) + " → " + price);
        if (listing.getCity() != null) facts.add(listing.getCity());
        if (listing.getYear() != null) facts.add(String.valueOf(listing.getYear()));
        if (listing.getMileage() != null) facts.add(String.format(Locale.FRANCE, "%,d", listing.getMileage()).replace('\u202f', ' ').replace('\u00a0', ' ') + " km");
        if (listing.getCategory() != null) facts.add(listing.getCategory());
        String description = String.join(" · ", facts) + " – Voir l'annonce sur SpeedShift";
        String image = shareImage(imageOf(listing));
        return ResponseEntity.ok()
            .cacheControl(CacheControl.maxAge(5, TimeUnit.MINUTES).cachePublic())
            .body(page(title, description, image, target, listing.getPrice()));
    }

    @GetMapping(value = "/sitemap.xml", produces = MediaType.APPLICATION_XML_VALUE)
    public ResponseEntity<String> sitemap() {
        List<Listing> listings = listingRepository.findTop5000ByStatusIgnoreCaseOrderByUpdatedAtDesc("published");
        StringBuilder xml = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        for (Listing listing : listings) {
            xml.append("  <url><loc>").append(siteUrl).append("/listing/").append(listing.getId()).append("</loc>");
            LocalDateTime updated = listing.getUpdatedAt();
            if (updated != null) xml.append("<lastmod>").append(updated.format(DateTimeFormatter.ISO_LOCAL_DATE)).append("</lastmod>");
            xml.append("</url>\n");
        }
        java.time.Instant now = java.time.Instant.now();
        for (com.speedshift.api.entity.DealerStore store : storeRepository.findAll()) {
            if (store.getSlug() == null || store.getOwner().getProUntil() == null || !store.getOwner().getProUntil().isAfter(now)) continue;
            xml.append("  <url><loc>").append(siteUrl).append("/boutique/").append(store.getSlug()).append("</loc></url>\n");
        }
        xml.append("</urlset>\n");
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic()).body(xml.toString());
    }

    private boolean isPublic(String status) {
        return "published".equalsIgnoreCase(status) || "reserved".equalsIgnoreCase(status) || "sold".equalsIgnoreCase(status);
    }

    private String imageOf(Listing listing) {
        String raw = listing.getImageUrl();
        if (raw != null && raw.startsWith("[")) {
            Matcher matcher = FIRST_URL.matcher(raw);
            return matcher.find() ? matcher.group(1) : null;
        }
        if (raw != null && raw.startsWith("http")) return raw;
        String thumbnail = listing.getThumbnailUrl();
        return thumbnail != null && thumbnail.startsWith("http") ? thumbnail : null;
    }

    private String page(String title, String description, String image, String target) {
        return page(title, description, image, target, null);
    }

    /** Prix lisible : « 145 000 DH » (espaces ordinaires, que WhatsApp affiche partout). */
    private static String money(java.math.BigDecimal amount) {
        if (amount == null) return "";
        return String.format(Locale.FRANCE, "%,.0f", amount).replace('\u202f', ' ').replace('\u00a0', ' ') + " DH";
    }

    /**
     * WhatsApp n'affiche la grande image que si elle est légère (≈ 300 Ko) et au format paysage :
     * pour une photo Cloudinary, on demande une version 1200×630 recadrée et compressée.
     */
    static String shareImage(String url) {
        if (url == null) return null;
        int marker = url.indexOf("/image/upload/");
        if (!url.contains("res.cloudinary.com") || marker < 0) return url;
        int insertAt = marker + "/image/upload/".length();
        return url.substring(0, insertAt) + "c_fill,g_auto,w_1200,h_630,q_auto:good,f_jpg/" + url.substring(insertAt);
    }

    private String page(String title, String description, String image, String target, java.math.BigDecimal price) {
        String t = HtmlUtils.htmlEscape(title);
        String d = HtmlUtils.htmlEscape(description);
        String u = HtmlUtils.htmlEscape(target);
        StringBuilder html = new StringBuilder("<!doctype html><html lang=\"fr\"><head><meta charset=\"UTF-8\">");
        html.append("<title>").append(t).append("</title>");
        html.append("<meta name=\"description\" content=\"").append(d).append("\">");
        html.append("<meta property=\"og:type\" content=\"website\">");
        html.append("<meta property=\"og:site_name\" content=\"SpeedShift\">");
        html.append("<meta property=\"og:locale\" content=\"fr_MA\">");
        if (price != null) {
            html.append("<meta property=\"product:price:amount\" content=\"").append(price.stripTrailingZeros().toPlainString()).append("\">");
            html.append("<meta property=\"product:price:currency\" content=\"MAD\">");
        }
        html.append("<meta property=\"og:title\" content=\"").append(t).append("\">");
        html.append("<meta property=\"og:description\" content=\"").append(d).append("\">");
        html.append("<meta property=\"og:url\" content=\"").append(u).append("\">");
        if (image != null) {
            html.append("<meta property=\"og:image\" content=\"").append(HtmlUtils.htmlEscape(image)).append("\">");
            html.append("<meta property=\"og:image:secure_url\" content=\"").append(HtmlUtils.htmlEscape(image)).append("\">");
            html.append("<meta property=\"og:image:alt\" content=\"").append(t).append("\">");
            if (image.contains("w_1200,h_630")) {
                html.append("<meta property=\"og:image:width\" content=\"1200\"><meta property=\"og:image:height\" content=\"630\">");
            }
            html.append("<meta name=\"twitter:card\" content=\"summary_large_image\">");
            html.append("<meta name=\"twitter:image\" content=\"").append(HtmlUtils.htmlEscape(image)).append("\">");
        }
        html.append("<link rel=\"canonical\" href=\"").append(u).append("\">");
        html.append("<meta http-equiv=\"refresh\" content=\"0;url=").append(u).append("\">");
        html.append("</head><body><a href=\"").append(u).append("\">").append(t).append("</a></body></html>");
        return html.toString();
    }
}
