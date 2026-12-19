# 雪夜圣诞树

一棵可以旋转、挂照片、散成星光的 3D 圣诞树。写下祝福，保存此刻的画面，或把能继续互动的圣诞树分享给朋友。

[打开互动圣诞树](https://tree.zunolab.dev/) · [查看手机竖屏效果](docs/preview-mobile.webp) · [场景美术与生成提示词](docs/artwork.md)

[![雪夜、村庄与点亮的圣诞树](docs/preview.webp)](https://tree.zunolab.dev/)

## 试试看

- **转动圣诞树**　左右拖动，松手后会短暂滑行。也可以按 Tab 选中场景，再用左右方向键旋转。
- **让星光散开**　轻点树顶星星、双击画面或按底部的「散开」。再次操作会聚合到你选的角度。场景获得焦点后也可用空格键或回车键。
- **换个氛围**　打开灯光后，点灯色图标可在暖白、冰蓝和多彩之间切换。飘雪和全屏都能独立控制。系统开启「减少动态效果」时，聚散会立即完成。
- **听圣诞音乐**　点右上角音符，播放八音盒和雪橇铃编配的[《铃儿响叮当》（试听）](docs/jingle-bells.mp3)。再次点击可暂停，切到后台也会自动暂停。曲谱与合成音色见 [jingleBells.ts](music/jingleBells.ts)。
- **挂上照片**　点「照片」选择最多 8 张，每张不超过 20 MB。转动树可以看到背面的照片，散开后能同时看到全部照片。点照片可放大或摘下。
- **制作贺卡**　点相机按钮，输入最多 12 个字符的祝福。保存 PNG 会保留当前视角、可见照片和祝福，隐藏工具栏。支持文件分享的设备还可以点「分享图片」，通过系统分享面板选择接收方。
- **分享互动链接**　链接会保留祝福、灯色、灯光、飘雪和聚散状态。要让朋友从其他设备访问，请从已部署的站点复制链接。

## 手势与隐私

点击「手势控制」后才会申请摄像头权限。请通过 HTTPS 或本机 localhost 访问。保持手势片刻，待相机面板显示识别结果。

| 手势 | 效果 |
| --- | --- |
| 张开手掌 | 开启飘雪 |
| 张掌后左右移动 | 旋转圣诞树 |
| 握拳 | 停止飘雪 |
| 比 V | 在散开和聚合间切换一次，松开后可再次触发 |

识别在浏览器本地完成，不使用麦克风。关闭手势或将页面切到后台会释放摄像头。若浏览器不支持摄像头或权限被拒绝，仍可通过触摸、鼠标和键盘操作。

照片只在当前页面内存中处理，刷新或关闭后清空。应用不会上传照片或摄像头画面。分享链接不含照片、摄像头权限或音乐状态。想把照片发给朋友，请选择「保存图片」或「分享图片」。

## 本地运行

建议使用与 CI 一致的 Node.js 22。无需 API 密钥或后端服务。

```sh
npm ci
npm run dev
```

打开 [本地开发页](http://localhost:3000/tree/)。首次运行自动化测试前，用 `npx playwright install --only-shell chromium` 安装无头浏览器。

| 命令 | 用途 |
| --- | --- |
| `npm run typecheck` | 执行 TypeScript 严格检查 |
| `npm run build` | 检查类型并将静态文件构建到 `dist/` |
| `npm run preview` | 在本机预览上一次的构建结果 |
| `npm test` | 重新构建并在端口 4197 上运行 Playwright 测试，摄像头使用模拟输入 |

## 实现和部署

React 19 管理交互，Three.js 负责树枝、挂饰和粒子，Canvas 2D 绘制雪花、光晕、照片与祝福。场景静止时复用 3D 画面，切到后台时停止绘制。WebGL 2 不可用或上下文丢失时自动切换到 Canvas 渲染。音乐由 Web Audio 在本机合成，默认关闭。

开发和本地预览默认使用 `/tree/`。生产构建使用相对路径。运行 `TEST_SITE_ROOT=1 npm test` 可模拟正式域名的根目录。安装 `npx playwright install webkit` 后，还可运行 `TEST_SITE_ROOT=1 npx playwright test tests/background.spec.ts --browser=webkit` 检查竖屏设备切换背景时的网络请求。

正式站托管在 Cloudflare Pages 的 [zunolab-tree](https://zunolab-tree.pages.dev/) 项目。推送到 `main` 后，[GitHub Actions](.github/workflows/deploy.yml) 会构建并测试网站，再由独立的发布任务把已测试的 `dist/` 上传到 Pages，最后核对线上首页。也可以从 Actions 手动运行该工作流。

发布使用 GitHub 的 `cloudflare-pages` 环境，仅允许 `main` 分支部署。该环境的加密密钥是 `CLOUDFLARE_ACCOUNT_ID` 和只需 Cloudflare Pages 编辑权限的 `CLOUDFLARE_API_TOKEN`。日常发布无需 DNS 权限。自定义域名 `tree.zunolab.dev` 在 Pages 项目中绑定，对应的 CNAME 指向 `zunolab-tree.pages.dev`。

字体、背景、运行库与模型由本站提供。摄像头授权并启动后才按需加载 [MediaPipe 手势识别](https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer) 的运行库和[原始模型文件](https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task)。模型使用 float16 第 1 版，SHA-256 为 `97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482`。详见[第三方许可说明](public/THIRD_PARTY_NOTICES.txt)。
