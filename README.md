# AURELIA（奥蕾莉亚）· 极光星树

**公网地址：** <https://kian869166332-cell.github.io/aurelia-solstice-1225/>

院线级实时三维圣诞树数字艺术，基于 `Three.js`（三维渲染库）、自定义 `GLSL`（着色器语言）与 `PMREM`（预滤波环境贴图）构建。

## 运行

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

## 场景构成

- **七层星尘松枝**：桌面端 68,000 枚主体粒子、32,000 枚 GPU（图形处理器）实例化弯曲松针与 13,500 枚螺旋逸散星尘（移动端 22,000 枚松针）；针叶采用三段弯曲细丝造型，沿七层垂枝成束放射并下垂，冰蓝与翡翠青主导，叠入霜化尖端、银白中脉、微风弯曲及少量香槟金与玫瑰金点缀。
- **双螺旋能量丝带**：两条 Emissive（自发光）流光带沿树身缠绕，能量脉冲自下而上传播。
- **高定挂饰**：30 枚 `MeshPhysicalMaterial`（物理材质）玻璃星云球与 32 枚半透明全息多面体棱镜；环境反射来自程序化 HDR（高动态范围）`PMREM` 场景。
- **水晶星与星轨信标**：多面切割五角水晶星、三道交错三轴旋转的金色/青色/紫色星轨环，以及 43 个单位高的柔和体积光柱。
- **极光星穹**：自定义 `FBM`（分形布朗运动）极光、双层闪烁星空、左上明月、右上带环气态行星。
- **暗色镜面冰湖**：`Reflector`（平面反射器）实时翻转渲染整棵星树与礼盒，并叠加菲涅尔反射、Voronoi 冰裂、六边形星纹、向外扩散的柔光涟漪。
- **远景与基座**：四层冷蓝雪山、黑曜石拉丝底座、发光几何环、深色镜面镀铬礼盒与发光缎带。
- **电影运镜**：44 秒闭环 `Catmull-Rom`（卡特穆尔-罗姆样条）轨道，包含低机位推进、近景回旋、升镜加冕、高空环绕与宽幅收束；支持鼠标与触控拖拽，滚轮调整景距。
- **声场**：通过 `Web Audio API`（网页音频接口）实时合成 D 大调暖色铺底、极地风场、低频脉动与水晶旋律铃音，带合唱混响、动态压缩与实时电平检测，无外部音频素材。页面加载后会显示“点击开启声场”提示。

## 交互

- `CINEMATIC TOUR（电影巡游）`：恢复自动电影运镜。
- `FREE VIEW（自由视角）`：拖拽旋转，滚轮调整景距。
- 右侧 `01–05` 章节按钮：点击后直接跳转到对应电影章节。
- 底部时间轴：点击或拖动定位；聚焦后可用左右方向键以 2 秒步进，`Home`（起始键）/ `End`（结束键）跳至首尾。
- 重播按钮 / `Space`（空格键）：从序章重新播放。
- 声场按钮：开启或关闭实时环境音乐；开启后按钮会显示动态音频柱与“声场开启”。
- 左上角 `访客星语`：访客可填写可选昵称与最多 80 字留言，提交后立即进入共享滚动队列。\n- URL 参数 `?t=22`：直接跳转到第 22 秒镜头，便于逐镜头审片。

## 技术栈

- `Three.js 0.180`
- `Vite 7`
- 自定义 `GLSL` 天空球、粒子、实例化针叶、流光带、全息棱镜、星云内核、冰湖、体积光束与雪山着色器
- `EffectComposer`（后处理合成器）、`UnrealBloomPass`（泛光通道）、自定义电影胶片调色与 `OutputPass`（输出通道）

## 访客留言墙（Supabase）

留言墙使用 Supabase（云数据库平台）保存共享留言，纯静态 GitHub Pages 即可调用。没有配置云端环境变量时，留言入口会安全降级，3D 场景不受影响。

1. 登录 Supabase 并创建一个免费项目。
2. 打开 `SQL Editor（数据库语句编辑器）`，完整执行 `supabase/schema.sql`。该脚本会创建留言表、`RLS（行级安全策略）`、匿名只读/新增权限、内容过滤与 20 秒限流触发器。
3. 在 Supabase 的 `Project Settings -> API（项目设置 -> 接口）` 中复制 `Project URL（项目地址）` 和 `anon public key（公开匿名密钥）`。不要复制或泄露 `service_role key（管理员密钥）`。
4. 本地开发时复制 `.env.example` 为 `.env.local` 并填入两个值。
5. GitHub Actions 使用仓库 Variables（变量）构建，执行：

```powershell
gh variable set VITE_SUPABASE_URL --repo kian869166332-cell/aurelia-solstice-1225 --body "你的项目地址"
gh variable set VITE_SUPABASE_ANON_KEY --repo kian869166332-cell/aurelia-solstice-1225 --body "你的公开匿名密钥"
git commit --allow-empty -m "Enable guestbook"
git push
```

6. 手动删除留言：Supabase Dashboard -> `Table Editor（表格编辑器）` -> `guest_messages` -> 删除对应行；已打开页面最多 25 秒后自动消失。

留言自动过滤简体/繁体中文脏话、英文脏话、常见拼音缩写、数字与符号替代、空格拆字、重复字母、网址、广告词、尖括号与超长内容；同一浏览器 20 秒内只能提交一次。前端只持有公开匿名密钥，匿名角色不能修改或删除留言。
## 分享与公网访问

`http://127.0.0.1:4174/` 是回环地址，只允许当前电脑访问。项目现已改为监听 `0.0.0.0`，并生成可移植的相对路径静态包。

### 同一局域网访问

```powershell
npm run build
npm run share
```

保持终端运行，把控制台显示的 `Network（网络）` 地址发给同一 Wi-Fi 下的设备。本机当前地址为：

```text
http://192.168.0.198:4174/
```

若其他设备仍无法打开，需要在 Windows 防火墙中允许 Node.js 通过“专用网络”；同时确认路由器未开启“访客网络隔离 / AP 隔离”。局域网 IP 可能随网络变化，以 `npm run share` 的实际输出为准。

### GitHub Pages 公网发布

本项目通过 GitHub Actions（自动化工作流）自动发布到 GitHub Pages（GitHub 页面托管）。发布完成后，网站由 GitHub 服务器提供，本地电脑无需保持开机；每次向 `main` 分支推送代码都会自动重新构建和上线。

```powershell
git add .
git commit -m "Update AURELIA"
git push origin main
```

- 仓库：`https://github.com/kian869166332-cell/aurelia-solstice-1225`
- 公网地址：https://kian869166332-cell.github.io/aurelia-solstice-1225/
- 禁止基础检索：页面已加入 `noindex` 元标记，`robots.txt` 允许爬虫读取该指令。
- 访问边界：任何拿到链接的人都可以访问；搜索引擎收录状态不由 GitHub Pages 提供强制保证，公开仓库仍可能被 GitHub 站内检索。



