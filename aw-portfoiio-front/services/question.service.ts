import { Params } from "@/components/Pagination";
import api from "@/lib/axiosInstance";

export const QuestionService = {
  //포토폴리오 질문 목록
  //submissionId 가 있으면 그 자료를 작성할 때의 질문지를 돌려준다
  getPortfolios: (id: string, submissionId?: string | null) =>
    api.get(`/api/portfolios/${id}`, { params: submissionId ? { submissionId } : undefined }),

  post: (body: FormData) => api.post("/api/question", body),

  put: (body: FormData) => api.put("/api/question", body),

  delete: (id: string) => api.delete(`/api/question/${id}`),
};
