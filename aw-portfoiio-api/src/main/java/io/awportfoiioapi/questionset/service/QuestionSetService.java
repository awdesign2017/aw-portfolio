package io.awportfoiioapi.questionset.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.querydsl.core.Tuple;
import com.querydsl.jpa.impl.JPAQueryFactory;
import io.awportfoiioapi.advice.exception.CategoryAndPortfolioException;
import io.awportfoiioapi.apiresponse.ApiResponse;
import io.awportfoiioapi.options.entity.Options;
import io.awportfoiioapi.options.respotiroy.OptionsRepository;
import io.awportfoiioapi.portfolio.entity.Portfolio;
import io.awportfoiioapi.portfolio.repository.PortfolioRepository;
import io.awportfoiioapi.question.dto.response.QuestionGetResponse;
import io.awportfoiioapi.question.entity.Question;
import io.awportfoiioapi.question.respotiroy.QuestionRepository;
import io.awportfoiioapi.question.service.QuestionService;
import io.awportfoiioapi.questionset.dto.QuestionSetDto.*;
import io.awportfoiioapi.questionset.entity.QuestionSet;
import io.awportfoiioapi.questionset.repository.QuestionSetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

import static io.awportfoiioapi.options.entity.QOptions.options;
import static io.awportfoiioapi.portfolio.entity.QPortfolio.portfolio;
import static io.awportfoiioapi.question.entity.QQuestion.question;
import static io.awportfoiioapi.submission.entity.QSubmission.submission;

@Service
@Transactional
@RequiredArgsConstructor
public class QuestionSetService {
    
    private final QuestionSetRepository questionSetRepository;
    private final QuestionRepository questionRepository;
    private final OptionsRepository optionsRepository;
    private final PortfolioRepository portfolioRepository;
    private final QuestionService questionService;
    private final JPAQueryFactory queryFactory;
    private final ObjectMapper mapper;
    
    @Transactional(readOnly = true)
    public List<SetItem> getSets() {
        Map<Long, Long> questionCounts = counts(queryFactory
                .select(question.questionSet.id, options.count())
                .from(options)
                .join(options.question, question)
                .where(question.questionSet.isNotNull())
                .groupBy(question.questionSet.id)
                .fetch());
        Map<Long, Long> submissionCounts = counts(queryFactory
                .select(submission.questionSet.id, submission.count())
                .from(submission)
                .where(submission.questionSet.isNotNull())
                .groupBy(submission.questionSet.id)
                .fetch());
        Map<Long, List<PortfolioItem>> portfolios = queryFactory
                .selectFrom(portfolio)
                .where(portfolio.questionSet.isNotNull())
                .orderBy(portfolio.orders.asc())
                .fetch()
                .stream()
                .collect(Collectors.groupingBy(p -> p.getQuestionSet().getId(),
                        Collectors.mapping(p -> new PortfolioItem(p.getId(), p.getTitle()), Collectors.toList())));
        
        // 여러 포트폴리오가 함께 쓰는 질문지가 위로 오도록 정렬
        return questionSetRepository.findAll(Sort.by("id")).stream()
                .map(set -> new SetItem(set.getId(), set.getName(),
                        questionCounts.getOrDefault(set.getId(), 0L),
                        submissionCounts.getOrDefault(set.getId(), 0L),
                        portfolios.getOrDefault(set.getId(), List.of())))
                .sorted(Comparator.comparingInt((SetItem set) -> set.portfolios().size()).reversed())
                .toList();
    }
    
    @Transactional(readOnly = true)
    public List<QuestionGetResponse> getQuestions(Long id) {
        return questionService.getQuestionBySet(find(id).getId());
    }
    
    public CreateResponse create(CreateRequest request) {
        QuestionSet set = questionSetRepository.save(QuestionSet.builder().name(uniqueName(request.name())).build());
        if (request.copyFromId() != null) {
            copyQuestions(find(request.copyFromId()), set);
        }
        return new CreateResponse(set.getId());
    }
    
    public ApiResponse rename(Long id, RenameRequest request) {
        QuestionSet set = find(id);
        if (!set.getName().equals(request.name().trim())) {
            set.rename(uniqueName(request.name()));
        }
        return new ApiResponse(200, true, "질문지 이름이 변경되었습니다.");
    }
    
    // 포트폴리오나 제출 자료가 쓰고 있으면 삭제하지 않는다
    public ApiResponse delete(Long id) {
        QuestionSet set = find(id);
        if (queryFactory.selectFrom(portfolio).where(portfolio.questionSet.id.eq(id)).fetchFirst() != null) {
            throw new CategoryAndPortfolioException("포트폴리오가 사용 중인 질문지는 삭제할 수 없습니다.", null);
        }
        if (queryFactory.selectFrom(submission).where(submission.questionSet.id.eq(id)).fetchFirst() != null) {
            throw new CategoryAndPortfolioException("이 질문지로 작성된 제출 자료가 있어 삭제할 수 없습니다.", null);
        }
        for (Options option : findOptions(id)) {
            questionService.deleteQuestion(option.getId());
        }
        questionRepository.deleteAll(questionRepository.findByQuestionSetId(id));
        questionSetRepository.delete(set);
        return new ApiResponse(200, true, "질문지가 삭제되었습니다.");
    }
    
    // 선택한 질문지로 바꿨을 때 포트폴리오마다 무엇이 달라지는지
    @Transactional(readOnly = true)
    public List<CompareItem> compare(Long id) {
        find(id);
        Map<Long, List<Options>> bySet = queryFactory
                .selectFrom(options)
                .join(options.question, question).fetchJoin()
                .where(question.questionSet.isNotNull())
                .fetch()
                .stream()
                .collect(Collectors.groupingBy(o -> o.getQuestion().getQuestionSet().getId()));
        List<Options> base = bySet.getOrDefault(id, List.of());
        
        return queryFactory
                .selectFrom(portfolio)
                .leftJoin(portfolio.questionSet).fetchJoin()
                .orderBy(portfolio.orders.asc())
                .fetch()
                .stream()
                .map(p -> {
                    QuestionSet current = p.getQuestionSet();
                    Long currentId = current == null ? null : current.getId();
                    List<String> differences = id.equals(currentId) ? List.of()
                            : QuestionDiff.compare(base, currentId == null ? List.of() : bySet.getOrDefault(currentId, List.of()), mapper);
                    return new CompareItem(p.getId(), p.getTitle(), currentId, current == null ? null : current.getName(), differences);
                })
                .toList();
    }
    
    // 제출 자료는 작성 당시의 질문지를 따로 기억하므로 바꾸지 않는다
    public ApiResponse connect(Long id, ConnectRequest request) {
        QuestionSet set = find(id);
        List<Portfolio> portfolios = portfolioRepository.findAllById(request.portfolioIds());
        portfolios.forEach(p -> p.updateQuestionSet(set));
        return new ApiResponse(200, true, "포트폴리오 " + portfolios.size() + "개에 '" + set.getName() + "'을(를) 연결했습니다.");
    }
    
    private void copyQuestions(QuestionSet source, QuestionSet target) {
        Map<Long, Question> copies = new HashMap<>();
        for (Options option : findOptions(source.getId())) {
            Question copied = copies.computeIfAbsent(option.getQuestion().getId(), key ->
                    questionRepository.save(Question.builder()
                            .questionSet(target)
                            .step(option.getQuestion().getStep())
                            .build()));
            // 예시 이미지는 같은 파일을 함께 쓴다 (QuestionServiceImpl 이 다른 질문이 쓰는 파일은 지우지 않음)
            optionsRepository.save(Options.builder()
                    .question(copied)
                    .orders(option.getOrders())
                    .title(option.getTitle())
                    .description(option.getDescription())
                    .type(option.getType())
                    .thumbnail(option.getThumbnail())
                    .minLength(option.getMinLength())
                    .maxLength(option.getMaxLength())
                    .minLengthIsActive(option.getMinLengthIsActive())
                    .optionsIsActive(option.getOptionsIsActive())
                    .option(option.getOption())
                    .build());
        }
    }
    
    private List<Options> findOptions(Long setId) {
        return queryFactory
                .selectFrom(options)
                .join(options.question, question).fetchJoin()
                .where(question.questionSet.id.eq(setId))
                .orderBy(question.step.asc(), options.orders.asc())
                .fetch();
    }
    
    private QuestionSet find(Long id) {
        return questionSetRepository.findById(id)
                .orElseThrow(() -> new CategoryAndPortfolioException("존재하지 않는 질문지입니다.", null));
    }
    
    private String uniqueName(String name) {
        String trimmed = name.trim();
        if (questionSetRepository.existsByName(trimmed)) {
            throw new CategoryAndPortfolioException("이미 같은 이름의 질문지가 있습니다.", null);
        }
        return trimmed;
    }
    
    private static Map<Long, Long> counts(List<Tuple> rows) {
        return rows.stream().collect(Collectors.toMap(row -> row.get(0, Long.class), row -> row.get(1, Long.class)));
    }
}
