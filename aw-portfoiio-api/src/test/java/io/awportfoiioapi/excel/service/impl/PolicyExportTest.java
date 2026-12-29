package io.awportfoiioapi.excel.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.awportfoiioapi.excel.dto.request.ExcelRequest;
import io.awportfoiioapi.excel.dto.response.ExcelColumnResponse;
import io.awportfoiioapi.portfolio.entity.Portfolio;
import io.awportfoiioapi.portfolio.repository.PortfolioRepository;
import io.awportfoiioapi.question.respotiroy.QuestionRepository;
import io.awportfoiioapi.questionset.entity.QuestionSet;
import io.awportfoiioapi.submission.entity.Submission;
import io.awportfoiioapi.submission.repository.SubmissionRepository;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class PolicyExportTest {
    private List<String> export(String json) throws IOException {
        QuestionRepository questions = mock(QuestionRepository.class);
        SubmissionRepository submissions = mock(SubmissionRepository.class);
        PortfolioRepository portfolios = mock(PortfolioRepository.class);
        Portfolio portfolio = mock(Portfolio.class);
        Submission submission = mock(Submission.class);
        when(portfolio.getTitle()).thenReturn("표준형");
        when(portfolios.findById(1L)).thenReturn(Optional.of(portfolio));
        when(questions.findByColumn(1L)).thenReturn(List.of(
                new ExcelColumnResponse(1L, 1L, 1, "SPECIAL", "시설"),
                new ExcelColumnResponse(2L, 2L, 2, "REFUND", "환불")));
        when(submissions.findById(2L)).thenReturn(Optional.of(submission));
        when(submission.getSubmissionJson()).thenReturn(json);
        when(submission.getQuestionSet()).thenReturn(QuestionSet.builder().id(1L).build());
        var service = new ExcelServiceImpl(questions, submissions, portfolios, null, new ObjectMapper());
        byte[] result = service.createSubmissionExcel(new ExcelRequest(1L, 2L));
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(result))) {
            var row = workbook.getSheetAt(0).getRow(1);
            return List.of(row.getCell(1).toString(), row.getCell(3).toString());
        }
    }

    @Test
    void separatesFeeFromRefundAndIncludesPeakAndNote() throws IOException {
        var cells = export("""
                {"specials":[{"name":"스파","desc":"개별 스파","details":{"입욕제":"사용 가능"}}],
                 "refunds":[{"id":"refund-1","percent":"10"},{"id":"refund-2","percent":0},{"day":"7","percent":"100"}],
                 "peakRefunds":[{"percent":""},{"percent":"20"}],"refundNote":"7월부터 적용"}
                """);
        assertThat(cells.get(0)).contains("스파");
        assertThat(cells.get(1)).contains("수수료 10%", "방문 당일 0% 환불", "방문 7일 전 100% 환불",
                "[성수기] 기본 취소 수수료 없음", "방문 당일 20% 환불", "7월부터 적용")
                .doesNotContain("당일 10%", "방문 일 전");
    }

    @Test
    void supportsOlderSubmissionsWithoutFeeRow() throws IOException {
        var cells = export("""
                {"noSpecials":true,"refunds":[{"id":"refund-1","percent":"0"},{"day":"5","percent":"80"}]}
                """);
        assertThat(cells.get(0)).isEqualTo("해당 없음");
        assertThat(cells.get(1)).contains("수수료 없음", "당일 0% 환불", "5일 전 80% 환불");
    }
}
