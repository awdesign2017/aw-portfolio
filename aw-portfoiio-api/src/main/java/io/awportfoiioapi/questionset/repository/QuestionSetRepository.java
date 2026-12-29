package io.awportfoiioapi.questionset.repository;

import io.awportfoiioapi.questionset.entity.QuestionSet;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QuestionSetRepository extends JpaRepository<QuestionSet, Long> {
    
    boolean existsByName(String name);
}
