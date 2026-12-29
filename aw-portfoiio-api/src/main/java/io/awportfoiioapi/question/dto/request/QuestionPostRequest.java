package io.awportfoiioapi.question.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.web.multipart.MultipartFile;

@AllArgsConstructor
@NoArgsConstructor
@Data
public class QuestionPostRequest {
    // questionSetId 가 없으면 이 포트폴리오가 쓰는 질문지에 추가
    private Long portfolioId;
    @NotNull(message = "질문 단계는 필수입니다.")
    private Integer step;
    @NotNull(message = "질문 순서는 필수입니다.")
    private Integer order;
    @NotBlank(message = "질문 제목은 필수입니다.")
    private String title;
    private String description;
    @NotBlank(message = "질문 타입은 필수입니다.")
    private String type;
    private MultipartFile thumbnail;
    private Integer minLength;
    private Integer maxLength;
    private Boolean requireMinLength;
    private Boolean isRequired;
    private String options;
    private Long questionSetId;
    
}
