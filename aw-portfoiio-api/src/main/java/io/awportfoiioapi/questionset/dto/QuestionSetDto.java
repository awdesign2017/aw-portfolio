package io.awportfoiioapi.questionset.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * 질문지 관리 API 요청·응답
 */
public final class QuestionSetDto {
    
    private QuestionSetDto() {
    }
    
    // copyFromId 가 있으면 그 질문지의 질문을 복제
    public record CreateRequest(@NotBlank(message = "질문지 이름은 필수입니다.") @Size(max = 100, message = "질문지 이름은 100자 이하로 입력해 주세요.") String name,
                                Long copyFromId) {
    }
    
    public record CreateResponse(Long id) {
    }
    
    public record RenameRequest(@NotBlank(message = "질문지 이름은 필수입니다.") @Size(max = 100, message = "질문지 이름은 100자 이하로 입력해 주세요.") String name) {
    }
    
    public record ConnectRequest(@NotEmpty(message = "연결할 포트폴리오를 선택해 주세요.") List<Long> portfolioIds) {
    }
    
    public record PortfolioItem(Long id, String title) {
    }
    
    public record SetItem(Long id, String name, long questionCount, long submissionCount, List<PortfolioItem> portfolios) {
    }
    
    // 이 질문지와 포트폴리오가 지금 쓰는 질문지의 차이 (비어 있으면 질문이 같음)
    public record CompareItem(Long portfolioId, String title, Long questionSetId, String questionSetName, List<String> differences) {
    }
}
