# SiamNext People — ระบบบริหารบุคคล สรรหา วันลา และเงินเดือนสำหรับบริษัทไทย

Reverse-engineered and re-architected for Thai organizations (**บจก. สยามเน็กซ์ เทคโนโลยี / SiamNext Technology Co., Ltd.**) with full Thai labor law & payroll compliance, bilingual TH/EN UI, persistent SQLite backend, Reset-on-Refresh Demo mode, and a complete Employee Self-Service portal.

## คุณสมบัติหลัก (Key Features)

1. **Dual-Mode Engine (Persistent Backend ⇄ Reset-on-Refresh Demo)**
   - **SQLite Backend (`mode = persistent`)**: Express REST API (`/api/*`) + Node built-in `node:sqlite` (`./data/siamnext.db`) persisting all CRUD operations across browser refreshes and server restarts.
   - **Demo Mode (`mode = demo`)**: Pure in-memory workspace state (zero `localStorage`/`IndexedDB` persistence) — every refresh (`F5`) or clicking **รีเซ็ตข้อมูลเดโม** restores the initial 20-employee Thai dataset immediately.
2. **Thai HR & Payroll Compliance (กฎหมายแรงงานและภาษีไทย 2569)**
   - **ประกันสังคม มาตรา 33**: อัตรา 5% เพดานค่าจ้าง **฿17,500** (สูงสุด **฿875/เดือน**) ทั้งฝั่งพนักงานและนายจ้าง (ปรับตั้งค่าได้ใน Preferences)
   - **กองทุนสำรองเลี้ยงชีพ (PVD)**: ตั้งอัตราสะสมรายบุคคล 0%–15% พร้อมยอดสมทบนายจ้าง
   - **ภาษีหัก ณ ที่จ่าย (ภ.ง.ด.1)**: คำนวณอัตโนมัติตามขั้นบันได 0%–35% หักค่าใช้จ่าย 50% (สูงสุด ฿100,000), ค่าลดหย่อนส่วนตัว ฿60,000, ประกันสังคม, PVD และค่าลดหย่อนเพิ่มเติม
   - **e-Payslip พร้อมพิมพ์ (Print / PDF)**: พิมพ์สลิปเงินเดือนอิเล็กทรอนิกส์ได้ทั้งฝั่ง HR และพนักงาน
3. **Thai Leave Desk (`พ.ร.บ. คุ้มครองแรงงาน` + วันหยุดนักขัตฤกษ์ 2569)**
   - คำนวณวันทำงานจริงโดยหักวันเสาร์-อาทิตย์ และวันหยุดนักขัตฤกษ์ไทย 18 วัน (เช่น สงกรานต์ วันปิยมหาราช วันพ่อ) พร้อมตรวจวันลาซ้อนทับ
4. **Full Employee Self-Service Portal (`มุมมองพนักงาน`)**
   - สลับบทบาท HR Admin ⇄ พนักงาน ได้ทันที เพื่อตรวจโควตาวันลาคงเหลือ ยื่น/แก้ไขคำขอลา ดูและพิมพ์สลิปเงินเดือน และอัปเดตข้อมูลติดต่อ/บัญชีธนาคาร
5. **7 Core Modules & Exports**
   - Overview, People Directory + Drawer, Team Map (cycle-safe reporting tree), Leave Desk, Talent Pool (with `%PDF-` magic-header resume upload) + Drag-and-Drop Hiring Kanban + Job Openings, Payroll & Tax, Interview Calendar (`.ics` export), UTF-8 BOM CSV exports (Excel Thai-safe), `⌘K` Command Palette.

## การรันใช้งาน (Running Locally)

```bash
npm install
npm run build
npm run start        # เปิดใช้งานทั้ง Frontend + SQLite API ที่ http://localhost:3001
```

หรือรันโหมดพัฒนา (Vite HMR + API watch):

```bash
npm run dev          # Vite ที่ http://localhost:5173 + API ที่ http://localhost:3001
```

รันชุดทดสอบอัตโนมัติ (Unit + Express + SQLite API):

```bash
npm test
```
