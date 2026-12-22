package io.awportfoiioapi.seo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.CompletableFuture;

@RestController
public class ClientQueue {
    private static final Logger log = LoggerFactory.getLogger(ClientQueue.class);
    private final AtomicBoolean busy = new AtomicBoolean();
    private final AtomicReference<Ticket> pending = new AtomicReference<>();
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final URI worker;
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(4)).build();
    private volatile long retryAfter;
    record Ticket(String key,String url){}
    record Task(long id,String url){}

    public ClientQueue(JdbcTemplate db, ObjectMapper mapper,
                       @Value("${seo.worker-origin:http://127.0.0.1:3001}") String origin) {
        this.db=db;
        this.mapper=mapper;
        worker=URI.create(origin+"/admin/seo/worker");
    }

    // The caller cannot choose a target. Each job authorizes one read of its registered URL.
    @PostMapping("/api/admin-seo/claim")
    public ResponseEntity<String> claim(@RequestHeader("X-Job-Key") String key) {
        Ticket ticket=pending.get();
        if(ticket==null || !ticket.key().equals(key) || !pending.compareAndSet(ticket,null))
            return ResponseEntity.status(403).build();
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(ticket.url());
    }

    @Scheduled(initialDelay=15000, fixedDelay=7000)
    public void tick(){
        if(System.currentTimeMillis()<retryAfter || !busy.compareAndSet(false,true)) return;
        CompletableFuture.runAsync(()->{
            try { process(); }
            catch(Exception e){
                retryAfter=System.currentTimeMillis()+60000;
                log.warn("SEO worker unavailable. Retrying in one minute.",e);
            } finally { pending.set(null); busy.set(false); }
        });
    }

    void process() throws Exception {
        long now=System.currentTimeMillis();
        var tasks=db.query("SELECT id,website FROM seo_client WHERE job='waiting' OR (job='running' AND started_at<?) ORDER BY queued_at,id LIMIT 1",
                (rs,i)->new Task(rs.getLong(1),rs.getString(2)),now-120000);
        if(tasks.isEmpty())return;
        var task=tasks.get(0);
        if(db.update("UPDATE seo_client SET job='running',started_at=? WHERE id=? AND (job='waiting' OR (job='running' AND started_at<?))",
                now,task.id(),now-120000)!=1)return;
        try {
            var ticket=new Ticket(UUID.randomUUID().toString(),task.url());
            pending.set(ticket);
            var request=HttpRequest.newBuilder(worker).timeout(Duration.ofSeconds(65)).header("X-Job-Key",ticket.key())
                .POST(HttpRequest.BodyPublishers.noBody()).build();
            var response=http.send(request,HttpResponse.BodyHandlers.ofString());
            if(response.statusCode()!=200 || pending.get()!=null)throw new IllegalStateException("Worker HTTP "+response.statusCode());
            finish(task.id(),now,mapper.readTree(response.body()));
        } catch(Exception e){
            db.update("UPDATE seo_client SET job='waiting' WHERE id=? AND started_at=? AND job='running'",task.id(),now);
            throw e;
        } finally { pending.set(null); }
    }

    void finish(long id,long start,JsonNode result){
        var report=result.path("report");
        long time=System.currentTimeMillis();
        if(report.path("rows").size()==20 && report.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=60000){
            var connection=report.path("connection");
            String status=connection.path("status").asText("접속 성공");
            String detail=connection.path("detail").asText("");
            db.update("UPDATE seo_client SET previous_report=report,report=?,total=?,seo=?,geo=?,operating=?,detail=?,job='idle',checked_at=? WHERE id=? AND job='running' AND started_at=?",
                report.toString(),result.path("total").asInt(),result.path("seo").asInt(),result.path("geo").asInt(),status,detail,time,id,start);
        } else {
            String reason=result.path("reason").asText("보고서 확인 필요");
            db.update("UPDATE seo_client SET operating='확인 필요',detail=?,job='idle',checked_at=? WHERE id=? AND job='running' AND started_at=?",
                    reason.substring(0,Math.min(reason.length(),140)),time,id,start);
        }
    }
}
