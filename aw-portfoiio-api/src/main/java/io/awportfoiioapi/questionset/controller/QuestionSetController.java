package io.awportfoiioapi.questionset.controller;

import io.awportfoiioapi.advice.exception.CategoryAndPortfolioException;
import io.awportfoiioapi.apiresponse.ApiResponse;
import io.awportfoiioapi.question.dto.response.QuestionGetResponse;
import io.awportfoiioapi.questionset.dto.QuestionSetDto.*;
import io.awportfoiioapi.questionset.service.QuestionSetService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 질문지 관리 (최고 관리자 전용)
 */
@RequestMapping("/api/question-sets")
@RestController
@RequiredArgsConstructor
public class QuestionSetController {
    
    private final QuestionSetService questionSetService;
    
    @GetMapping
    public List<SetItem> getSets(Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.getSets();
    }
    
    @GetMapping("/{id}/questions")
    public List<QuestionGetResponse> getQuestions(@PathVariable Long id, Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.getQuestions(id);
    }
    
    @GetMapping("/{id}/compare")
    public List<CompareItem> compare(@PathVariable Long id, Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.compare(id);
    }
    
    @PostMapping
    public CreateResponse create(@Validated @RequestBody CreateRequest request, Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.create(request);
    }
    
    @PutMapping("/{id}")
    public ApiResponse rename(@PathVariable Long id, @Validated @RequestBody RenameRequest request, Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.rename(id, request);
    }
    
    @PutMapping("/{id}/portfolios")
    public ApiResponse connect(@PathVariable Long id, @Validated @RequestBody ConnectRequest request, Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.connect(id, request);
    }
    
    @DeleteMapping("/{id}")
    public ApiResponse delete(@PathVariable Long id, Authentication auth) {
        requireSuperAdmin(auth);
        return questionSetService.delete(id);
    }
    
    // URL 권한 테이블에 없는 경로는 누구나 호출 가능하므로, 최고 관리자 여부를 여기서 직접 확인한다
    private static void requireSuperAdmin(Authentication auth) {
        if (auth == null || auth.getAuthorities().stream().noneMatch(a -> "ROLE_SUPER_ADMIN".equals(a.getAuthority()))) {
            throw new CategoryAndPortfolioException("최고 관리자만 질문지를 관리할 수 있습니다.", null);
        }
    }
}
