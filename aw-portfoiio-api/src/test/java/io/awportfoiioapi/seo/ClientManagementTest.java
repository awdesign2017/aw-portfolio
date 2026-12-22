package io.awportfoiioapi.seo;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.authentication.TestingAuthenticationToken;

import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

class ClientManagementTest {
    @Test void applyOnlyLastVerifiedAddress() throws Exception {
        var db = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:origins;MODE=MySQL;DB_CLOSE_DELAY=-1","sa",""));
        new SeoAuditInitializer(db).run(null);
        var api = new ClientController(db);
        var admin = new TestingAuthenticationToken("test","","ROLE_ADMIN");
        var user = new TestingAuthenticationToken("test","","ROLE_USER");
        var mapper = new ObjectMapper();
        var worker = new ClientQueue(db,mapper,"http://127.0.0.1:3001");
        String old = "https://example.org/";
        String next = "http://www.example.org/";
        api.register(admin,List.of(new ClientController.Entry("숙소","경주","2023",old)));
        db.update("UPDATE seo_client SET job='running',started_at=5,note='보존',sales='상담 중'");
        var result=mapper.createObjectNode().put("total",80);
        var report=result.putObject("report");
        report.putObject("connection").put("status","HTTP 접속").put("original",old).put("suggestion",next).put("detail","SSL 오류");
        var rows=report.putArray("rows");
        for(int i=0;i<20;i++)rows.addObject();
        worker.finish(1,5,result);
        assertEquals(old,db.queryForObject("SELECT website FROM seo_client",String.class));
        var body=Map.of("address",next);
        assertEquals(403,api.accept(user,1,body).getStatusCode().value());
        assertEquals(409,api.accept(admin,1,Map.of("address","https://other.org/")).getStatusCode().value());
        assertEquals(409,api.accept(admin,1,Map.of("address","http://example.org/")).getStatusCode().value());
        assertEquals(204,api.accept(admin,1,body).getStatusCode().value());
        assertEquals(409,api.accept(admin,1,body).getStatusCode().value());
        assertEquals(1,db.queryForObject("SELECT count(*) FROM seo_client WHERE website=? AND operating='HTTP 접속' AND note='보존' AND sales='상담 중' AND total=80",Integer.class,next));
    }

    @Test void managerWorkflow() throws Exception {
        var db = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:customers;MODE=MySQL;DB_CLOSE_DELAY=-1","sa",""));
        var init = new SeoAuditInitializer(db);
        init.run(null);
        var api = new ClientController(db);
        var admin = new TestingAuthenticationToken("test","","ROLE_ADMIN");
        var user = new TestingAuthenticationToken("test","","ROLE_USER");
        var mapper = new ObjectMapper();
        var rows = IntStream.range(0,500).mapToObj(i->new ClientController.Entry("숙소"+i,"경주","2025","https://h"+i+".example.com/")).toList();
        assertEquals(403,api.list(user).getStatusCode().value());
        assertEquals(403,api.register(user,rows).getStatusCode().value());
        assertEquals(403,api.change(user,null).getStatusCode().value());
        assertEquals(Map.of("inserted",500,"invalid",0,"duplicates",0),api.register(admin,rows).getBody());
        var dup=new ClientController.Entry("중복","경주","","http://www.h0.example.com");
        var bad=new ClientController.Entry("오류","경주","","file:///etc");
        assertEquals(Map.of("inserted",0,"invalid",1,"duplicates",1),api.register(admin,List.of(dup,bad)).getBody());
        var ids=List.of(1L,2L);
        api.change(admin,new ClientController.Change(ids,"sales","계약 완료"));
        api.change(admin,new ClientController.Change(List.of(2L),"operating","운영 중단"));
        api.change(admin,new ClientController.Change(List.of(1L),"note","전화 예정"));
        assertEquals(Map.of("changed",1),api.change(admin,new ClientController.Change(ids,"queue","")).getBody());
        assertEquals(Map.of("changed",1),api.change(admin,new ClientController.Change(ids,"cancel","")).getBody());
        api.change(admin,new ClientController.Change(ids,"queue",""));
        init.run(null);
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var worker=new ClientQueue(db,mapper,"http://127.0.0.1:"+server.getAddress().getPort());
        assertEquals(403,worker.claim("wrong").getStatusCode().value());
        var res=mapper.createObjectNode().put("total",85).put("seo",91).put("geo",78);
        var report=res.putObject("report").putArray("rows");
        for(int i=0;i<20;i++)report.addObject();
        server.createContext("/admin/seo/worker",exchange->{
            var key=exchange.getRequestHeaders().getFirst("X-Job-Key");
            var target=worker.claim(key);
            if(!rows.get(0).url().equals(target.getBody()) || worker.claim(key).getStatusCode().value()!=403){
                exchange.sendResponseHeaders(403,-1);
            } else {
                byte[] bytes=mapper.writeValueAsBytes(res);
                exchange.sendResponseHeaders(200,bytes.length);
                exchange.getResponseBody().write(bytes);
            }
            exchange.close();
        });
        server.start();
        try {
            worker.process();
            assertEquals(500,((List<?>)api.list(admin).getBody()).size());
            assertEquals(1,((List<?>)api.reports(admin,1).getBody()).size());
            assertEquals("접속 성공",db.queryForObject("SELECT operating FROM seo_client WHERE id=1",String.class));
            api.change(admin,new ClientController.Change(ids,"queue",""));
            res.removeAll().put("reason","DNS");
            worker.process();
            assertEquals("확인 필요",db.queryForObject("SELECT operating FROM seo_client WHERE id=1",String.class));
            assertEquals(85,db.queryForObject("SELECT total FROM seo_client WHERE id=1",Integer.class));
            assertEquals("계약 완료",db.queryForObject("SELECT sales FROM seo_client WHERE id=1",String.class));
            assertEquals("전화 예정",db.queryForObject("SELECT note FROM seo_client WHERE id=1",String.class));
        } finally { server.stop(0); }
    }
}
