package io.awportfoiioapi.questionset.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 질문지(QUESTION_SET) 테이블과 연결 컬럼 준비.
 *
 * ddl-auto 가 none 이라 기동 시 직접 만든다. 요청을 받기 전에 끝나야 하므로 ApplicationRunner 가 아닌
 * InitializingBean 을 쓴다. 이미 처리된 항목은 건너뛰므로 여러 번 실행해도 결과가 같다.
 *
 * - 포트폴리오마다 있던 질문을 각각의 질문지로 옮긴다. (질문 번호 OPTIONS_ID 는 그대로)
 * - 기존 제출·임시저장에는 작성 당시의 질문지를 기록한다. 포트폴리오의 질문지를 바꿔도 예전 답변이 그대로 보인다.
 * - QUESTION.PORTFOLIO_ID 는 남겨 두어 이전 버전으로 되돌려도 동작한다.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class QuestionSetMigration implements InitializingBean {
    
    private final JdbcTemplate db;
    
    @Override
    public void afterPropertiesSet() {
        try {
            migrate();
        } catch (Exception e) {
            log.error("질문지(QUESTION_SET) 준비 실패 — 포트폴리오 질문·제출 기능이 동작하지 않습니다.", e);
        }
    }
    
    void migrate() {
        db.execute("""
                CREATE TABLE IF NOT EXISTS QUESTION_SET (
                    QUESTION_SET_ID     BIGINT       NOT NULL AUTO_INCREMENT,
                    QUESTION_SET_NAME   VARCHAR(255) NOT NULL,
                    SOURCE_PORTFOLIO_ID BIGINT       NULL,
                    REGIST_DATE         DATETIME(6)  NULL,
                    MODIFY_DATE         DATETIME(6)  NULL,
                    PRIMARY KEY (QUESTION_SET_ID)
                ) DEFAULT CHARSET = utf8mb4
                """);
        addColumn("PORTFOLIO");
        addColumn("QUESTION");
        addColumn("SUBMISSION");
        
        // 질문은 이제 질문지에 속하므로 포트폴리오 없이도 저장된다
        if ("NO".equals(db.queryForObject("""
                SELECT MAX(IS_NULLABLE) FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name = 'QUESTION' AND column_name = 'PORTFOLIO_ID'
                """, String.class))) {
            db.execute("ALTER TABLE QUESTION MODIFY COLUMN PORTFOLIO_ID BIGINT NULL");
        }
        
        // 이름은 최초 이전 때만 정한다. 이후에는 관리자가 바꾼 이름을 유지한다.
        int created = db.update("""
                INSERT INTO QUESTION_SET (QUESTION_SET_NAME, SOURCE_PORTFOLIO_ID, REGIST_DATE, MODIFY_DATE)
                SELECT CASE TRIM(P.PORTFOLIO_TITLE)
                           WHEN '표준형1' THEN '기본 질문지'
                           WHEN '서라온' THEN '주문형 세트'
                           ELSE COALESCE(P.PORTFOLIO_TITLE, '질문지') END,
                       P.PORTFOLIO_ID, NOW(), NOW()
                FROM PORTFOLIO P
                WHERE P.QUESTION_SET_ID IS NULL
                  AND NOT EXISTS (SELECT 1 FROM QUESTION_SET S WHERE S.SOURCE_PORTFOLIO_ID = P.PORTFOLIO_ID)
                ORDER BY P.PORTFOLIO_ID
                """);
        // MODIFY_DATE 를 그대로 다시 넣어 제출 목록의 수정일이 바뀌지 않게 한다
        int linked = 0;
        for (String table : new String[]{"PORTFOLIO", "QUESTION", "SUBMISSION"}) {
            linked += db.update("""
                    UPDATE %1$s
                    SET QUESTION_SET_ID = (SELECT MIN(S.QUESTION_SET_ID) FROM QUESTION_SET S WHERE S.SOURCE_PORTFOLIO_ID = %1$s.PORTFOLIO_ID),
                        MODIFY_DATE = MODIFY_DATE
                    WHERE QUESTION_SET_ID IS NULL
                      AND PORTFOLIO_ID IN (SELECT SOURCE_PORTFOLIO_ID FROM QUESTION_SET WHERE SOURCE_PORTFOLIO_ID IS NOT NULL)
                    """.formatted(table));
        }
        if (created + linked > 0) {
            log.info("질문지 이전: 질문지 {}개 생성, {}건 연결", created, linked);
        }
    }
    
    private void addColumn(String table) {
        Integer exists = db.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name = ? AND column_name = 'QUESTION_SET_ID'
                """, Integer.class, table);
        if (exists != null && exists == 0) {
            db.execute("ALTER TABLE " + table + " ADD COLUMN QUESTION_SET_ID BIGINT NULL");
            db.execute("CREATE INDEX IDX_" + table + "_QUESTION_SET ON " + table + " (QUESTION_SET_ID)");
        }
    }
}
