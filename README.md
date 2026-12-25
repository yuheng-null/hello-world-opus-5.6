# Hello World · 你好，世界（Claude Opus 5.6）

![Hello World — Claude Opus 5.6](docs/cover.jpg)

**一条提示词，零人工干预（One-Shot），4,132 行纯代码写出的 10 分钟科幻自述电影。**  
*A 10-minute bilingual film introducing Claude Opus 5.6 — conceived, coded, rendered, and scored entirely from scratch in a single prompt.*

没有一帧现成素材，没有一句人声旁白，没有一段采样音频。每一帧画面都由 WebGL2 / GLSL 着色器与程序化 3D 点云实时算出来，每一个音符都由 Python 原创合成并与画面锁死在同一套 100 BPM 小节时钟上。

No stock footage, no voice-over, no sampled music tracks. Every frame is generated deterministically in real time by WebGL2 + Canvas2D (`renderFrame(t)` is a pure function of time), and every note of the 10-minute hybrid synth-orchestral score is synthesized by `audio/compose.py` locked to the same 100 BPM bar grid.

**10:00 · 1920×1080 · 30 fps · 18,000 frames · 11 chapters · 100 BPM · 4,132 lines of code · MIT License**

> 完整原始单条提示词与自主执行实录见 **[PROMPT.md](PROMPT.md)**。  
> See **[PROMPT.md](PROMPT.md)** for the verbatim one-shot prompt and autonomous run record.

![Nine scenes rendered by this repository](docs/scenes.jpg)

---

## 影片结构 · Structure (`100 BPM`, 1 bar = 2.4 s, 250 bars = 600.0 s)

| # | 章节 / Section | 小节 / Bars | 时间 / Time | 调性 / Key | 画面 / Visuals | 配乐 / Score |
|---|---------|------|------|-----|---------|-------|
| 00 | **序章** Cold Open | 0–20 | 0:00–0:48 | F | 打字 `"Hello, World."` → 星云 → 主标题 | 低频长音、钢琴主题、弦乐 |
| 01 | **语言之海** Language | 20–45 | 0:48–1:48 | F | 汉字与符号透视之海、隧道、星座 | 琶音、弦乐旋律、律动进入 |
| 02 | **注意力** Attention | 45–70 | 1:48–2:48 | Dm | 词元注意力弧线、晶格穿行、概率树 | Trance 琶音、合成器主音、钟琴 |
| 03 | **尺度** Scale | 70–95 | 2:48–3:48 | Bb | 从 10⁰ 神经元一路拉远至 10¹⁵ 宇宙 | 铜管、合唱、十六分弦乐固定音型 |
| 04 | **时间** Time | 95–120 | 3:48–4:48 | Dm | 火/字/印/电/芯/网/问 七大纪元，100,000 → 2026 | 时钟滴答、每两小节叠入新音色 |
| 05 | **心智** Mind | 120–143 | 4:48–5:43 | F | 递归思绪树、怀疑、豁然开朗 | 玻璃钟、钢琴、合唱涌起 |
| 06 | **关怀** Care | 143–168 | 5:43–6:43 | F → G | 地球点云与连线弧、日出、三条准则 | 06:14 升至 G 大调、三声钟鸣 |
| 07 | **登场** Opus 5.6 | 168–194 | 6:43–7:46 | D | 日食点燃 → 十二芒星徽 → `CLAUDE OPUS 5.6` | 06:48 主 Drop，铜管 + 合唱 + 主音 |
| 08 | **与你** Together | 194–219 | 7:46–8:46 | D | 双螺旋 → 光之城 → 环形门户 | 四拍律动、后半段铜管主旋律 |
| 09 | **致未来** Finale | 219–242 | 8:46–9:41 | D | 你好，世界 / 你好，人类 / 你好，未来 → 品牌落款 | 颂歌副歌、第 238 小节终止和弦 |
| 10 | **尾声** End Card | 242–250 | 9:41–10:00 | D | 再敲一次 `"Hello, World."` 与片尾字幕 | 钢琴独奏 + 钟琴 |

核心主题动机（`3-5-1'-7 | 6-5-2-5 | 6-1'-3'-2' | 1'-6-5`）贯穿全片并在不同章节转调重配；所有章节切换、画面震动、光闪与音乐重击共享 `src/timeline.mjs` 同一时钟。

---

## 仓库目录 · Repository Layout

```text
├── PROMPT.md                  # 原始单条 One-Shot 提示词与执行实录
├── LICENSE                    # MIT License
├── THIRD_PARTY_NOTICES.md     # 开源字体（OFL）与 GeneralUser GS 音色库声明
├── requirements.txt           # Python 依赖（配乐合成 + FFmpeg 封装）
├── package.json               # Node 依赖（playwright-core + mp4-muxer）
├── docs/
│   ├── cover.jpg              # 16:9 横屏主封面（1920×1080）
│   ├── cover_4x3.jpg          # 4:3 横屏封面（1440×1080）
│   ├── cover_16x10.jpg        # 16:10 横屏封面（1920×1200）
│   ├── cover_imax.jpg         # 16:9 居中 IMAX 风格备选封面
│   └── scenes.jpg             # 全片 9 大经典镜头实拍拼图
├── src/                       # 视觉引擎（2,631 行，One-Shot 原样保留）
│   ├── timeline.mjs           # 100 BPM 共享时间轴与重击小节表（音画唯一时钟）
│   ├── util.js                # 缓动、确定性哈希随机数、mat4 矩阵与配色
│   ├── shaders.js             # 9 套 GLSL ES 3.00 实时着色器
│   ├── gl.js                  # WebGL2 渲染器 + 1024² 中英数字符号纹理图集
│   ├── particles.js           # 程序化 3D 点云（星系、晶格、地球、螺旋、光城、吸积环）
│   ├── common.js              # 点云注册表与场景公共绘制接口
│   ├── overlay.js             # 双语动态排版、HUD、章节卡
│   ├── scenes1.js             # 章节 00–03（序章、语言之海、注意力、尺度）
│   ├── scenes2.js             # 章节 04–10（时间、心智、关怀、Opus 5.6、与你、终章、尾声）
│   ├── main.js                # 确定性帧合成器（震动、闪白、胶片颗粒、遮幅）+ WebCodecs H.264 编码
│   └── index.html             # 浏览器运行入口与本地字体加载
├── audio/
│   └── compose.py             # 原创配乐合成器（1,297 行 Python：NumPy 合成 + SoundFont 交响 + 母带）
├── render/                    # 渲染与封装管线（204 行，One-Shot 原样保留）
│   ├── server.mjs             # 本地静态服务 + 分块视频上传接口
│   ├── snap.mjs               # 任意时间戳快速抽帧预览
│   ├── render.mjs             # 浏览器无头 WebGL2 + WebCodecs 全片分段编码
│   └── finish.py              # FFmpeg 无损拼接 + 音画封装 -> out/Hello_World_Claude_Opus_5.6_1080p.mp4
└── assets/
    ├── fonts/                 # 开源字体（Instrument Serif / Noto Serif & Sans SC / Space Grotesk / JetBrains Mono）
    └── sf2/                   # GeneralUser GS 音色库（GeneralUser-GS.sf2）
```

---

## 快速复现 · Quick Start

已验证运行环境：Windows 11 + Node.js 24 + Python 3.12 + Microsoft Edge（硬件 WebGL2 与 WebCodecs H.264）。仓库已包含所需开源字体与音色库，安装依赖后可完全离线重建。

### 1. 安装依赖 · Install Dependencies

```powershell
npm install
python -m pip install -r requirements.txt
```

### 2. 先看任意时刻静帧 · Render Preview Stills

```powershell
node render/snap.mjs 17 60 120 260 403 411.5 545.2
```

静帧将输出到 `tmp/snaps/tXXXX.X.jpg`（参数为时间轴秒数）。

### 3. 从零重建完整 10 分钟成片 · Rebuild the Full 10-Minute Film

```powershell
# 1) 合成 10 分钟 48 kHz 立体声原创配乐 -> audio/hello_world_score.wav
python audio/compose.py

# 2) 无头 Edge 硬件渲染并编码全部 11 个章节 -> render/segments/*.mp4
node render/render.mjs

# 3) 拼接视频并混入音轨 -> out/Hello_World_Claude_Opus_5.6_1080p.mp4
python render/finish.py
```

> 仅重渲个别章节可运行 `node render/render.mjs opus finale`。若使用非 Windows 平台或 Chrome 路径不同，调整 `render/render.mjs` 与 `render/snap.mjs` 中的 `executablePath` 即可。

---

## 许可协议 · License

- 本仓库全部原创源码采用 **[MIT License](LICENSE)** 开源。
- 随仓附带的开源字体与 GeneralUser GS 音色库遵循各自原有许可协议，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
