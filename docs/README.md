# เอกสารสำหรับนักพัฒนา Something

เอกสารชุดนี้อธิบายวิธีพัฒนา ทดสอบ และเผยแพร่หน้าปัด Something ภาพรวมของโปรเจกต์ (ภาษาอังกฤษ) อยู่ที่ [README หลัก](../README.md)

| เอกสาร | เนื้อหา |
|---|---|
| [dev-loop.md](dev-loop.md) | วงจรการพัฒนา: แก้โค้ด → ดูพรีวิว → Simulator → นาฬิกาจริง |
| [testing.md](testing.md) | การทดสอบ 3 ระดับ แต่ละระดับจับอะไรได้และจับอะไรไม่ได้ |
| [publish.md](publish.md) | ขั้นตอนส่งหน้าปัดขึ้นสโตร์ Zepp พร้อมข้อความสำหรับหน้าสโตร์ที่คัดลอกไปใช้ได้เลย |

## สรุปคำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
|---|---|
| `npm test` | รันเทสต์แบบออฟไลน์ (ไม่ต้องใช้ Simulator หรือนาฬิกา) |
| `npm run preview` | เรนเดอร์หน้าปัดลง `preview/<watch>/` (`normal` และ `aod` ทั้ง `.svg` และ `.png`) |
| `npm run dev:bip` / `dev:gtr` | เปิดหน้าปัดใน Simulator และรีโหลดทุกครั้งที่เซฟ |
| `zeus preview -t 390x450-amazfit-bip-6` | สร้าง QR code ให้สแกนติดตั้งบนนาฬิกาจริง |
| `npm run build:bip` / `build:gtr` | build ไฟล์ `.zab` ของรุ่นเดียวลงใน `dist/` (ไฟล์สำหรับสโตร์ใช้ `zeus build` ดู [publish.md](publish.md)) |
| `npm run glyphs` | วาดรูปตัวอักษรจุดเล็กใน `assets/<target>/dot/` ใหม่ |
| `npm run edit-assets` | วาดกรอบและภาพตัวอย่างของโหมดแก้ไขใน `assets/<target>/edit/` ใหม่ (macOS) |
| `npm run icon` | วาด `icon.png` ของทุก target ใหม่จากหน้าปัดตอน 10:08 (ใช้ภาพนี้ในรายการหน้าปัดบนนาฬิกา) และวาดโลโก้ `docs/logo.png` |
| `node docs/guide/build.mjs` | สร้างหน้า [`guide/index.html`](guide/index.html) (Watch Face Anatomy) ใหม่หลังแก้โค้ด |

Target ที่รองรับ: `390x450-amazfit-bip-6` (Amazfit Bip 6) และ `416x416-amazfit-gtr-mini` (Amazfit GTR Mini)
