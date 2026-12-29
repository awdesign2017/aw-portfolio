package io.awportfoiioapi.questionset;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.awportfoiioapi.advice.exception.CustomException;
import io.awportfoiioapi.excel.dto.request.ExcelRequest;
import io.awportfoiioapi.excel.service.impl.ExcelServiceImpl;
import io.awportfoiioapi.portfolio.dto.response.PortfoliosGetDetailResponse;
import io.awportfoiioapi.portfolio.serivce.impl.PortfolioServiceImpl;
import io.awportfoiioapi.question.dto.request.QuestionPostRequest;
import io.awportfoiioapi.question.service.impl.QuestionServiceImpl;
import io.awportfoiioapi.questionset.config.QuestionSetMigration;
import io.awportfoiioapi.questionset.controller.QuestionSetController;
import io.awportfoiioapi.questionset.dto.QuestionSetDto.*;
import io.awportfoiioapi.questionset.service.QuestionSetService;
import io.awportfoiioapi.submission.dto.request.SubmissionPostDraftRequest;
import io.awportfoiioapi.submission.service.impl.SubmissionServiceImpl;
import io.awportfoiioapi.utils.S3FileUtils;
import jakarta.persistence.EntityManager;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * 질문지 도입 전 DB(question-set-old-schema.sql)에서 시작해 이전과 이후 동작을 확인한다.
 * 기본은 H2, 실제 MySQL 로 확인하려면 빈 DB 를 만들고 QUESTION_SET_TEST_DB 환경변수에 JDBC 주소를 넣는다.
 */
@DataJpaTest(properties = {
        "spring.sql.init.mode=always",
        "spring.sql.init.schema-locations=classpath:question-set-old-schema.sql",
        "spring.sql.init.encoding=UTF-8",
        "spring.jpa.hibernate.ddl-auto=none"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({QuestionSetMigration.class, QuestionSetService.class, QuestionServiceImpl.class, PortfolioServiceImpl.class,
        SubmissionServiceImpl.class, ExcelServiceImpl.class, ObjectMapper.class})
class QuestionSetTest {
    
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        String mysql = System.getenv("QUESTION_SET_TEST_DB");
        registry.add("spring.datasource.url", () -> mysql != null ? mysql : "jdbc:h2:mem:question_set;MODE=MySQL;DB_CLOSE_DELAY=-1");
        registry.add("spring.datasource.driver-class-name", () -> mysql != null ? "com.mysql.cj.jdbc.Driver" : "org.h2.Driver");
        registry.add("spring.datasource.username", () -> mysql != null ? "root" : "sa");
        registry.add("spring.datasource.password", () -> "");
        // H2 는 MODIFY COLUMN 으로 NOT NULL 을 풀지 못해 미리 푼다 (MySQL 에서는 이전 코드가 직접 푼다)
        if (mysql == null) registry.add("spring.sql.init.data-locations", () -> "classpath:question-set-h2.sql");
    }
    
    @MockitoBean S3FileUtils s3FileUtils;
    @MockitoBean PasswordEncoder passwordEncoder;
    
    @Autowired JdbcTemplate db;
    @Autowired EntityManager em;
    @Autowired QuestionSetMigration migration;
    @Autowired QuestionSetService sets;
    @Autowired QuestionServiceImpl questions;
    @Autowired PortfolioServiceImpl portfolios;
    @Autowired SubmissionServiceImpl submissions;
    @Autowired ExcelServiceImpl excel;
    
    @Test
    @DisplayName("이전: 포트폴리오마다 질문지가 생기고, 질문 번호와 제출 수정일은 그대로다. 다시 실행해도 바뀌지 않는다")
    void migrate() throws Exception {
        assertEquals(List.of("기본 질문지", "표준형2", "주문형 세트"),
                db.queryForList("SELECT QUESTION_SET_NAME FROM QUESTION_SET ORDER BY SOURCE_PORTFOLIO_ID", String.class));
        assertEquals(List.of(100L, 101L), ids(1L, null));
        assertEquals(List.of(200L, 201L, 202L), ids(2L, null));
        assertEquals(setOf(2), db.queryForObject("SELECT QUESTION_SET_ID FROM SUBMISSION WHERE SUBMISSION_ID = 1", Long.class));
        assertTrue(String.valueOf(db.queryForObject("SELECT MODIFY_DATE FROM SUBMISSION WHERE SUBMISSION_ID = 1", Object.class)).startsWith("2026-01-02"));
        
        List<Map<String, Object>> before = db.queryForList("SELECT * FROM QUESTION_SET ORDER BY QUESTION_SET_ID");
        migration.afterPropertiesSet();
        assertEquals(before, db.queryForList("SELECT * FROM QUESTION_SET ORDER BY QUESTION_SET_ID"));
    }
    
    @Test
    @DisplayName("연결을 바꿔도 이전 제출은 예전 질문으로 열리고 엑셀도 같다. 새 제출은 새 질문지를 기록한다")
    void connectKeepsOldSubmissions() throws Exception {
        String before = excelText(2L, 1L);
        assertTrue(before.contains("전용답변"));
        
        sets.connect(setOf(1), new ConnectRequest(List.of(2L)));
        flush();
        
        assertEquals(List.of(100L, 101L), ids(2L, null));
        assertEquals(List.of(200L, 201L, 202L), ids(2L, 1L));
        assertEquals(before, excelText(2L, 1L));
        // 다른 포트폴리오의 제출 번호로는 질문지를 바꿀 수 없다
        assertEquals(List.of(100L, 101L), ids(1L, 1L));
        
        Long fresh = submissions.temporaryStorage(draft(null, null)).getSubmissionId();
        // 연결이 바뀌기 전에 화면을 열어 둔 고객은 보고 있던 질문지로 저장된다
        Long stale = submissions.temporaryStorage(draft(null, setOf(2))).getSubmissionId();
        // 이어쓰기는 처음 질문지를 유지한다
        submissions.temporaryStorage(draft(1L, setOf(1)));
        flush();
        assertEquals(List.of(100L, 101L), ids(2L, fresh));
        assertEquals(List.of(200L, 201L, 202L), ids(2L, stale));
        assertEquals(List.of(200L, 201L, 202L), ids(2L, 1L));
    }
    
    @Test
    @DisplayName("비교: 공백·JSON 키 순서는 무시하고 실제로 다른 질문만 알려준다")
    void compare() {
        List<CompareItem> result = sets.compare(setOf(1));
        assertEquals(List.of(), result.get(0).differences());
        assertEquals(List.of("내용이 다른 질문: 1단계 '숙소명' (설명)", "연결하면 사라지는 질문: 2단계 '표준형2 전용'"), result.get(1).differences());
        assertEquals(3, result.get(2).differences().size());
    }
    
    @Test
    @DisplayName("원본 포트폴리오를 지워도 함께 쓰는 질문은 남는다")
    void deletePortfolioKeepsSharedQuestions() {
        Long base = setOf(1);
        sets.connect(base, new ConnectRequest(List.of(2L)));
        portfolios.deletePortfolio(1L);
        flush();
        assertEquals(List.of(100L, 101L), ids(2L, null));
    }
    
    @Test
    @DisplayName("질문지 복제·질문 추가·삭제 제한")
    void manageSets() {
        Long base = setOf(1);
        Long copy = sets.create(new CreateRequest(" 펜션 전용 ", base)).id();
        flush();
        assertEquals(2, sets.getQuestions(copy).size());
        assertThrows(CustomException.class, () -> sets.create(new CreateRequest("펜션 전용", null)));
        
        // 이미지 파일은 원본 질문지와 함께 쓰므로 지우지 않는다
        QuestionPostRequest request = new QuestionPostRequest(null, 5, 1, "새 질문", null, "TEXT", null, 10, 500, false, true, "", copy);
        questions.createQuestion(request);
        assertThrows(CustomException.class, () -> questions.createQuestion(request));
        flush();
        assertEquals(3, sets.getQuestions(copy).size());
        assertEquals(2, sets.getQuestions(base).size());
        sets.delete(copy);
        flush();
        verify(s3FileUtils, never()).deleteFile(any());
        assertEquals(2, sets.getQuestions(base).size());
        
        // 사용 중이거나 제출 자료가 있으면 삭제 불가
        assertThrows(CustomException.class, () -> sets.delete(base));
        Long old = setOf(2);
        sets.connect(base, new ConnectRequest(List.of(2L)));
        flush();
        assertThrows(CustomException.class, () -> sets.delete(old));
        
        SetItem first = sets.getSets().get(0);
        assertEquals("기본 질문지", first.name());
        assertEquals(2, first.questionCount());
        assertEquals(2, first.portfolios().size());
    }
    
    @Test
    @DisplayName("포트폴리오 복제는 같은 질문지를 쓰고, 목록에는 질문 수가 나온다")
    void copyPortfolio() {
        excel.copyPortfolio(1L);
        flush();
        var copied = portfolios.getPortfolioList().stream().filter(p -> p.getTitle().equals("표준형1 복사본")).findFirst().orElseThrow();
        assertEquals(setOf(1), copied.getQuestionSetId());
        assertEquals(2L, copied.getCount().getQuestions());
    }
    
    @Test
    @DisplayName("최고 관리자가 아니면 질문지 API 를 쓸 수 없다")
    void onlySuperAdmin() {
        QuestionSetController api = new QuestionSetController(sets);
        assertThrows(CustomException.class, () -> api.getSets(null));
        assertThrows(CustomException.class, () -> api.delete(setOf(1), new TestingAuthenticationToken("a", "", "ROLE_ADMIN")));
        assertEquals(3, api.getSets(new TestingAuthenticationToken("a", "", "ROLE_SUPER_ADMIN")).size());
    }
    
    private Long setOf(long portfolioId) {
        return db.queryForObject("SELECT QUESTION_SET_ID FROM QUESTION_SET WHERE SOURCE_PORTFOLIO_ID = ?", Long.class, portfolioId);
    }
    
    private List<Long> ids(Long portfolioId, Long submissionId) {
        return portfolios.getPortfolioDetailOptions(portfolioId, submissionId).stream().map(PortfoliosGetDetailResponse::getId).toList();
    }
    
    private SubmissionPostDraftRequest draft(Long submissionId, Long questionSetId) {
        return new SubmissionPostDraftRequest(submissionId, 1L, 2L, "{}", questionSetId, null);
    }
    
    private String excelText(Long portfolioId, Long submissionId) throws Exception {
        ExcelRequest request = new ObjectMapper().convertValue(Map.of("portfolioId", portfolioId, "submissionId", submissionId), ExcelRequest.class);
        List<String> cells = new ArrayList<>();
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(excel.createSubmissionExcel(request)))) {
            for (Row row : workbook.getSheetAt(0)) row.forEach(cell -> cells.add(cell.toString()));
        }
        return String.join("|", cells);
    }
    
    private void flush() {
        em.flush();
        em.clear();
    }
}
