package io.awportfoiioapi.seo;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/admin-seo")
public class SeoController {
    private final JdbcTemplate db;

    public SeoController(JdbcTemplate db) {
        this.db = db;
    }

    private boolean admin(Authentication auth) {
        return auth != null && auth.isAuthenticated() && auth.getAuthorities().stream()
            .anyMatch(a -> List.of("ROLE_ADMIN", "ROLE_SUPER_ADMIN").contains(a.getAuthority()));
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Void> historyUnavailable() {
        return ResponseEntity.status(503).build();
    }

    @GetMapping("/access")
    public ResponseEntity<Void> access(Authentication auth) {
        return ResponseEntity.status(admin(auth) ? 204 : 403).build();
    }

    @GetMapping("/history")
    public ResponseEntity<List<String>> history(Authentication auth) {
        if (!admin(auth)) return ResponseEntity.status(403).build();
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
            .body(db.queryForList("SELECT report FROM seo_audit ORDER BY id DESC LIMIT 50", String.class));
    }

    @PostMapping("/history")
    public ResponseEntity<Void> save(Authentication auth, @RequestBody JsonNode report) {
        if (!admin(auth)) return ResponseEntity.status(403).build();
        String json = report.toString();
        if (!report.path("url").isTextual() || !report.path("rows").isArray()
                || report.path("rows").size() != 20 || json.getBytes(StandardCharsets.UTF_8).length > 60000) {
            return ResponseEntity.badRequest().build();
        }
        db.update("INSERT INTO seo_audit (report) VALUES (?)", json);
        return ResponseEntity.noContent().build();
    }
}
