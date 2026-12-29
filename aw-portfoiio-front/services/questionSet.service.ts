import api from "@/lib/axiosInstance";

//질문지 관리 (최고 관리자 전용)
export const QuestionSetService = {
  getAll: () => api.get("/api/question-sets"),

  questions: (id: string) => api.get(`/api/question-sets/${id}/questions`),

  //이 질문지로 바꿨을 때 포트폴리오마다 달라지는 점
  compare: (id: string) => api.get(`/api/question-sets/${id}/compare`),

  create: (name: string, copyFromId?: string) => api.post("/api/question-sets", { name, copyFromId }),

  rename: (id: string, name: string) => api.put(`/api/question-sets/${id}`, { name }),

  connect: (id: string, portfolioIds: number[]) => api.put(`/api/question-sets/${id}/portfolios`, { portfolioIds }),

  delete: (id: string) => api.delete(`/api/question-sets/${id}`),
};
