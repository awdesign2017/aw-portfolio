package io.awportfoiioapi.question.respotiroy.query;

import io.awportfoiioapi.excel.dto.response.ExcelColumnResponse;
import io.awportfoiioapi.question.dto.response.QuestionGetResponse;
import io.awportfoiioapi.question.entity.Question;

import java.util.List;

public interface QuestionQueryRepository {
    
    
    Boolean existsOrders(Long questionSetId, Integer step, Integer order);
    
    Question findBySetStep(Long questionSetId, Integer step);
    
    List<QuestionGetResponse>findByQuestions(Long questionSetId);
    
    List<ExcelColumnResponse> findByColumn(Long questionSetId);
    
    List<Question> findByQuestionSetId(Long questionSetId);
    
    void detachPortfolio(Long portfolioId);
    
}
