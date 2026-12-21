import { test } from "node:test";
import assert from "node:assert/strict";
import { extract, review, band } from "./clients";

test("기본리스트 제목 행을 찾고 허용한 네 필드만 가져온다", () => {
  const rows = extract([
    ["기초자료"],
    ["제작년도", "지역", "전화", "상호", "홈페이지 주소"],
    ["2025", "경주", "비공개", "숙소", "https://www.example.org"],
  ]);
  assert.deepEqual(rows, [
    {
      name: "숙소",
      region: "경주",
      year: "2025",
      url: "https://www.example.org",
    },
  ]);
});
test("대조표 CSV 및 중복 주소, 비공개 주소 구분", () => {
  const rows = extract([
    ["상호", "기본 도메인", "상대 경로"],
    ["A", "example.org", "2023 / test"],
    ["B", "http://www.example.org/"],
    ["C", "localhost"],
    ["D", "example.com"],
    ["E", "https://example.org/?pass=x"],
  ]);
  assert.equal(rows[0].year, "2023");
  assert.deepEqual(
    review(rows, [rows[3]]).map((r) => r.reason),
    ["", "시트 내 중복", "주소 확인", "이미 등록", "주소 확인"],
  );
  assert.throws(() => extract([["이름", "나이"]]));
});
test("미진단과 0점은 다르게 분류한다", () => {
  assert.deepEqual([null, 0, 39, 40, 60, 80, 90, 100].map(band), [
    "미진단",
    "0~39",
    "0~39",
    "40~59",
    "60~79",
    "80~89",
    "90~100",
    "90~100",
  ]);
});
