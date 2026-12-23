# code-hotspots

[English](README.md) | ภาษาไทย

ชี้ไปที่ git repo แล้วมันจะบอกว่าควร refactor ไฟล์ไหนก่อน ไฟล์ไหนมีคนเข้าใจอยู่คนเดียว และไฟล์ไหนผูกกันอยู่แบบที่ไม่มีใครตั้งใจ ใช้คำสั่งเดียว ไม่ต้องตั้งค่า และข้อมูลไม่ออกจากเครื่อง

[![CI](https://github.com/nuttakulsv/code-hotspots/actions/workflows/ci.yml/badge.svg)](https://github.com/nuttakulsv/code-hotspots/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![Treemap ของ repo express กล่องใหญ่คือไฟล์ที่มีโค้ดเยอะ สีแดงคือ hotspot](docs/express.png)

<sub>history ทั้งหมดของ [expressjs/express](https://github.com/expressjs/express) ขนาดกล่องคือจำนวนบรรทัด สีคือคะแนน hotspot ตัวเลขคือ 5 อันดับแรก</sub>

```bash
cd your-repo
npx github:nuttakulsv/code-hotspots
npx github:nuttakulsv/code-hotspots -o report.html   # treemap แบบกดเล่นได้ เปิดในเบราว์เซอร์
```

## หน้าตาผลลัพธ์

```console
$ npx github:nuttakulsv/code-hotspots ~/src/express --all --top 5
express  2009-06-26 to 2026-09-29 · 1718 commits · 240 authors (12 active) · 195 files · 18,349 lines

Hotspots  changed often and complex: refactor these first
  #  File                  Commits  Lines  Complexity  Score  Main author
  1  lib/response.js           394    907         816   1.00  Tj Holowaychuk 52%
  2  test/app.router.js         91    940        3009   0.85  Douglas Christopher Wilson 34%
  3  test/res.sendFile.js       70    749        3172   0.69  Douglas Christopher Wilson 79%
  4  test/res.send.js           70    501        1526   0.33  Douglas Christopher Wilson 40%
  5  lib/application.js        184    530         417   0.24  Tj Holowaychuk 53%

Knowledge islands  one person made 80%+ of the changes
  File                        Lines  Owner                       Share
  test/express.urlencoded.js    701  Douglas Christopher Wilson    96%  inactive
  test/express.static.js        692  Douglas Christopher Wilson    98%  inactive
  test/express.json.js          643  Douglas Christopher Wilson    97%  inactive
  ...
```

(ตัดมาบางส่วน ผลเต็มอยู่ใน [README ภาษาอังกฤษ](README.md#what-it-looks-like))

อ่านแบบนี้: `lib/response.js` คือจุดที่ express ถูกแก้บ่อยที่สุดและโค้ดก็ไม่ได้ง่าย ถ้ามีบั๊กหรือ review ช้าตรงนี้จะเสียหายมากที่สุด ส่วนไฟล์ test ใหญ่ ๆ ห้าไฟล์เขียนโดยคนคนเดียวเกือบทั้งหมด และคนนั้นไม่ได้ commit มานานแล้ว ถ้าพังขึ้นมา ทีมปัจจุบันไม่มีใครเป็นคนเขียน

## ทำไมถึงทำตัวนี้

ทุก codebase มีหนี้ทางเทคนิคมากกว่าเวลาที่ทีมมี วิธีเลือกว่าจะแก้อะไรก่อนส่วนใหญ่คือใช้ความรู้สึก หรือไม่ก็เปิด static analysis ที่ขึ้น warning มาเป็นพันรายการโดยไม่บอกว่าอันไหนสำคัญ

จริง ๆ แล้ว git รู้อยู่แล้วว่าอะไรสำคัญ โค้ดที่ซับซ้อนแต่ไม่มีใครแตะแทบไม่มีต้นทุน โค้ดที่ซับซ้อนและทีมต้องแก้ทุกสัปดาห์ต่างหากที่เป็นต้นเหตุของบั๊ก merge conflict และ review ที่ช้า หนังสือ _Your Code as a Crime Scene_ ของ Adam Tornhill อธิบายวิธีหาโค้ดแบบนี้จาก git log ไว้ เครื่องมือนี้เอาแนวคิดหลักจากหนังสือมาทำเป็นคำสั่งเดียวที่ใช้ได้กับทุกภาษา tech lead จะได้เอาตัวเลขจริงเข้าห้องประชุม sprint planning แทนความรู้สึก

## ติดตั้ง

ไม่ต้องติดตั้ง `npx github:nuttakulsv/code-hotspots` จะดึงเวอร์ชันล่าสุดมารันเลย ถ้าอยากติดตั้งไว้ใช้ประจำ:

```bash
npm install -g github:nuttakulsv/code-hotspots
```

ต้องมี Node.js 20 ขึ้นไป และมีคำสั่ง `git` ในเครื่อง ไม่มี dependency ตอนรัน

## วิธีใช้

```bash
code-hotspots [path] [options]
```

`path` จะเป็นตัว repo หรือโฟลเดอร์ไหนข้างในก็ได้ ระบบจะวิเคราะห์เฉพาะโฟลเดอร์นั้นและแสดง path เทียบกับโฟลเดอร์นั้น เหมาะกับ monorepo เช่น `code-hotspots packages/api`

| Option                  | ค่าเริ่มต้น | ใช้ทำอะไร                                                                                                |
| ----------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| `--since <when>`        | `12 months` | ช่วงเวลาที่จะวิเคราะห์ เช่น `6m`, `2y`, `2025-01-01`, `"3 weeks"` หรืออะไรก็ได้ที่ `git log --since` รับ |
| `--all`                 |             | ใช้ history ทั้งหมด                                                                                      |
| `-o, --output <file>`   |             | เขียนรายงานเป็นไฟล์ `.html`, `.json`, `.csv` หรือ `.svg` ใส่ได้หลายครั้ง                                 |
| `--format <f>`          | `text`      | รูปแบบที่พิมพ์ออกจอ `text`, `json` หรือ `csv`                                                            |
| `--top <n>`             | `10`        | จำนวนแถวต่อตารางในจอ                                                                                     |
| `--exclude <glob>`      |             | ข้ามไฟล์เพิ่ม ใช้ syntax แบบ gitignore ใส่ได้หลายครั้ง                                                   |
| `--no-default-ignores`  |             | วิเคราะห์ lockfile, build output, เอกสาร และไฟล์ข้อมูลด้วย                                               |
| `--include-bots`        |             | นับ commit ของ dependabot, renovate และบอทอื่น ๆ ด้วย                                                    |
| `--depth <n>`           | `1`         | ความลึกของโฟลเดอร์ในตาราง bus factor                                                                     |
| `--min-shared <n>`      | `5`         | coupling: จำนวน commit ขั้นต่ำที่สองไฟล์ต้องแก้ด้วยกัน                                                   |
| `--min-coupling <pct>`  | `30`        | coupling: ค่า degree ขั้นต่ำ                                                                             |
| `--max-commit-size <n>` | `30`        | coupling: ข้าม commit ที่แก้ไฟล์มากกว่านี้                                                               |
| `--island <pct>`        | `80`        | knowledge island: สัดส่วนที่คนหลักต้องแก้ถึงจะนับ                                                        |
| `--inactive <months>`   | `6`         | คนที่ไม่ได้ commit นานเท่านี้ถือว่าไม่ active แล้ว                                                       |

ที่ตั้งค่าเริ่มต้นไว้ 12 เดือนเพราะคำถามส่วนใหญ่คือ "ตอนนี้อะไรที่เจ็บ" โค้ดที่เคยเป็น hotspot เมื่อปี 2019 อาจนิ่งไปแล้ว ถ้าอยากดูภาพยาวให้ใช้ `--all`

### รายงาน

```bash
code-hotspots -o hotspots.html -o hotspots.json
```

รายงาน HTML เป็นไฟล์เดียว ไม่ดึงอะไรจากเน็ต เปิด offline ได้ แนบไปกับ ticket หรือใส่ในสไลด์ก็ได้ ข้างในมี treemap ที่ซูมได้ (คลิกโฟลเดอร์เพื่อซูม กด Esc เพื่อถอยกลับ) เปลี่ยนสีได้หลายแบบ ทั้ง hotspot ความถี่ในการแก้ ความซับซ้อน ความเป็นเจ้าของ และเจ้าของที่ไม่ active แล้ว พร้อมตารางทุก metric ที่เรียงและกรองได้

ถ้าจะเอาไปใช้ใน script ให้ใช้ `--format json`:

```bash
npx github:nuttakulsv/code-hotspots --format json | jq -r '.files[:5][] | "\(.score)\t\(.path)"'
```

### การข้ามไฟล์

ค่าเริ่มต้นจะข้าม lockfile, ไฟล์ manifest ของ dependency, build output, โค้ดที่ vendor มา, ไฟล์ minified และไฟล์ที่ generate, snapshot, เอกสาร (`*.md`) และไฟล์ข้อมูล (`*.csv`, `*.svg`) เพราะไฟล์พวกนี้ถูกแก้ด้วยเหตุผลที่ไม่เกี่ยวกับคุณภาพโค้ด ไฟล์ binary และไฟล์ที่ใหญ่เกิน 2 MB จะถูกข้ามเสมอ

เพิ่มกฎเองได้ด้วย `--exclude` หรือไฟล์ `.hotspotsignore` ในโฟลเดอร์ที่วิเคราะห์ ใช้ syntax แบบ gitignore รวมถึง `!` สำหรับดึงกลับมา:

```gitignore
# .hotspotsignore
src/generated/
*.pb.ts
!src/generated/keep-this.ts
```

### ใช้เป็น library

```ts
import { analyze } from 'code-hotspots'

const report = await analyze('.', { since: '6 months ago' })
console.log(report.files.slice(0, 5).map((f) => `${f.score} ${f.path}`))
```

`analyze` รับค่าตั้งแบบเดียวกับ CLI แต่เป็น camelCase (`minShared`, `islandShare` เป็น 0..1 เป็นต้น) ข้อควรระวังคือ `since` ของ library ไม่มีค่าเริ่มต้น แปลว่าใช้ history ทั้งหมด ค่า 12 เดือนเป็นของ CLI เท่านั้น ส่วน `renderHtml`, `renderSvg`, `renderText` และ `renderCsv` ใช้แปลงผลเป็นรูปแบบอื่น

## ทำงานยังไง

ข้อมูลทั้งหมดมาจากสองที่ คือ `git log --numstat -M` สำหรับ history และเนื้อหาปัจจุบันของไฟล์ที่ git track อยู่

**ความถี่ในการแก้ (change frequency)** คือจำนวน commit ที่แตะไฟล์นั้นในช่วงเวลาที่เลือก ระบบตามการ rename ให้ ไฟล์ที่ถูก `git mv` จึงยังมี history เดิมอยู่ merge commit จะไม่นับ เพราะเป็นการเปลี่ยนแปลงซ้ำกับที่นับไปแล้ว

**ความซับซ้อน (complexity)** คือผลรวมของระดับการย่อหน้าของทุกบรรทัดที่ไม่ว่าง ใช้ได้กับทุกภาษาเพราะการซ้อนโค้ดจะเห็นเป็นช่องว่างเสมอ งานวิจัยของ Hindle, Godfrey และ Holt (2008) พบว่าค่านี้สัมพันธ์กับ complexity metric แบบดั้งเดิมพอสมควร ซึ่งเพียงพอสำหรับการจัดอันดับ ระบบจะดูว่าไฟล์ใช้ 2 หรือ 4 space และนับ tab เป็นหนึ่งระดับ ค่านี้ใช้จัดลำดับ ไม่ใช่เกรดคุณภาพโค้ด

**คะแนน hotspot** คือความถี่ในการแก้คูณความซับซ้อน (ทั้งสองค่าปรับสเกลแล้ว) จากนั้นปรับให้ไฟล์อันดับหนึ่งได้ 1.00 คะแนน 0.50 แปลว่า "เป็น hotspot ครึ่งหนึ่งของไฟล์ที่แย่ที่สุดใน repo นี้" เอาคะแนนไปเทียบข้าม repo ไม่ได้

**คนหลัก และ knowledge island** ระบบรวมจำนวนบรรทัดที่แต่ละคนเพิ่มหรือลบในไฟล์นั้นช่วงเวลาที่เลือก คนที่แก้เยอะที่สุดคือคนหลัก ถ้าคนหลักแก้ไป 80% ขึ้นไป ไฟล์นั้นคือ knowledge island และถ้าคนนั้นไม่ได้ commit อะไรมา 6 เดือนจะขึ้นว่า inactive จำนวนบรรทัดให้น้ำหนักกับ diff ใหญ่มากกว่าการแก้ทีละนิดอย่างระวัง ให้อ่านว่า "ใครมี context มากที่สุด" ไม่ใช่ "ใครทำงานเยอะที่สุด"

**Bus factor** ของโฟลเดอร์คือจำนวนคนน้อยที่สุดที่รวมกันแล้วแก้เกินครึ่งของการเปลี่ยนแปลงทั้งหมดในโฟลเดอร์นั้น ถ้าเป็น 1 แปลว่างานส่วนใหญ่ตรงนั้นอยู่กับคนคนเดียว

**Change coupling** คือการหาไฟล์ที่ชอบโผล่มาใน commit เดียวกัน ค่า degree คือจำนวน commit ที่แก้ด้วยกัน หารด้วยค่าเฉลี่ยจำนวน commit ของสองไฟล์ คู่ที่จะแสดงต้องแก้ด้วยกันอย่างน้อย 5 commit และ degree อย่างน้อย 30% commit ที่แก้เกิน 30 ไฟล์ (เช่นรัน formatter อัปเดต dependency หรือ rename ทั้งโฟลเดอร์) จะไม่นับ เพราะจะทำให้ทุกไฟล์ผูกกับทุกไฟล์ ถ้าเจอ coupling สูงระหว่างไฟล์คนละ module มักแปลว่าขาด abstraction หรือ module boundary มีอยู่แค่บนกระดาษ

**การรวมชื่อคน** ระบบใช้ `.mailmap` ก่อน จากนั้นรวมชื่อที่ต่างกันแค่ตัวพิมพ์เล็กใหญ่ ("TJ Holowaychuk" กับ "Tj Holowaychuk") และ commit ที่ใช้อีเมลจริงเดียวกันเข้าเป็นคนเดียว อีเมลปลอมอย่าง `you@example.com` จะไม่ถูกใช้รวมคน commit ของบอทจะถูกตัดออก ยกเว้นใส่ `--include-bots`

## ความเร็ว

วัดบน Apple M2 ด้วย `node dist/cli.js <repo> --format json`:

| Repository        | ช่วงเวลา | Commit ที่วิเคราะห์ | ไฟล์  | เวลา       |
| ----------------- | -------- | ------------------- | ----- | ---------- |
| expressjs/express | 12 เดือน | 27                  | 195   | 0.1 วินาที |
| expressjs/express | ทั้งหมด  | 1,718               | 195   | 1.2 วินาที |
| pallets/flask     | ทั้งหมด  | 1,752               | 124   | 1.3 วินาที |
| nestjs/nest       | 12 เดือน | 549                 | 2,322 | 1.5 วินาที |
| nestjs/nest       | ทั้งหมด  | 4,121               | 2,322 | 12 วินาที  |

ตอนรัน history ทั้งหมดของ nest เวลาราว 10 ใน 12 วินาทีเป็นของ `git log` ที่ต้องหา rename ใน 22,000 commit ส่วนการวิเคราะห์ใช้ประมาณวินาทีเดียว

![Treemap ของ repo nest](docs/nest.png)

<sub>history ทั้งหมดของ [nestjs/nest](https://github.com/nestjs/nest) 2,322 ไฟล์ เห็น `packages/core/injector/injector.ts` กับ Fastify adapter โดดขึ้นมาทันที</sub>

## ข้อจำกัดและคำถามที่พบบ่อย

**คะแนนสูงแปลว่าโค้ดแย่ไหม** ไม่ใช่ แปลว่าโค้ดทั้งซับซ้อนและถูกแก้บ่อย ถ้ามีปัญหาตรงนี้จะแพงที่สุด บาง hotspot ก็ไม่เป็นไร เช่นไฟล์ routing ใหญ่ ๆ ที่ทุกคนต้องมาเพิ่มบรรทัด เครื่องมือนี้มีไว้บอกว่าควรเริ่มดูตรงไหนก่อน

**ทำไม test กับ example ถึงขึ้นเป็น hotspot ด้วย** เพราะมันก็เป็นโค้ดที่ทีมต้องดูแล ถ้าอยากโฟกัสเฉพาะโค้ด production ให้ใส่ `--exclude 'test/'` แต่จะเก็บไว้ก็ได้ ไฟล์ test ที่ต้องแก้ตลอดมักบอกว่า design ข้างใต้เปราะ

**Shallow clone** checkout ใน CI ส่วนใหญ่มีแค่ commit เดียว ตัวเลขจะต่ำเกินจริงทั้งหมด ระบบจะเตือนเมื่อเจอ shallow clone ให้ดึง history ก่อนด้วย `git fetch --unshallow` หรือใส่ `fetch-depth: 0` ใน `actions/checkout`

**Squash merge** ทำให้ PR ทั้งอันกลายเป็น commit เดียว ความถี่ในการแก้ยังใช้ได้ แต่คนที่ได้ชื่อจะเป็นคนกด merge และ coupling จะดูสูงกว่าความจริง

**ไฟล์ generate ที่ commit ไว้** (เช่น API client หรือ protobuf output) จะขึ้นอันดับสูง ให้ใส่ใน `.hotspotsignore`

**โค้ดที่ย้ายข้ามไฟล์จะไม่ถูกตาม** ถ้าแยกไฟล์ใหญ่ออกเป็นสามไฟล์ ไฟล์ใหม่จะเริ่ม history ใหม่ตั้งแต่ commit ที่สร้าง

**History ใหญ่มาก ๆ** จะถูกอ่านเข้าหน่วยความจำทีเดียว repo ที่มีหลายแสน commit ใช้ได้แต่จะช้า ใช้ `--since` ช่วยให้เร็วขึ้น

## ขอบคุณ

แนวคิดทั้งหมดมาจาก Adam Tornhill ทั้งหนังสือ _Your Code as a Crime Scene_ (และ _Software Design X-Rays_) เครื่องมือ open source ของเขา [code-maat](https://github.com/adamtornhill/code-maat) และผลิตภัณฑ์ [CodeScene](https://codescene.com) ซึ่งทำได้มากกว่าเครื่องมือนี้เยอะ ถ้าใช้แล้วชอบ แนะนำให้อ่านหนังสือ ไม่ได้นำโค้ดจากโปรเจกต์เหล่านั้นมาใช้ ส่วน layout ของ treemap ใช้ algorithm squarified ของ Bruls, Huizing และ van Wijk (2000)

## ร่วมพัฒนา

แจ้งบั๊กหรือส่ง PR ได้ทั้งภาษาไทยและอังกฤษ ดูรายละเอียดที่ [CONTRIBUTING.md](CONTRIBUTING.md)

## License

[MIT](LICENSE)
