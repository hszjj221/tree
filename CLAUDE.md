# CLAUDE.md

## 开发与验证

项目使用 React 19、TypeScript、Vite 和 Three.js。CI 使用 Node.js 22。首次安装运行 `npm ci`，浏览器测试需要 `npx playwright install --only-shell chromium`。

```sh
npm run dev        # http://localhost:3000/tree/
npm run typecheck  # 严格类型检查
npm run build      # 类型检查和生产构建
npm run preview    # 预览 dist/
npm test           # 构建后执行 Playwright 测试
```

## 代码结构

- [App.tsx](App.tsx) 管理场景设置、照片、祝福和对话框。共享类型、灯色和默认设置在 [types.ts](types.ts)。
- [Tree.tsx](components/Tree.tsx) 处理指针、键盘和场景生命周期。[scene/engine.ts](scene/engine.ts) 统一调度动画、尺寸变化、点击检测和快照。
- [scene/model.ts](scene/model.ts) 用固定种子生成枝叶与挂饰布局。[scene/layout.ts](scene/layout.ts) 提供正交投影、安全区与标题坐标。WebGL 和 Canvas 渲染器共享这两套数据。
- [scene/renderer.ts](scene/renderer.ts) 负责 Three.js 场景和资源释放。[scene/fallback.ts](scene/fallback.ts) 处理无 WebGL 2 或上下文丢失的情况。[scene/atmosphere.ts](scene/atmosphere.ts) 和 [scene/photos.ts](scene/photos.ts) 负责前后两层 Canvas。
- [GestureController.tsx](components/GestureController.tsx) 管理摄像头会话。[hooks/gesture.ts](hooks/gesture.ts) 过滤抖动，[hooks/vision.ts](hooks/vision.ts) 优先在 Worker 中加载本地 MediaPipe，必要时使用主线程。
- [Album.tsx](components/Album.tsx) 处理本地照片。[Postcard.tsx](components/Postcard.tsx) 合成 PNG，[card.ts](card.ts) 管理祝福长度和链接字段。[Greeting.tsx](components/Greeting.tsx) 在场景与贺卡中复用同一套排版。
- [tests/](tests/) 覆盖确定性布局、真实生产页面、模拟摄像头、照片与链接、移动端交互和降级渲染。

## 约定

- 按帧更新的数据保留在场景实例中。灯色、飘雪和窗口大小变化时保持挂饰位置稳定。
- 按钮提供可访问名称，纯图标按钮使用 `aria-label`。场景支持键盘操作与系统减少动态效果设置。
- 照片和视频帧在浏览器中处理。分享字段由 [card.ts](card.ts) 显式选取。
- `@/*` 映射到项目根目录。开发与预览使用 `/tree/`，生产构建在 [Vite 配置](vite.config.ts) 中使用相对路径，兼容独立域名。推送到 `main` 后由 GitHub Actions 验证并部署，域名沿用仓库 Pages 设置。
