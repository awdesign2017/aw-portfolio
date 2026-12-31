"use client";

import { FormEvent, useState } from "react";
import { isAxiosError } from "axios";
import { useSetRecoilState } from "recoil";
import { AuthService } from "@/services/auth.service";
import { tokenStore } from "@/services/tokenStore";
import { userState } from "@/store/user";

export default function AdminLoginPage() {
  const setUser = useSetRecoilState(userState);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError("");
    setLoading(true);

    try {
      const { data } = await AuthService.login(
        String(form.get("email")),
        String(form.get("password")),
      );
      tokenStore.set(data.token);
      setUser(data.user);
      localStorage.setItem("login", "true");
      window.location.href =
        data.user.role === "SUPER_ADMIN" ? "/admin/super" : "/admin/dashboard";
    } catch (e) {
      setError(
        (isAxiosError(e) && e.response?.data?.message) ||
          "로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      );
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-white flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-[320px]">
        <a href="/" className="block w-fit mx-auto">
          <img src="/logo.png" alt="언제나 디자인 홈" className="h-9" />
        </a>
        <h1 className="mt-4 mb-8 text-center text-sm font-medium text-gray-500">
          관리자 로그인
        </h1>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            name="email"
            type="email"
            required
            autoFocus
            readOnly={loading}
            aria-label="이메일"
            placeholder="이메일"
            autoComplete="username"
          />
          <input
            name="password"
            type="password"
            required
            readOnly={loading}
            aria-label="비밀번호"
            placeholder="비밀번호"
            autoComplete="current-password"
          />
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-gray-900 text-white font-semibold hover:bg-gray-700 transition-colors disabled:bg-gray-400"
          >
            {loading ? "로그인 중..." : "로그인"}
          </button>
        </form>
      </div>
    </main>
  );
}
