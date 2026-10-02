# Contributing

Thanks for helping out. A few notes:

- Run `npm test`, `npm run lint`, `npm run typecheck` and `npm run format:check` before opening a pull request.
- Tests build small git repositories in a temp directory (`test/helpers.ts`). Add a scripted history there instead of relying on a real repository, so the expected numbers are exact.
- The browser code in the HTML report reuses `squarify`, `layoutTree` and `heat` through `Function#toString`. Keep those functions self-contained: no imports and nothing from outer scope.
- New metrics need a short explanation in the README of what they mean and where they mislead.
- No runtime dependencies, please. `git` and Node's standard library are the whole runtime.

## ภาษาไทย

ส่ง PR มาได้เลย ก่อนส่งช่วยรัน `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check` ให้ผ่าน test ให้สร้าง git history จำลองใน `test/helpers.ts` แทนการใช้ repo จริง ฟังก์ชัน `squarify`, `layoutTree`, `heat` ถูกคัดลอกไปใช้ในหน้า HTML ด้วย `toString()` อย่าให้มัน import หรืออ้างตัวแปรข้างนอก ถ้าเพิ่ม metric ใหม่ช่วยเขียนอธิบายใน README ด้วยว่าหมายถึงอะไร และหลอกเราได้ตรงไหน
