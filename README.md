# BoyTUGrader

เว็บฝึกเขียนโปรแกรมภาษา Python และ C พร้อมตรวจและให้คะแนนอัตโนมัติ ทำงานในเบราว์เซอร์ทั้งหมด ใช้ได้ทั้งออนไลน์และออฟไลน์

- เปิดใช้: https://booooy13-hub.github.io/BoyTUGrader/
- ครูจัดการโจทย์จากหน้าเว็บหลังล็อกอิน ส่วนโจทย์สำหรับผู้ที่ไม่ล็อกอินและไฟล์ออฟไลน์อยู่ที่ `src/problems.js`
- บัญชี โจทย์ และคะแนนอยู่ใน Supabase: โครงสร้างอยู่ที่ `supabase/migrations/` โจทย์ชุดแรกอยู่ที่ `supabase/seed.sql` และที่อยู่โครงการอยู่ใน `src/config.json` (publishable key เปิดเผยได้ ห้ามใส่ secret key)
- `docs/` คือเว็บที่ GitHub Pages แสดง สร้างจาก `src/` อย่าแก้ตรง ๆ

## สร้างใหม่หลังแก้โจทย์

    npm install
    npm run build

ได้เว็บใน `docs/` และไฟล์ออฟไลน์ไฟล์เดียวที่ `dist/BoyTUGrader.html`

## ทดสอบ

    npm test
    node tests/problems.mjs <โฟลเดอร์เฉลย>   # ส่งเฉลยทุกข้อให้ตัวตรวจจริง (เฉลยไม่ได้อยู่ใน repo นี้)
    node tests/update.mjs idle   # การเปลี่ยนเวอร์ชันของเว็บ มีโหมด idle typing hidden engine broken
    bash tests/supabase-up.sh && node tests/supabase.mjs   # ต้องมี Docker

## ซอฟต์แวร์ที่ใช้

- [Pyodide](https://github.com/pyodide/pyodide) (MPL-2.0) สำหรับรัน Python
- [YoWASP Clang](https://github.com/YoWASP/clang) (ISC) ซึ่งมี LLVM/Clang (Apache-2.0 with LLVM exceptions) สำหรับคอมไพล์ C
- [supabase-js](https://github.com/supabase/supabase-js) (MIT)
- [CodeMirror](https://codemirror.net) (MIT), ฟอนต์ Anuphan และ JetBrains Mono (OFL-1.1)
