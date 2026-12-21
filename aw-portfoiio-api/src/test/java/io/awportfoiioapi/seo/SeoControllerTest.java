package io.awportfoiioapi.seo;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SeoControllerTest {
    @Test void roundTripSql() throws Exception {
        var ds = new org.springframework.jdbc.datasource.DriverManagerDataSource(
            "jdbc:h2:mem:seo;MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        var db = new JdbcTemplate(ds);
        var initializer = new SeoAuditInitializer(db);
        initializer.run(null);
        var admin = new TestingAuthenticationToken("test", "", "ROLE_ADMIN");
        var api = new SeoController(db);
        var data = new ObjectMapper().createObjectNode().put("url", "https://example.org");
        var rows = data.putArray("rows");
        for (int i = 0; i < 20; i++) rows.addObject().put("e", "경주 숙소");
        for (int i = 0; i < 51; i++) api.save(admin, data.put("title", "호텔 " + i));
        initializer.run(null);
        var saved = api.history(admin).getBody();
        assertEquals(50, saved.size());
        assertEquals(data.toString(), saved.get(0));
    }

    @Test void existingTableDoesNotRequireCreatePermission() {
        var db = mock(JdbcTemplate.class);
        when(db.queryForObject(SeoAuditInitializer.EXISTS, Integer.class)).thenReturn(1);
        new SeoAuditInitializer(db).run(null);
        verify(db, never()).execute(anyString());
    }

    @Test void deniedCreationDoesNotBlockStartupOrDiagnosis() {
        var db = mock(JdbcTemplate.class);
        when(db.queryForObject(SeoAuditInitializer.EXISTS, Integer.class)).thenReturn(0);
        doThrow(new DataAccessResourceFailureException("CREATE denied")).when(db).execute(anyString());
        assertDoesNotThrow(() -> new SeoAuditInitializer(db).run(null));
        verify(db).execute(contains("CREATE TABLE IF NOT EXISTS seo_audit"));
        var admin = new TestingAuthenticationToken("test", "", "ROLE_ADMIN");
        assertEquals(204, new SeoController(db).access(admin).getStatusCode().value());
        assertEquals(503, new SeoController(db).historyUnavailable().getStatusCode().value());
    }

    @Test void checkRolesAndPersistence() throws Exception {
        var db = mock(JdbcTemplate.class);
        var api = new SeoController(db);
        var user = new TestingAuthenticationToken("test", "", "ROLE_USER");
        assertEquals(403, api.access(null).getStatusCode().value());
        assertEquals(403, api.history(user).getStatusCode().value());
        assertEquals(403, api.save(user, null).getStatusCode().value());
        verifyNoInteractions(db);
        var mapper = new ObjectMapper();
        var report = mapper.createObjectNode().put("url", "https://example.org");
        var rows = report.putArray("rows");
        for (String role : new String[]{"ROLE_ADMIN", "ROLE_SUPER_ADMIN"}) {
            var admin = new TestingAuthenticationToken("test", "", role);
            assertEquals(204, api.access(admin).getStatusCode().value());
            assertEquals(200, api.history(admin).getStatusCode().value());
            rows.removeAll();
            assertEquals(400, api.save(admin, report).getStatusCode().value());
            for(int i = 0; i < 20; i++) rows.addObject();
            assertEquals(204, api.save(admin, report).getStatusCode().value());
        }
        verify(db, times(2)).update(eq("INSERT INTO seo_audit (report) VALUES (?)"), eq(report.toString()));
    }
}
