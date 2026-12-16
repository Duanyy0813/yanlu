# 言录 v1.0.0 发布说明

> 会议中的发言记录 · 本地语音转文字 · 声纹发言人识别 · 会末自动生成纪要文档

发布日期：2026-12-16　|　平台：Windows 10/11 x64　|　版本：1.0.0

**GitHub 发布页**：https://github.com/Duanyy0813/yanlu/releases/tag/v1.0.0　|　**源码仓库**：https://github.com/Duanyy0813/yanlu

GitHub Release 附件（文件名用 ASCII 以兼容各平台浏览器/工具）：

- `yanlu-win-x64-v1.0.0.zip`（757,215,921 字节，与本地 `release/言录-win-x64-v1.0.0.zip` 字节完全一致，SHA-256 相同）
- `SHA256SUMS.txt`

直链：https://github.com/Duanyy0813/yanlu/releases/download/v1.0.0/yanlu-win-x64-v1.0.0.zip  
校验：https://github.com/Duanyy0813/yanlu/releases/download/v1.0.0/SHA256SUMS.txt
## 发布产物

| 文件 | 大小 | 说明 |
|---|---|---|
| `言录-win-x64-v1.0.0.zip`（GitHub 附件 `yanlu-win-x64-v1.0.0.zip`） | 757,215,921 字节（约 722 MB） | 免安装便携版（解压即用，含 Electron 运行时、源码与全部本地模型） |
| `言录-win-x64/` | 约 1.04 GB | 已解压的同版本便携目录，可直接运行 |
| `SHA256SUMS.txt` | — | 发布包校验值 |

**SHA-256（zip）**

```text
CC648F4C0936388D7119F9E944B44BA354BB320998FF79999F17F035FB1F2508  言录-win-x64-v1.0.0.zip
```

校验方法（PowerShell）：`Get-FileHash .\言录-win-x64-v1.0.0.zip -Algorithm SHA256`，或 `certutil -hashfile 言录-win-x64-v1.0.0.zip SHA256`。

## 安装与运行

### 方式一：解压即用（便携）

1. 解压 `言录-win-x64-v1.0.0.zip` 到任意目录（路径建议不含过长的中文/空格子目录，目录总长约 205 字符以内即可）。
2. 双击 `言录-win-x64\言录.exe` 或 `启动言录.bat`。
3. 首次启动加载本地语音模型约 3–5 秒；之后即可「开始录音」或「导入音频」。

### 方式二：一键安装（复制到当前用户目录 + 桌面快捷方式，无需管理员）

双击 `言录-win-x64\安装言录.bat`：会把整个目录复制到 `%LOCALAPPDATA%\Programs\言录`，并在桌面创建「言录」快捷方式，随后询问是否立即启动。卸载：删除该目录与桌面快捷方式即可。

### 数据与隐私

- 会议数据默认保存在 `%APPDATA%\言录\data`（`meetings\<id>\meeting.json`、可选 `audio.wav`、`exports\`），可用环境变量 `YANLU_DATA_DIR` 改位置。
- 语音识别、VAD、声纹、标点全部在**本机**用 sherpa-onnx 完成，音频不上传。
- 只有「生成纪要」调用云端大模型：默认 DeepSeek（`https://api.deepseek.com/v1`，`deepseek-chat`），可在设置页改为任意 OpenAI 兼容服务；API Key 用 Electron `safeStorage`（Windows DPAPI）加密后存本机。
- **不填 Key 也能用**：自动回退到本地抽取式纪要（质量弱于 LLM）。

## 本版功能

- **实时发言记录**：麦克风或系统声音（Windows loopback）采集，16 kHz 单声道；流式 Zipformer 出实时字幕（延迟 <1 s），Silero VAD 自动断句。
- **离线精修 + 标点**：每句结束后 SenseVoice 离线重解码 + CT-Transformer 标点 + 领域热词表纠正同音字。
- **声纹发言人识别**：CAM++ 192 维 embedding，长句（≥1.5 s）锚点聚类 + 短句就近归属；支持在线改名 / 合并 / 跨会议声纹库自动续名；共 8 色发言人标记与时长占比。
- **会末文档**：四步流水线（转写收尾 → 声纹校准 → 生成纪要 → 整理文档）；摘要、要点、决议、行动项表（负责人 / 截止 / 状态）、待跟进、逐字稿。
- **导出**：Markdown 与 Word（`.docx`，标题层级、行动项表格、页眉页脚页码）。
- **导入音频**：WAV（16-bit PCM，任意采样率会重采样到 16k）走同一管线回放式转写。
- **示例会议**：首页「载入示例会议」一键体验成品纪要。
- **其他**：会议历史、行动项状态切换、重新生成纪要、声纹库管理、设置页（LLM / 阈值 / VAD / 数据目录）、测试连接、深浅色一致的中文排版界面。

## 验证结果（本版实测）

| 验证 | 结果 |
|---|---|
| `tests/unit.js` | 33 项断言全部通过（WAV、聚类 26/26、改名合并、声纹库匹配、本地纪要、MD/dcox 导出、存储） |
| `tests/e2e-demo.js`（127.8 s，3 人 TTS 会议） | 3 位发言人 / 14 轮次 / 26/26 段归属正确；端到端约 16–32 s；本地纪要 4 决议 + 4 行动项 |
| `tests/e2e-real.js`（真实公开中文会议，AISHELL-4 0–180 s） | 13 轮 / 29 段 / 4 簇，3 位主要发言人分开，时长覆盖 95.9%，近似 DER 8.2%；无 Key 本地纪要仅 1 条误判行动项 |
| `tests/renderer-smoke.js` | jsdom 载入真实渲染层，27 项全部通过 |
| 真实 Chromium（Edge）截图 | 8 张 2560×1380 截图（`resources/app/docs/screenshots/`） |
| 打包后核心自检 | 用发布目录的 app + models 在 Node 下 `require` 并识别真实 WAV 成功；模型 10/10 就绪 |

真实会议测试详情：`resources/app/docs/real-meeting-test.md`。

## 已知限制（请先读）

- **exe 未做代码签名**：`言录.exe` 的版本信息仍是 Electron 43.3.0（重命名自 electron.exe），首次运行可能触发 Windows SmartScreen →「更多信息 → 仍要运行」。彻底解决需自备代码签名证书重签并改图标/版本资源。
- **Electron 窗口未在本构建环境实机弹出**：构建环境（DSH 沙箱）禁止子进程创建命名管道，Electron mojo 初始化失败。因此麦克风实采、系统声音 loopback、真实窗口 IPC、保存对话框未在真实窗口点过；逻辑层经 Node 端到端、jsdom 冒烟、真实 Chromium 页面截图三重验证。在普通 Windows 桌面双击 `言录.exe` 后请先跑一次「载入示例会议」和一次「开始录音」确认。
- 没有可用的云端 API Key，故云端纪要请求/解析仅代码与测试连接按钮就绪，未做真实联网生成；e2e 用的是本地兜底纪要。
- 本地抽取式纪要基于规则：能生成结构完整的文档，但摘要/要点偏口语，行动项可能把问句当承诺——推荐配置 API Key。
- 声纹依赖 ≥1.5 s 长句建立锚点；串音、音色相近时分错，用「改名 / 合并」或声纹库纠正；真实远场会议中额外 3 个 <1.5 s 的零星说话人会被并入主要簇（属已知限制）。
- 导入音频仅支持 WAV；流式中间字幕不带发言人（句子结束后才定）；仅 Windows 优化。

## 技术栈与许可

- 应用代码：MIT；Electron 43.3.0（MIT）；docx（MIT）；sherpa-onnx-node 2.0.4（Apache-2.0）。
- 模型（全部于本地运行）：Silero VAD、Streaming Zipformer zh int8、SenseVoice Small int8、CT-Transformer 标点 int8、3D-Speaker CAM++。来源：sherpa-onnx 模型发布（huggingface `csukuangfj/*` / onnx-community/silero-vad）；许可见各模型上游说明，随包保留 Electron `LICENSE` / `LICENSES.chromium.html`。
- 真实会议测试音频：AISHELL-4（OpenSLR SLR111，Apache-2.0 / CC BY-SA 4.0）测试切片 `L_R004S03C01` 前 180 s，来源 hf-mirror `ggfox00000/dia-aishell4-test`（Apache-2.0）。

## 从源码构建发布包

```bash
cd yanlu
npm install --ignore-scripts
npm run setup -- --check      # 校验 models/ 10 个文件
npm run package               # 生成 release/言录-win-x64 便携目录
python scripts/make-zip.py    # 生成 UTF-8 文件名 zip（需 Python 3.8+）
npm test                      # unit + e2e-demo + renderer-smoke
```

脚本位置：`scripts/package.js`（组装便携目录）、`scripts/make-zip.py`（打 zip）、`scripts/start.js`（源码方式启动 Electron）。

## 本次发布修复（1.0.0 定版）

- 发布 zip 改用 Python zipfile（UTF-8 flag 0x800）重打，修复 Windows `tar`/bsdtar 把中文文件名写成非 UTF-8 导致解压乱码的问题（旧 zip 已作废）。
- 精简 `node_modules`（删除 1135 个 `.d.ts`/`.map`/md 文件，约 10.6 MB），同时把最长路径从 290 字符降到 205 字符以内，避免 Windows MAX_PATH 解压失败；zip 条目 2595 → 1062。
- 新增 `安装言录.bat`（一键安装到当前用户目录 + 桌面快捷方式）。

## 发布包目录速览

```text
言录-win-x64/
├─ 言录.exe                   Electron 运行时（重命名，v43.3.0）
├─ 启动言录.bat               双击启动
├─ 安装言录.bat               安装到 %LOCALAPPDATA%\Programs\言录 + 桌面快捷方式
├─ 使用说明.txt
├─ LICENSE / LICENSES.chromium.html
├─ resources/models/          vad / streaming-zipformer / sense-voice / speaker / punct（约 698 MB）
└─ resources/app/             源码 src/、assets/、docs/、test-fixtures/、README.md、node_modules/
```
