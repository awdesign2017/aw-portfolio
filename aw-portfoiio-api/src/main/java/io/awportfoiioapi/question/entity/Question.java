package io.awportfoiioapi.question.entity;


import io.awportfoiioapi.mapperd.DateSuperClass;
import io.awportfoiioapi.portfolio.entity.Portfolio;
import io.awportfoiioapi.questionset.entity.QuestionSet;
import jakarta.persistence.*;
import lombok.*;

import static jakarta.persistence.GenerationType.*;

@Table(name = "QUESTION")
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
@Builder
public class Question extends DateSuperClass {
    
    
    // 질문 ID
    @Id
    @Column(name = "QUESTION_ID")
    @GeneratedValue(strategy = IDENTITY)
    private Long id;
    
    // 포트폴리오 ID (질문지 도입 전 자료의 출처. 새 질문은 질문지에만 속해 비어 있음)
    @JoinColumn(name = "PORTFOLIO_ID")
    @ManyToOne(fetch = FetchType.LAZY)
    private Portfolio portfolio;
    
    // 질문지 ID
    @JoinColumn(name = "QUESTION_SET_ID")
    @ManyToOne(fetch = FetchType.LAZY)
    private QuestionSet questionSet;
    
    // 질문 단계
    @Column(name = "QUESTION_STEP")
    private Integer step;
}
