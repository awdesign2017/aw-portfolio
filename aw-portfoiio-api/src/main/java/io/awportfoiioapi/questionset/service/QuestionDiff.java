package io.awportfoiioapi.questionset.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.awportfoiioapi.options.entity.Options;

import java.util.*;

/**
 * 두 질문지의 질문 비교. 같은 제목끼리 짝지어 다른 점을 문장으로 돌려준다.
 */
public final class QuestionDiff {
    
    private QuestionDiff() {
    }
    
    /**
     * @param base   연결하려는 질문지의 질문
     * @param target 포트폴리오가 지금 쓰는 질문
     */
    public static List<String> compare(List<Options> base, List<Options> target, ObjectMapper mapper) {
        Map<String, Options> baseMap = byTitle(base);
        Map<String, Options> targetMap = byTitle(target);
        List<String> result = new ArrayList<>();
        
        targetMap.forEach((key, theirs) -> {
            Options ours = baseMap.get(key);
            if (ours == null) {
                result.add("연결하면 사라지는 질문: " + name(theirs));
                return;
            }
            List<String> fields = changedFields(ours, theirs, mapper);
            if (!fields.isEmpty()) {
                result.add("내용이 다른 질문: " + name(theirs) + " (" + String.join(", ", fields) + ")");
            }
        });
        baseMap.forEach((key, ours) -> {
            if (!targetMap.containsKey(key)) {
                result.add("연결하면 추가되는 질문: " + name(ours));
            }
        });
        return result;
    }
    
    private static List<String> changedFields(Options a, Options b, ObjectMapper mapper) {
        List<String> fields = new ArrayList<>();
        if (!Objects.equals(a.getQuestion().getStep(), b.getQuestion().getStep())) fields.add("단계");
        if (!Objects.equals(a.getOrders(), b.getOrders())) fields.add("순서");
        if (!text(a.getDescription()).equals(text(b.getDescription()))) fields.add("설명");
        if (a.getType() != b.getType()) fields.add("유형");
        if (isTrue(a.getOptionsIsActive()) != isTrue(b.getOptionsIsActive())) fields.add("필수 여부");
        if (!Objects.equals(a.getMinLength(), b.getMinLength())
                || !Objects.equals(a.getMaxLength(), b.getMaxLength())
                || isTrue(a.getMinLengthIsActive()) != isTrue(b.getMinLengthIsActive())) fields.add("글자 수");
        if (!json(a.getOption(), mapper).equals(json(b.getOption(), mapper))) fields.add("선택지·항목");
        if (text(a.getThumbnail()).isEmpty() != text(b.getThumbnail()).isEmpty()) fields.add("예시 이미지 유무");
        return fields;
    }
    
    // 같은 제목이 여러 번 나오면 몇 번째인지까지 구분
    private static Map<String, Options> byTitle(List<Options> list) {
        List<Options> sorted = new ArrayList<>(list);
        sorted.sort(Comparator.comparing((Options o) -> o.getQuestion().getStep(), Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(Options::getOrders, Comparator.nullsLast(Comparator.naturalOrder())));
        Map<String, Integer> seen = new HashMap<>();
        Map<String, Options> map = new LinkedHashMap<>();
        for (Options option : sorted) {
            String title = text(option.getTitle());
            map.put(title + "\n" + seen.merge(title, 1, Integer::sum), option);
        }
        return map;
    }
    
    private static String name(Options option) {
        return option.getQuestion().getStep() + "단계 '" + text(option.getTitle()) + "'";
    }
    
    // 키 순서나 공백만 다른 옵션은 같은 것으로 본다
    private static Object json(String value, ObjectMapper mapper) {
        String text = text(value);
        if (text.isEmpty()) return "";
        try {
            JsonNode node = mapper.readTree(text);
            return node.isEmpty() && node.isContainerNode() ? "" : node;
        } catch (JsonProcessingException e) {
            return text;
        }
    }
    
    private static boolean isTrue(Boolean value) {
        return Boolean.TRUE.equals(value);
    }
    
    private static String text(String value) {
        return value == null ? "" : value.replace("\r\n", "\n").trim();
    }
}
