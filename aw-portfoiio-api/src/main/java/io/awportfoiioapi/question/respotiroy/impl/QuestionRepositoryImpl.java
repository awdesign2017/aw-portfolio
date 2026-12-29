package io.awportfoiioapi.question.respotiroy.impl;

import com.querydsl.core.group.GroupBy;
import com.querydsl.jpa.impl.JPAQueryFactory;
import io.awportfoiioapi.excel.dto.response.ExcelColumnResponse;
import io.awportfoiioapi.excel.dto.response.QExcelColumnResponse;
import io.awportfoiioapi.options.enums.OptionsType;
import io.awportfoiioapi.question.dto.response.QQuestionGetResponse;
import io.awportfoiioapi.question.dto.response.QuestionGetResponse;
import io.awportfoiioapi.question.entity.Question;
import io.awportfoiioapi.question.respotiroy.query.QuestionQueryRepository;
import lombok.RequiredArgsConstructor;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static io.awportfoiioapi.options.entity.QOptions.options;
import static io.awportfoiioapi.question.entity.QQuestion.question;

@RequiredArgsConstructor
public class QuestionRepositoryImpl implements QuestionQueryRepository {
    
    private final JPAQueryFactory queryFactory;
    
    
    @Override
    public Boolean existsOrders(Long questionSetId, Integer step, Integer order) {
        return queryFactory
                .selectOne()
                .from(options)
                .join(options.question, question)
                .where(
                        question.questionSet.id.eq(questionSetId),
                        question.step.eq(step),
                        options.orders.eq(order)
                )
                .fetchFirst() != null;
    }
    
    @Override
    public Question findBySetStep(Long questionSetId, Integer step) {
        return queryFactory
                .selectFrom(question)
                .where(question.questionSet.id.eq(questionSetId), question.step.eq(step))
                .fetchFirst();
    }
    
    @Override
    public List<QuestionGetResponse> findByQuestions(Long questionSetId) {
        
        Map<Long, QuestionGetResponse> result =
                queryFactory
                        .from(options)
                        .join(options.question, question)
                        .where(question.questionSet.id.eq(questionSetId))
                        .transform(
                                GroupBy.groupBy(options.id).as(
                                        new QQuestionGetResponse(
                                                options.id,
                                                question.id,
                                                question.step,
                                                options.orders,
                                                options.title,
                                                options.description,
                                                options.type.stringValue().toLowerCase(),
                                                options.thumbnail,
                                                options.maxLength,
                                                options.minLength,
                                                options.minLengthIsActive,
                                                options.optionsIsActive,
                                                options.option
                                        )
                                )
                        );
        
        return new ArrayList<>(result.values());
    }
    
    @Override
    public List<ExcelColumnResponse> findByColumn(Long questionSetId) {
        return queryFactory
                .select(
                        new QExcelColumnResponse(
                                question.id,
                                options.id,
                                options.orders,
                                options.type.stringValue(),
                                options.title
                        )
                )
                .from(options)
                .join(options.question, question)
                .where(question.questionSet.id.eq(questionSetId) , options.type.ne(OptionsType.FILE))
                .orderBy(question.step.asc(),options.orders.asc())
                .fetch();

    }
    
    @Override
    public List<Question> findByQuestionSetId(Long questionSetId) {
        return queryFactory
                .selectFrom(question)
                .where(question.questionSet.id.eq(questionSetId))
                .fetch();
    }
    
    @Override
    public void detachPortfolio(Long portfolioId) {
        queryFactory
                .update(question)
                .setNull(question.portfolio)
                .where(question.portfolio.id.eq(portfolioId))
                .execute();
    }
}
