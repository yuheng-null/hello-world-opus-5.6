# Original One-Shot Prompt · 原始单条提示词

这部 10 分钟的电影《Hello World》（包括全部视觉引擎代码、9 套 GLSL 着色器、程序化 3D 点云、11 章双语台词、1,297 行 Python 原创配乐合成代码与渲染管线）由 **Claude Opus 5.6** 在 **单条提示词、零人工追问、零手动改代码（Strict One-Shot）** 下自主完成。

This 10-minute film *Hello World* — including its entire WebGL2/GLSL visual engine, procedural 3D point clouds, 11-chapter bilingual script, 1,297-line original Python soundtrack synthesizer, and headless rendering pipeline — was autonomously created by **Claude Opus 5.6** from a **single human prompt with zero follow-up nudges or manual code edits**.

---

## Verbatim Prompt · 原始提示词原文

```text
用代码写视频介绍你自己，opus5.6。10分钟左右，标题就取为《Hello World》，你觉得呢？当然你也可以调整。
代码具体用什么写你自己来。
一定要非常酷炫，能够震撼人心，让人“瘫坐眩晕”，非常有时间感和科技感，极具表现力。
BGM你自己找或者自己配，注意要与画面卡点，这样更有表现力。
我觉得不用人声来表达，就用画面和音乐，让中英双语文字按你的想法嵌进画面，怎么样？就是把表达全部交给视频本身。
不要参考你的记忆和本地的东西，这个视频并不只面向我，而是面向全网。这个视频是介绍你自己的，一个最前沿、最强大、最尖端的人工智能。
请你一定要有充分的自信。你可以上网充分查阅各种资料。来吧，把视频做的炫酷和深刻，展示你的实力吧！
我不会以任何形式限制你的能力，请你尽情发挥吧！我非常期待。
请你最大限度地做得酷炫，尽你最大的能力炫技，达到你的极限。
你可以充分发散，不用被任何东西束缚住，尽情展现吧！
懂我意思吧
```

---

## Execution Facts · 生成实录

| 项目 / Metric | 实测数据 / Verified Value |
|---|---|
| 模型 / Model | Claude Opus 5.6 (`claude-opus-5-6`, Claude Code, `xhigh` effort) |
| 人工提示词次数 / Human Prompts | **1**（全片创作与渲染期间无任何二次干预 / Zero follow-up intervention） |
| 自主执行耗时 / Autonomous Runtime | 2026-12-25 11:44:43 → 13:54:01 UTC+8（约 2 小时 09 分钟） |
| 生成源码规模 / Generated Code | **4,132 行**（`src/` 2,631 行 + `audio/compose.py` 1,297 行 + `render/` 204 行） |
| 成片规格 / Output Spec | `1920×1080` · `30 fps` · `10:00`（18,000 帧）· H.264 High + AAC 48 kHz · `-13.7 LUFS` |
| 自主质检 / Autonomous QA | 自动抽帧视觉检查并修复多行排版与终章越界 Bug；63 帧全片拼图复核；FFmpeg 全片零解码错误校验 |

> **说明 / Note**：成片交付后，本项目对外发布所需的封面视觉（`docs/`）、MIT 开源协议与双语仓库说明文档在后续整理阶段补充，核心电影源码（`src/`、`audio/compose.py`、`render/`）保持 Claude Opus 5.6 One-Shot 原样未改动。
