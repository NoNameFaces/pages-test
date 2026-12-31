# 云端灯塔 3D

[在线预览](https://nonamefaces.github.io/pages-test/unity/) · [原版及留言板](https://nonamefaces.github.io/pages-test/)

此目录是 Unity 6000.7.1f1 工程，使用内置渲染管线。场景由 C# 生成，灯塔、房屋、松林、礁石和楼梯均由几何图元组成。无需导入第三方美术素材。

## 运行和构建

1. 使用 Unity Hub 打开本目录，选择菜单 **Lighthouse → Open scene**，点击 Play 即可在编辑器中预览。
2. 导出网页前，为对应编辑器安装 Web Build Support，切换至 Web 构建目标。执行 **Lighthouse → Build Web player**。
3. 构建器将播放器写入仓库根目录下的 `unity/Build/`，并生成 `unity/player.js`。发布前运行下方的压缩和验证步骤。请保留轻量预览资源以备播放器启动失败时使用。
4. 也可以在仓库根目录执行以下 PowerShell 命令。

```powershell
& 'C:\Program Files\Unity 6000.7.1f1\Editor\Unity.exe' -batchmode -quit -projectPath (Resolve-Path .\Lighthouse) -buildTarget WebGL -executeMethod BeaconBuilder.Build -logFile (Join-Path $PWD 'unity-web-build.log')
```

本地查看网页时，在仓库根目录运行 `python -m http.server 8060 --bind 127.0.0.1 --directory unity`，然后访问 [本机预览](http://127.0.0.1:8060/)。

## 发布到 GitHub Pages

使用 Python 3.10 或更新版本。在仓库根目录执行以下命令。

```powershell
python -I -B build-tools/PreparePages.py
python -I -B build-tools/TestLocal.py --pages
```

第一个命令在 `Lighthouse/Builds/Pages/unity/` 生成发布文件。WASM 使用 gzip 压缩，网页加载时验证解压后的长度和 SHA-256。第二个命令用 Windows 上的 Edge 或 Chrome 测试这份发布包。测试通过后，将该发布目录的文件发布到仓库的 `unity/`，保留轻量预览资源，不要提交原始未压缩 WASM、日志和 Unity 缓存。

GitHub Actions 会等待 Pages 提供本次提交的文件，再用无头 Chrome 检查原生播放器、帧回调、昼夜切换与画质。测试不访问 Supabase，也可从 Actions 中手动运行 Verify published Unity Web。

## 两种渲染路径

网页优先加载原生 Unity Web 播放器。启用自动省流模式、播放器缺失或加载失败时，网页使用轻量 WebGL 2 预览。轻量版使用 `BeaconArt.Generate` 导出的同一组三角形和对应的 GLSL 着色器，未包含 Unity 引擎。发布播放器后可以加 `?engine=preview` 强制使用轻量版。页面底部显示实际渲染器。

- 轻量预览的基础网格在 `unity/island.bin`，中高画质另外请求 `unity/coast.bin`。每个顶点为小端 3 个 int16 坐标（乘 2048）、3 字节 RGB 和 1 字节分组。
- 原生播放器共享一个 WebAssembly 包，在运行时切换渲染分辨率、帧率目标和细节。自动省流模式直接使用轻量版。
- 修改造型后，在仓库根目录运行 `.\build-tools\Export.ps1` 重新导出两个网格。运行 `.\build-tools\Check.ps1` 检查 C# 编译。两者均可通过 `-Editor` 指定编辑器目录。脚本使用编辑器随附的 .NET SDK 和 Unity 程序集，临时输出放在本地 compiler 目录。不要提交该目录。
- `unity/quality.js` 结合 UA、触控特征、低内存、核心数和省流信号设置初始档。自动模式持续低帧率时降档。手动档位保存在本机，URL 的 `?quality=0`、`?quality=1` 或 `?quality=2` 可临时指定流畅、均衡或高清。
- 只读取现有 Supabase 项目的公开灯色和最新公告。试色、转动、切换昼夜和画质均不写入数据库。桌面也支持方向键旋转，Home 键复位。
