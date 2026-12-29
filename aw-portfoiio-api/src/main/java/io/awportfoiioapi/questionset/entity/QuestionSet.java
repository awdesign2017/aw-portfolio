package io.awportfoiioapi.questionset.entity;

import io.awportfoiioapi.mapperd.DateSuperClass;
import jakarta.persistence.*;
import lombok.*;

import static jakarta.persistence.GenerationType.IDENTITY;

/**
 * 질문지. 여러 포트폴리오가 하나의 질문지를 함께 쓴다.
 */
@Table(name = "QUESTION_SET")
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
@Builder
public class QuestionSet extends DateSuperClass {
    
    // 질문지 ID
    @Id
    @Column(name = "QUESTION_SET_ID")
    @GeneratedValue(strategy = IDENTITY)
    private Long id;
    
    // 질문지 이름
    @Column(name = "QUESTION_SET_NAME")
    private String name;
    
    public void rename(String name) {
        this.name = name;
    }
}
