package io.awportfoiioapi.seo;

import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/admin-seo/clients")
public class ClientController {
    private final JdbcTemplate db;
    public ClientController(JdbcTemplate db) { this.db = db; }

    record Entry(String name, String region, String year, String url) {
        String key() {
            if (name == null || name.isBlank() || name.length()>150 || region==null || region.length()>80
                    || year==null || year.length()>20 || url==null || url.length()>700) return null;
            try {
                URI uri = URI.create(url);
                String host = uri.getHost();
                if (!Set.of("http","https").contains(uri.getScheme()) || host==null || !host.matches(".*[.][a-zA-Z]{2,}|.*[.]xn--[a-zA-Z0-9-]+")
                        || uri.getUserInfo()!=null || uri.getPort()!=-1 || uri.getQuery()!=null || uri.getFragment()!=null) return null;
                return host.toLowerCase(java.util.Locale.ROOT).replaceFirst("^www[.]","")
                    + uri.getRawPath().replaceFirst("/$","");
            } catch (IllegalArgumentException | NullPointerException e) { return null; }
        }
    }
    record Row(long id, String name, String region, String year, String url, String sales, String note,
               String operating, String detail, String job, Long checked, Integer total, Integer seo, Integer geo) {}
    record Change(List<Long> ids, String action, String value) {}

    @ExceptionHandler(DataAccessException.class)
    ResponseEntity<Void> unavailable(){return ResponseEntity.status(503).build();}

    @GetMapping
    public ResponseEntity<?> list(Authentication auth) {
        if (!SeoController.admin(auth)) return ResponseEntity.status(403).build();
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(db.query(
            "SELECT id,company,region,production,website,sales,note,operating,detail,job,checked_at,total,seo,geo FROM seo_client ORDER BY id DESC",
            (rs,i)->new Row(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),
                rs.getString(6),rs.getString(7),rs.getString(8),rs.getString(9),rs.getString(10),
                rs.getObject(11,Long.class),rs.getObject(12,Integer.class),rs.getObject(13,Integer.class),rs.getObject(14,Integer.class))));
    }

    @GetMapping("/{id}/reports")
    public ResponseEntity<?> reports(Authentication auth, @PathVariable long id){
        if (!SeoController.admin(auth)) return ResponseEntity.status(403).build();
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(db.query(
            "SELECT report,previous_report FROM seo_client WHERE id=? AND report IS NOT NULL",
            rs -> {
                if(!rs.next()) return List.<String>of();
                String first=rs.getString(1), last=rs.getString(2);
                return last==null? List.of(first):List.of(first,last);
            }, id));
    }

    @PostMapping
    public ResponseEntity<?> register(Authentication auth, @RequestBody List<Entry> rows) {
        if (!SeoController.admin(auth)) return ResponseEntity.status(403).build();
        if (rows.isEmpty() || rows.size()>1000) return ResponseEntity.badRequest().build();
        int inserted=0, invalid=0;
        for(Entry row:rows) {
            String key=row==null?null:row.key();
            if(key==null){invalid++;continue;}
            try {
                inserted+=db.update("INSERT INTO seo_client (company,region,production,website,site_key) VALUES (?,?,?,?,?)",
                        row.name().trim(),row.region(),row.year(),row.url(),key);
            } catch(DuplicateKeyException ignored) { /* Preserve existing sales notes and scores. */ }
        }
        return ResponseEntity.ok(Map.of("inserted",inserted,"invalid",invalid,"duplicates",rows.size()-invalid-inserted));
    }

    // Only apply the last tested origin. Keep the original path, site key and all sales history.
    @PostMapping("/{id}/address")
    public ResponseEntity<?> accept(Authentication auth, @PathVariable long id, @RequestBody Map<String,String> request) {
        if (!SeoController.admin(auth)) return ResponseEntity.status(403).build();
        String address=request.get("address");
        String key=new Entry("site","","",address).key();
        if (key==null) return ResponseEntity.badRequest().build();
        var reports=db.queryForList("SELECT report FROM seo_client WHERE id=? AND site_key=? AND job='idle' AND operating IN ('주소 확인','HTTP 접속')",String.class,id,key);
        if(reports.isEmpty()||reports.get(0)==null) return ResponseEntity.status(409).build();
        String previous=reports.get(0);
        try {
            var info=new com.fasterxml.jackson.databind.ObjectMapper().readTree(previous).path("connection");
            if(!address.equals(info.path("suggestion").asText())) return ResponseEntity.status(409).build();
            String status=info.path("status").asText().equals("HTTP 접속")?"HTTP 접속":"접속 성공";
            int count=db.update("UPDATE seo_client SET website=?,operating=?,detail=? WHERE id=? AND site_key=? AND job='idle' AND website=? AND report=? AND operating IN ('주소 확인','HTTP 접속')",
                address,status,status.equals("HTTP 접속")?"HTTP 연결 · HTTPS 인증서 확인":"",id,key,info.path("original").asText(),previous);
            return ResponseEntity.status(count==1?204:409).build();
        } catch(com.fasterxml.jackson.core.JsonProcessingException e) {
            return ResponseEntity.status(409).build();
        }
    }

    @PostMapping("/change")
    public ResponseEntity<?> change(Authentication auth, @RequestBody Change c){
        if (!SeoController.admin(auth)) return ResponseEntity.status(403).build();
        if(c.ids()==null || c.ids().isEmpty() || c.ids().size()>1000 || c.action()==null || c.value()==null)
            return ResponseEntity.badRequest().build();
        String value=c.value();
        String sql=switch(c.action()){
            case "sales" -> Set.of("미안내","안내 완료","상담 중","견적 발송","계약 완료","작업 중","작업 완료","보류").contains(value) ? "sales=?" : null;
            case "note" -> value.length()<=1000 && c.ids().size()==1 ? "note=?" : null;
            case "operating" -> Set.of("운영 중단","운영 중","미확인").contains(value) ? "operating=?,detail='직접 확인',job='idle'" : null;
            case "queue" -> "job='waiting',queued_at=?";
            case "cancel" -> "job='idle'";
            default -> null;
        };
        if(sql==null) return ResponseEntity.badRequest().build();
        var args=new java.util.ArrayList<Object>();
        if(sql.contains("?")) args.add(c.action().equals("queue")?System.currentTimeMillis():value);
        args.addAll(c.ids());
        String where=switch(c.action()){
            case "queue" -> " AND job='idle' AND operating<>'운영 중단'";
            case "cancel" -> " AND job='waiting'";
            case "operating" -> " AND job<>'running'";
            default -> "";
        };
        int count=db.update("UPDATE seo_client SET "+sql+" WHERE id IN ("+
            String.join(",",java.util.Collections.nCopies(c.ids().size(),"?"))+")"+where,args.toArray());
        return ResponseEntity.ok(Map.of("changed",count));
    }
}
