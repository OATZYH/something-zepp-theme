# วงจรการพัฒนา (Dev loop)

การพัฒนามี 4 วง เรียงจากเร็วและถูกที่สุดไปช้าที่สุด ให้แก้และเช็กในวงในให้จบก่อน แล้วค่อยออกไปวงนอกเมื่อต้องเช็กสิ่งที่วงในบอกไม่ได้

```
แก้โค้ด ─▶ npm test ─▶ npm run preview ─▶ zeus dev (Simulator) ─▶ zeus preview (นาฬิกาจริง)
           ~0.1 วิ      ~1 วิ               รีโหลดเองทุกครั้งที่เซฟ     ติดตั้งผ่าน QR
```

## เตรียมเครื่อง (ทำครั้งเดียว)

1. ติดตั้ง Node.js 18 ขึ้นไป
2. ติดตั้ง Zeus CLI

   ```bash
   npm i -g @zeppos/zeus-cli
   ```

3. ล็อกอินด้วยบัญชีเดียวกับที่ใช้ใน Developer Console และแอป Zepp

   ```bash
   zeus login
   ```

   `zeus status` ใช้ดูได้ว่าล็อกอินอยู่หรือไม่ และเชื่อมต่อ Simulator แล้วหรือยัง
4. ติดตั้ง [Zepp OS Simulator](https://docs.zepp.com/docs/guides/tools/simulator/) แล้วดาวน์โหลดอิมเมจเครื่อง GTR Mini และ Bip 6 จากรายการอุปกรณ์ในโปรแกรม

## วงที่ 1: เทสต์ออฟไลน์

```bash
npm test
```

`scripts/harness.mjs` รันโค้ดใน `watchface/` บน Node โดยใช้ `@zos/*` ตัวปลอม เทสต์จึงเช็กตรรกะและตำแหน่งของ widget ได้ในเวลาไม่ถึงวินาที รายละเอียดอยู่ใน [testing.md](testing.md)

## วงที่ 2: ดูหน้าตาด้วย preview

```bash
npm run preview              # เวลา 17:11 แบต 84%
npm run preview -- 09:05 15  # กำหนดเวลาและ % แบตเอง เช่น ดูสีแดงตอนแบตต่ำ
```

ได้โฟลเดอร์แยกตามรุ่นนาฬิกา คือ `preview/gtr-mini/` และ `preview/bip-6/` แต่ละโฟลเดอร์มี `normal.svg` (หน้าปัดปกติ) และ `aod.svg` (โหมด always-on) บน macOS จะได้ไฟล์ `.png` ด้วย (สร้างผ่าน Quick Look) ส่วนระบบอื่นให้เปิดไฟล์ `.svg` ในเบราว์เซอร์

> [!NOTE]
> ไฟล์ `.png` ฝัง Space Mono จากโฟลเดอร์ `assets/` และตัดขอบนอกจอให้โปร่งใส จึงหน้าตาตรงกับบนนาฬิกา (README ใช้ภาพ `normal.png` ชุดนี้) ส่วนไฟล์ `.svg` ใช้ฟอนต์ที่ติดตั้งในเครื่อง ถ้าไม่ได้ลง Space Mono ไว้ ตัวหนังสือในไฟล์ `.svg` จะเป็นฟอนต์ monospace อื่น

## วงที่ 3: Simulator

1. เปิด Zepp OS Simulator แล้วสั่งเปิดเครื่อง (GTR Mini หรือ Bip 6)
2. รันคำสั่ง

   ```bash
   npm run dev:gtr   # = zeus dev -t 416x416-amazfit-gtr-mini
   npm run dev:bip   # = zeus dev -t 390x450-amazfit-bip-6
   ```

3. เมื่อถามหา host และ port ให้กด Enter สองครั้ง (ค่าเริ่มต้นคือ `127.0.0.1` / `7650`)
4. เมื่อเห็นข้อความ `simulator connected … rebuild done … watching the changes` แปลว่าติดตั้งแล้ว หน้าปัดจะรีโหลดเองทุกครั้งที่เซฟไฟล์ เปิดทิ้งไว้ได้เลย กด `Ctrl-C` เมื่อต้องการหยุด
5. ถ้าในเครื่องยังแสดงหน้าปัดอื่นอยู่ ให้กดค้างที่หน้าปัด แล้วเลือก **Something**

ผลจาก `console.log` จะแสดงในเทอร์มินัลที่รัน `zeus dev`

## วงที่ 4: นาฬิกาจริง

1. เปิด Developer Mode ในแอป Zepp: **Profile → Settings → About** แล้วแตะโลโก้ Zepp 7 ครั้ง
2. รันคำสั่ง

   ```bash
   zeus preview -t 416x416-amazfit-gtr-mini
   ```

   (หรือใช้ `-t 390x450-amazfit-bip-6`)
3. ในแอป Zepp ไปที่ **Profile → Developer Mode → Scan** แล้วสแกน QR code ในเทอร์มินัล หน้าปัดจะติดตั้งลงนาฬิกา
4. ถ้าต้องการภาพหน้าจอหรือดู log ให้รัน `zeus bridge` แล้วพิมพ์ `connect` และ `screenshot` ที่ prompt `bridge$` คำสั่งเหล่านี้ใช้ได้เฉพาะใน REPL ของ bridge เท่านั้น พิมพ์ `zeus screenshot` ใน shell ตรง ๆ ไม่ได้

## แก้ตรงไหน

| อยากเปลี่ยน | แก้ที่ |
|---|---|
| สี | `watchface/theme.js` ทุก widget ดึงสีจาก palette นี้ |
| ค่าใน bottom bar | ผู้ใช้เลือกเองบนนาฬิกา (กดค้างที่หน้าปัด → ไอคอนดินสอ → แตะช่อง) ค่าเริ่มต้นอยู่ใน `SLOTS` ที่ต้นไฟล์ `watchface/index.js` ตัวเลือกมี `BAT`, `STEPS`, `STAND`, `BPM`, `PAI`, `KCAL`, `KM`, `SPO2`, `STRESS`, `HILO`, `WEEK`, `NONE` (ช่องว่าง) |
| เพิ่มตัวเลือกใหม่ให้ bottom bar | เพิ่ม 1 entry ใน `STATS` แล้วรัน `npm run edit-assets` เพื่อวาดภาพตัวอย่าง ถ้าใช้ API ของ `@zos` ตัวใหม่ ต้องเพิ่มตัวปลอมใน `scripts/harness.mjs` และเพิ่ม permission ใน `app.json` ด้วย |
| รูปทรงตัวเลข | `watchface/dotfont.js` มีตัวเลขนาฬิกา 5×7 และฟอนต์จุดเล็ก 5×7 (`SMALL`) ที่ใช้กับวันที่ ค่าในแถบล่าง และ AM/PM ถ้าแก้ `SMALL` หรือ `GLYPH_SETS` ให้รัน `npm run glyphs` เพื่อวาดรูปใน `assets/<target>/dot/` ใหม่ |
| ไอคอน / ภาพในรายการหน้าปัด | รัน `npm run icon` หลังแก้หน้าตาหน้าปัด หน้าปัดไม่มีช่องตั้งภาพ preview แยก นาฬิกาใช้ `icon.png` เป็นภาพในรายการหน้าปัด |

หลังแก้โค้ดใน `watchface/` ให้รัน `node docs/guide/build.mjs` เพื่ออัปเดตหน้า guide ถ้าข้อความอ้างอิงในโค้ดหายไป สคริปต์จะ build ไม่ผ่าน ไม่ปล่อยให้หน้า guide แสดงโค้ดเก่า

## ข้อควรรู้

- **การวาดใหม่ทุกนาที** ใช้ `Time.onPerMinute` (API 2.1) บน firmware 2.0 จะเปลี่ยนไปเช็กทุก 1 วินาทีแทน หรือทุก 20 วินาทีเมื่ออยู่ใน AOD
- **นาฬิกาประกอบจาก `CIRCLE` widget ประมาณ 140 ตัว** แต่ละนาทีเปลี่ยนแค่รัศมีและสี ไม่สร้าง widget ใหม่ ถ้าจะเพิ่มอะไรให้ทำแบบเดียวกัน
- **สร้าง sensor เฉพาะ 3 ตัวที่ผู้ใช้เลือก** ตัวอื่นไม่ถูกสร้าง จึงไม่กินแบต
- **ภาพในโหมดแก้ไข** (กรอบช่องและภาพตัวอย่างของแต่ละตัวเลือก) อยู่ใน `assets/<target>/edit/` สร้างด้วย `npm run edit-assets` (ใช้ได้บน macOS) ค่าในภาพตัวอย่างมาจาก harness จึงตรงกับที่หน้าปัดแสดงเสมอ
- **`zeus build` แบบไม่ใส่ `-t`** จะถามให้เลือก target แบบ interactive ถ้ารันในสคริปต์หรือ CI ให้ใช้ `npm run build:*` เสมอ
