//질문지 (여러 포트폴리오가 함께 사용)
export interface QuestionSet {
  id: number;
  name: string;
  questionCount: number;
  submissionCount: number; // 이 질문지로 작성된 제출·임시저장
  portfolios: { id: number; title: string }[];
}

//질문지와 포트폴리오가 지금 쓰는 질문의 비교
export interface QuestionSetCompare {
  portfolioId: number;
  title: string;
  questionSetId: number | null;
  questionSetName: string | null;
  differences: string[]; // 비어 있으면 질문이 같음
}

//포트폴리오는 쓰지 않고 예전 제출 자료를 여는 데만 필요한 질문지
export const isArchived = (set: QuestionSet) => set.portfolios.length === 0 && set.submissionCount > 0;
