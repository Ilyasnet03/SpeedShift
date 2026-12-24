package com.speedshift.api.controller;

import com.speedshift.api.service.CloudinaryService;
import com.speedshift.api.service.ImageUtils;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
public class UploadController {

    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png", "image/webp");
    private static final int MAX_SIZE = 1600;
    private static final int THUMB_SIZE = 640;
    /** Au-delà, l'image décompressée saturerait la mémoire (« bombe de décompression ») : on la refuse avant de la décoder. */
    static final long MAX_PIXELS = 40_000_000L;
    static final int MAX_SIDE = 12_000;

    private final JdbcTemplate jdbc;
    private final CloudinaryService cloudinary;

    public UploadController(JdbcTemplate jdbc, CloudinaryService cloudinary) {
        this.jdbc = jdbc;
        this.cloudinary = cloudinary;
    }

    @PostMapping("/api/uploads")
    public ResponseEntity<Map<String, String>> upload(@RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty() || file.getContentType() == null || !ALLOWED_TYPES.contains(file.getContentType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Format d'image non supporté.");
        }
        BufferedImage source = decode(file);
        if (source == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image illisible.");
        }

        if (cloudinary.isConfigured()) {
            String secureUrl = cloudinary.upload(encode(scale(source, MAX_SIZE)));
            return ResponseEntity.ok(Map.of("url", secureUrl, "thumbnailUrl", CloudinaryService.thumbnailUrl(secureUrl)));
        }

        String name = UUID.randomUUID() + ".jpg";
        jdbc.update("INSERT INTO uploaded_images (name, data, thumbnail) VALUES (?, ?, ?)",
            name, encode(scale(source, MAX_SIZE)), encode(scale(source, THUMB_SIZE)));

        return ResponseEntity.ok(Map.of("url", "/uploads/" + name, "thumbnailUrl", "/uploads/thumbs/" + name));
    }
    @GetMapping("/uploads/{name:[A-Za-z0-9-]+\\.jpg}")
    public ResponseEntity<byte[]> image(@PathVariable String name) {
        return serve("data", name);
    }

    @GetMapping("/uploads/thumbs/{name:[A-Za-z0-9-]+\\.jpg}")
    public ResponseEntity<byte[]> thumbnail(@PathVariable String name) {
        return serve("thumbnail", name);
    }

    private ResponseEntity<byte[]> serve(String column, String name) {
        List<byte[]> rows = jdbc.query("SELECT " + column + " FROM uploaded_images WHERE name = ?", (rs, i) -> rs.getBytes(1), name);
        if (rows.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
            .contentType(MediaType.IMAGE_JPEG)
            .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
            .body(rows.get(0));
    }

    /** Décode l'image après avoir vérifié ses dimensions dans l'en-tête ; null si le contenu n'est pas une image. */
    static BufferedImage decode(MultipartFile file) throws IOException {
        try (var input = ImageIO.createImageInputStream(file.getInputStream())) {
            if (input == null) return null;
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) return null;
            javax.imageio.ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width <= 0 || height <= 0) return null;
                if (width > MAX_SIDE || height > MAX_SIDE || (long) width * height > MAX_PIXELS) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image trop grande (" + width + " × " + height + " px).");
                }
                return reader.read(0);
            } catch (javax.imageio.IIOException exception) {
                return null;
            } finally {
                reader.dispose();
            }
        }
    }

    private byte[] encode(BufferedImage image) throws IOException {
        return ImageUtils.encode(image);
    }

    private BufferedImage scale(BufferedImage source, int maxSide) {
        return ImageUtils.scale(source, maxSide);
    }
}
