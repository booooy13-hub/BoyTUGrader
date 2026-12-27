# BoyTUGrader

เว็บฝึกเขียนโปรแกรมภาษา Python และ C พร้อมตรวจและให้คะแนนอัตโนมัติ ทำงานในเบราว์เซอร์ทั้งหมด ใช้ได้ทั้งออนไลน์และออฟไลน์

- เปิดใช้: https://booooy13-hub.github.io/BoyTUGrader/
- โจทย์และเคสทดสอบอยู่ที่ `src/problems.js`
- `docs/` คือเว็บที่ GitHub Pages แสดง สร้างจาก `src/` อย่าแก้ตรง ๆ

## สร้างใหม่หลังแก้โจทย์

    npm install
    npm run build

ได้เว็บใน `docs/` และไฟล์ออฟไลน์ไฟล์เดียวที่ `dist/BoyTUGrader.html`

## ซอฟต์แวร์ที่ใช้

- [Pyodide](https://github.com/pyodide/pyodide) (MPL-2.0) สำหรับรัน Python
- [YoWASP Clang](https://github.com/YoWASP/clang) (ISC) ซึ่งมี LLVM/Clang (Apache-2.0 with LLVM exceptions) สำหรับคอมไพล์ C
- [CodeMirror](https://codemirror.net) (MIT), ฟอนต์ Anuphan และ JetBrains Mono (OFL-1.1)
