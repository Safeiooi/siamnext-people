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

## ใช้งานบน Vercel

เปิดระบบจริงและเข้าสู่ระบบด้วยรหัส HR หรือรหัสพนักงานที่ HR ออกจากหน้ารายงาน รหัสพนักงานมีอายุ 24 ชั่วโมง เซสชันหมดอายุภายใน 8 ชั่วโมง โหมด `?mode=demo` ใช้ข้อมูลตัวอย่างในเบราว์เซอร์

- **แผนงานและปฏิทิน** กำหนดช่วงเวลาประเทศไทย ระดับองค์กร แผนก ทีมตามหัวหน้างาน หรือบุคคล คลิกวันที่เพื่อดูรายการและสร้างงาน
- **รายงาน** เลือกเดือนเพื่อดูกราฟ ส่งออก CSV หรือส่งยอดสรุปทางอีเมลให้เจ้าของระบบหรือพนักงานที่เลือก
- **ข้อมูลถาวร** Vercel Function ใช้ SQLite และเก็บฐานใน Vercel Blob แบบ private อ่านจากต้นทางและตรวจ ETag ทุกครั้งที่เขียน ฐานจริงเริ่มด้วยทะเบียนพนักงานว่าง โหมดเครื่องเดียวใช้ไฟล์ใน `data/` ตามเดิม
- **การตั้งค่า** ใช้ Node 24, private Blob ผูกกับโครงการ, `HR_ACCESS_KEY`, `AGENTMAIL_INBOX`, `AGENTMAIL_API_KEY` และ `HR_REPORT_OWNER` ฝั่งเซิร์ฟเวอร์ เรซูเม่บน Vercel รองรับ PDF สูงสุด 3 MB
- **บันทึกงาน** ดู [PROGRESS.md](./PROGRESS.md) สำหรับผลตรวจและสถานะ deployment

## ลงเวลางานและแจ้งลา

พนักงานที่เข้าสู่ระบบเปิดหน้าบริการพนักงานเพื่อลงเวลาเข้า พักเบรก พักกลางวัน กลับเข้าทำงาน และออกงาน ระบบใช้เวลาจากเซิร์ฟเวอร์และแสดงผลเป็นเวลากรุงเทพฯ HR ตรวจรายการตามวันที่และแผนกได้ที่เมนู **เวลาทำงาน** โหมดทดลองใช้เมนู **เปิดมุมมองพนักงาน** เพื่อทดสอบการลงเวลาโดยใช้ข้อมูลตัวอย่าง

แบบฟอร์มลาคำนวณวันทำงาน สิทธิ์คงเหลือรายปี และคำขอที่ทับซ้อนก่อนส่ง คำขอเกินสิทธิ์ส่งต่อให้ HR พิจารณาได้ ปุ่มรูปดวงจันทร์หรือดวงอาทิตย์สลับธีม และเมนูตัวเลือกพื้นที่ทำงานเปิดปิดเสียงแจ้งเตือนได้
