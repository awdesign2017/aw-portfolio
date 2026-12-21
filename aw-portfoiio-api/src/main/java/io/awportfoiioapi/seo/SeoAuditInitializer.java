package io.awportfoiioapi.seo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
public class SeoAuditInitializer implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SeoAuditInitializer.class);
    static final String EXISTS = """
        SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'seo_audit'
        """;

    private final JdbcTemplate db;

    public SeoAuditInitializer(JdbcTemplate db) {
        this.db = db;
    }

    @Override
    public void run(ApplicationArguments args) {
        initialize(EXISTS, "seo-audit");
        initialize(EXISTS.replace("seo_audit", "seo_client"), "seo-client");
    }

    private void initialize(String query, String resource) {
        try {
            if (Integer.valueOf(0).equals(db.queryForObject(query, Integer.class))) {
                var sql = new ClassPathResource("seo/" + resource + ".sql");
                db.execute(sql.getContentAsString(StandardCharsets.UTF_8));
                log.info("SEO table initialized via {}", resource);
            }
        } catch (DataAccessException | IOException e) {
            // History is optional. Keep the rest of the portfolio and the audit endpoint available.
            log.warn("SEO initialization failed. Check DB permissions or apply deploy/{}.sql.", resource, e);
        }
    }
}
